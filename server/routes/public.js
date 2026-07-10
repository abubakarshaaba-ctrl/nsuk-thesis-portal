const express = require("express");
const { pool } = require("../db");

const router = express.Router();

function validateSubmission(body) {
  const errors = [];
  const required = ["surname", "firstName", "regNumber", "thesisTopic"];
  for (const field of required) {
    if (!body[field] || !String(body[field]).trim()) {
      errors.push(`${field} is required`);
    }
  }
  return errors;
}

// Submit (or resubmit, while not yet approved) a thesis topic
router.post("/thesis", async (req, res) => {
  const errors = validateSubmission(req.body);
  if (errors.length) {
    return res.status(400).json({ errors });
  }

  const surname = String(req.body.surname).trim();
  const firstName = String(req.body.firstName).trim();
  const otherName = req.body.otherName ? String(req.body.otherName).trim() : null;
  const regNumber = String(req.body.regNumber).trim().toUpperCase();
  const thesisTopic = String(req.body.thesisTopic).trim();

  try {
    const existing = await pool.query("SELECT id, status FROM theses WHERE reg_number = $1", [regNumber]);

    if (existing.rows.length === 0) {
      const result = await pool.query(
        `INSERT INTO theses (surname, first_name, other_name, reg_number, thesis_topic)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [surname, firstName, otherName, regNumber, thesisTopic]
      );
      return res.status(201).json({ message: "Thesis topic submitted successfully.", record: result.rows[0] });
    }

    if (existing.rows[0].status === "Approved") {
      return res.status(409).json({
        errors: ["This registration number already has an approved thesis topic. Contact the department to request a change."],
      });
    }

    const result = await pool.query(
      `UPDATE theses SET surname = $1, first_name = $2, other_name = $3, thesis_topic = $4, updated_at = now()
       WHERE reg_number = $5 RETURNING *`,
      [surname, firstName, otherName, thesisTopic, regNumber]
    );
    return res.status(200).json({ message: "Your previous submission was updated.", record: result.rows[0] });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ errors: ["Server error. Please try again later."] });
  }
});

// Student checks status + assigned supervisor by registration number
router.get("/thesis/status/:regNumber", async (req, res) => {
  const regNumber = String(req.params.regNumber).trim().toUpperCase();
  if (!regNumber) {
    return res.status(400).json({ errors: ["Registration number is required."] });
  }

  try {
    const result = await pool.query(
      `SELECT surname, first_name, other_name, reg_number, thesis_topic, supervisor_name, supervisor_phone, status
       FROM theses WHERE reg_number = $1`,
      [regNumber]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ errors: ["No thesis submission found for this registration number."] });
    }

    const row = result.rows[0];
    return res.json({
      surname: row.surname,
      firstName: row.first_name,
      otherName: row.other_name,
      regNumber: row.reg_number,
      thesisTopic: row.thesis_topic,
      status: row.status,
      supervisorName: row.supervisor_name,
      supervisorPhone: row.supervisor_phone,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ errors: ["Server error. Please try again later."] });
  }
});

// Public counts for the stat cards on the landing page
router.get("/stats", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        count(*)::int AS submitted,
        count(*) FILTER (WHERE status = 'Approved')::int AS approved,
        count(*) FILTER (WHERE supervisor_name IS NOT NULL AND supervisor_name <> '')::int AS supervisors_assigned
      FROM theses
    `);

    const row = result.rows[0];
    res.json({
      submitted: row.submitted,
      approved: row.approved,
      supervisorsAssigned: row.supervisors_assigned,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errors: ["Server error. Please try again later."] });
  }
});

module.exports = router;
