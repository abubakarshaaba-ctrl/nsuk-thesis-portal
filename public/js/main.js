document.getElementById("year").textContent = new Date().getFullYear();

async function loadStats() {
  try {
    const res = await fetch("/api/stats");
    if (!res.ok) return;
    const data = await res.json();
    document.getElementById("statSubmitted").textContent = data.submitted;
    document.getElementById("statApproved").textContent = data.approved;
    document.getElementById("statSupervisors").textContent = data.supervisorsAssigned;
  } catch {
    // Leave placeholders if stats can't be loaded
  }
}

loadStats();

const tabButtons = document.querySelectorAll(".tab-btn");
const panels = document.querySelectorAll(".panel");

tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    tabButtons.forEach((b) => b.classList.remove("active"));
    panels.forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).classList.add("active");
  });
});

function showMessage(el, text, type) {
  el.textContent = text;
  el.className = `message ${type}`;
}

document.getElementById("submitForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msgEl = document.getElementById("submitMessage");
  msgEl.className = "message";

  const payload = {
    surname: document.getElementById("surname").value.trim(),
    firstName: document.getElementById("firstName").value.trim(),
    otherName: document.getElementById("otherName").value.trim(),
    regNumber: document.getElementById("regNumber").value.trim(),
    thesisTopic: document.getElementById("thesisTopic").value.trim(),
  };

  try {
    const res = await fetch("/api/thesis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (!res.ok) {
      showMessage(msgEl, (data.errors || ["Submission failed."]).join(" "), "error");
      return;
    }

    showMessage(msgEl, data.message, "success");
    document.getElementById("submitForm").reset();
    loadStats();
  } catch (err) {
    showMessage(msgEl, "Could not reach the server. Please try again.", "error");
  }
});

document.getElementById("checkForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msgEl = document.getElementById("checkMessage");
  const card = document.getElementById("statusCard");
  msgEl.className = "message";
  card.classList.remove("visible");

  const regNumber = document.getElementById("checkRegNumber").value.trim();
  if (!regNumber) return;

  try {
    const res = await fetch(`/api/thesis/status/${encodeURIComponent(regNumber)}`);
    const data = await res.json();

    if (!res.ok) {
      showMessage(msgEl, (data.errors || ["No record found."]).join(" "), "error");
      return;
    }

    document.getElementById("scName").textContent = [data.surname, data.firstName, data.otherName].filter(Boolean).join(" ");
    document.getElementById("scReg").textContent = data.regNumber;
    document.getElementById("scTopic").textContent = data.thesisTopic;

    const statusEl = document.getElementById("scStatus");
    statusEl.innerHTML = data.status === "Approved"
      ? '<span class="badge approved">Approved</span>'
      : '<span class="badge pending">Not Approved</span>';

    document.getElementById("scSupervisor").textContent = data.supervisorName || "Not yet assigned";
    document.getElementById("scPhone").textContent = data.supervisorPhone || "—";

    card.classList.add("visible");
  } catch (err) {
    showMessage(msgEl, "Could not reach the server. Please try again.", "error");
  }
});
