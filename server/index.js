require("dotenv").config();
const path = require("path");
const express = require("express");
const { init } = require("./db");
const publicRoutes = require("./routes/public");
const adminRoutes = require("./routes/admin");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

app.use("/api", publicRoutes);
app.use("/api/admin", adminRoutes);

app.get("/healthz", (req, res) => res.json({ ok: true }));

init()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`NSUK Thesis Portal running on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Failed to initialize database:", err);
    process.exit(1);
  });
