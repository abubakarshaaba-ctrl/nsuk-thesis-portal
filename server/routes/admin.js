const express = require("express");
const ExcelJS = require("exceljs");
const { pool } = require("../db");

const router = express.Router();

const XLSX_CONTENT_TYPES = [
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/octet-stream",
];

function normalizedHeader(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function cellText(row, columnIndex) {
  if (!columnIndex) return "";
  const cell = row.getCell(columnIndex);
  const text = cell.text !== undefined ? cell.text : cell.value;
  return String(text || "").trim();
}

function nullableText(value) {
  const text = String(value || "").trim();
  return text || null;
}

function normalizeStatus(value) {
  const text = String(value || "").trim().toLowerCase();
  if (text === "approved") return "Approved";
  if (text === "not approved" || text === "notapproved" || text === "pending") return "Not Approved";
  return null;
}

function mapWorksheetColumns(sheet) {
  const headers = {};
  sheet.getRow(1).eachCell((cell, columnNumber) => {
    headers[normalizedHeader(cell.text || cell.value)] = columnNumber;
  });

  return {
    surname: headers.surname,
    firstName: headers.firstname,
    otherName: headers.othername,
    regNumber: headers.registrationnumber || headers.regnumber || headers.regno,
    thesisTopic: headers.thesistopic || headers.topic,
    supervisorName: headers.supervisorsname || headers.supervisorname,
    supervisorPhone: headers.supervisorsphonenumber || headers.supervisorphone || headers.supervisorsphone,
    status: headers.status,
  };
}

// List all thesis submissions, optional ?q= search on name/reg number
router.get("/theses", async (req, res) => {
  const q = req.query.q ? `%${String(req.query.q).trim().toLowerCase()}%` : null;

  try {
    const result = q
      ? await pool.query(
          `SELECT * FROM theses
           WHERE lower(surname) LIKE $1 OR lower(first_name) LIKE $1 OR lower(reg_number) LIKE $1
           ORDER BY created_at DESC`,
          [q]
        )
      : await pool.query("SELECT * FROM theses ORDER BY created_at DESC");

    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ errors: ["Server error. Please try again later."] });
  }
});

// Update supervisor name/phone, approval status, and/or thesis topic for a record
router.put("/theses/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ errors: ["Invalid record id."] });
  }

  const { supervisorName, supervisorPhone, status, thesisTopic } = req.body;

  if (status && !["Approved", "Not Approved"].includes(status)) {
    return res.status(400).json({ errors: ["Status must be 'Approved' or 'Not Approved'."] });
  }

  try {
    const existing = await pool.query("SELECT * FROM theses WHERE id = $1", [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ errors: ["Record not found."] });
    }
    const current = existing.rows[0];

    const result = await pool.query(
      `UPDATE theses SET
         supervisor_name = $1,
         supervisor_phone = $2,
         status = $3,
         thesis_topic = $4,
         updated_at = now()
       WHERE id = $5 RETURNING *`,
      [
        supervisorName !== undefined ? supervisorName : current.supervisor_name,
        supervisorPhone !== undefined ? supervisorPhone : current.supervisor_phone,
        status !== undefined ? status : current.status,
        thesisTopic !== undefined ? thesisTopic : current.thesis_topic,
        id,
      ]
    );

    res.json({ message: "Record updated.", record: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errors: ["Server error. Please try again later."] });
  }
});

// Delete a record
router.delete("/theses/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ errors: ["Invalid record id."] });
  }

  try {
    const result = await pool.query("DELETE FROM theses WHERE id = $1 RETURNING id", [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ errors: ["Record not found."] });
    }
    res.json({ message: "Record deleted." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errors: ["Server error. Please try again later."] });
  }
});

// Export all submissions to an .xlsx workbook
router.get("/export", async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM theses ORDER BY surname, first_name");

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Thesis Topics");

    sheet.columns = [
      { header: "Surname", key: "surname", width: 18 },
      { header: "First Name", key: "first_name", width: 18 },
      { header: "Other Name", key: "other_name", width: 18 },
      { header: "Registration Number", key: "reg_number", width: 20 },
      { header: "Thesis Topic", key: "thesis_topic", width: 50 },
      { header: "Supervisor's Name", key: "supervisor_name", width: 22 },
      { header: "Supervisor's Phone Number", key: "supervisor_phone", width: 22 },
      { header: "Status", key: "status", width: 15 },
      { header: "Submitted On", key: "created_at", width: 20 },
    ];
    sheet.getRow(1).font = { bold: true };

    for (const row of result.rows) {
      sheet.addRow({
        surname: row.surname,
        first_name: row.first_name,
        other_name: row.other_name,
        reg_number: row.reg_number,
        thesis_topic: row.thesis_topic,
        supervisor_name: row.supervisor_name,
        supervisor_phone: row.supervisor_phone,
        status: row.status,
        created_at: row.created_at ? new Date(row.created_at).toLocaleString() : "",
      });
    }

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="thesis_topics_${Date.now()}.xlsx"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ errors: ["Server error while generating export."] });
  }
});

