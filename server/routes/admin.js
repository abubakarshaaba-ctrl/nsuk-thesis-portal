const express = require("express");
const ExcelJS = require("exceljs");
const { pool } = require("../db");

const router = express.Router();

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

module.exports = router;