// Import an edited .xlsx workbook and update existing records by registration number
router.post(
  "/import",
  express.raw({ type: XLSX_CONTENT_TYPES, limit: "10mb" }),
  async (req, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      return res.status(400).json({ errors: ["Upload a valid .xlsx file."] });
    }

    try {
      const workbook = new ExcelJS.Workbook();
      try {
        await workbook.xlsx.load(req.body);
      } catch {
        return res.status(400).json({ errors: ["Upload a valid .xlsx workbook."] });
      }

      const sheet = workbook.worksheets[0];
      if (!sheet || sheet.rowCount < 2) {
        return res.status(400).json({ errors: ["The workbook does not contain any records to import."] });
      }

      const columns = mapWorksheetColumns(sheet);
      const requiredColumns = ["surname", "firstName", "regNumber", "thesisTopic", "status"];
      const missingColumns = requiredColumns.filter((key) => !columns[key]);
      const optionalColumns = {
        otherName: Boolean(columns.otherName),
        supervisorName: Boolean(columns.supervisorName),
        supervisorPhone: Boolean(columns.supervisorPhone),
      };
      if (missingColumns.length) {
        return res.status(400).json({
          errors: [
            "The workbook must include these columns: Surname, First Name, Registration Number, Thesis Topic, Status.",
          ],
        });
      }

      const client = await pool.connect();
      const skipped = [];
      let updated = 0;
      let totalRows = 0;

      try {
        await client.query("BEGIN");

        for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
          const row = sheet.getRow(rowNumber);
          if (!row.hasValues) continue;

          totalRows += 1;

          const regNumber = cellText(row, columns.regNumber).toUpperCase();
          const surname = cellText(row, columns.surname);
          const firstName = cellText(row, columns.firstName);
          const thesisTopic = cellText(row, columns.thesisTopic);
          const status = normalizeStatus(cellText(row, columns.status));

          if (!regNumber) {
            skipped.push({ row: rowNumber, reason: "Missing registration number." });
            continue;
          }
          if (!surname || !firstName || !thesisTopic) {
            skipped.push({ row: rowNumber, regNumber, reason: "Missing surname, first name, or thesis topic." });
            continue;
          }
          if (!status) {
            skipped.push({ row: rowNumber, regNumber, reason: "Status must be Approved or Not Approved." });
            continue;
          }

          const result = await client.query(
            `UPDATE theses SET
               surname = $1,
               first_name = $2,
               other_name = CASE WHEN $9 THEN $3 ELSE other_name END,
               thesis_topic = $4,
               supervisor_name = CASE WHEN $10 THEN $5 ELSE supervisor_name END,
               supervisor_phone = CASE WHEN $11 THEN $6 ELSE supervisor_phone END,
               status = $7,
               updated_at = now()
             WHERE reg_number = $8
             RETURNING id`,
            [
              surname,
              firstName,
              nullableText(cellText(row, columns.otherName)),
              thesisTopic,
              nullableText(cellText(row, columns.supervisorName)),
              nullableText(cellText(row, columns.supervisorPhone)),
              status,
              regNumber,
              optionalColumns.otherName,
              optionalColumns.supervisorName,
              optionalColumns.supervisorPhone,
            ]
          );

          if (result.rows.length === 0) {
            skipped.push({ row: rowNumber, regNumber, reason: "No existing record matches this registration number." });
            continue;
          }

          updated += 1;
        }

        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }

      res.json({
        message: `Import complete. Updated ${updated} record${updated === 1 ? "" : "s"}.`,
        totalRows,
        updated,
        skipped: skipped.length,
        skippedRows: skipped.slice(0, 20),
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ errors: ["Server error while importing workbook."] });
    }
  }
);

module.exports = router;
