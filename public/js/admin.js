document.getElementById("year").textContent = new Date().getFullYear();

const tableBody = document.getElementById("tableBody");
const countLabel = document.getElementById("countLabel");
const searchInput = document.getElementById("search");
const importFile = document.getElementById("importFile");
const importBtn = document.getElementById("importBtn");
const importMessage = document.getElementById("importMessage");

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function rowHtml(r) {
  return `
    <tr data-id="${r.id}">
      <td>${escapeHtml(r.surname)}</td>
      <td>${escapeHtml(r.first_name)}</td>
      <td>${escapeHtml(r.other_name)}</td>
      <td>${escapeHtml(r.reg_number)}</td>
      <td>${escapeHtml(r.thesis_topic)}</td>
      <td><input type="text" class="supervisor-name" value="${escapeHtml(r.supervisor_name)}" placeholder="Not assigned"></td>
      <td><input type="text" class="supervisor-phone" value="${escapeHtml(r.supervisor_phone)}" placeholder="Phone number"></td>
      <td>
        <select class="status-select">
          <option value="Not Approved" ${r.status === "Not Approved" ? "selected" : ""}>Not Approved</option>
          <option value="Approved" ${r.status === "Approved" ? "selected" : ""}>Approved</option>
        </select>
      </td>
      <td>
        <button class="danger-btn" data-action="delete">Delete</button>
        <span class="save-indicator"></span>
      </td>
    </tr>
  `;
}

function showImportMessage(type, text) {
  importMessage.className = `message ${type}`;
  importMessage.textContent = text;
}

async function loadTheses(query = "") {
  const url = query ? `/api/admin/theses?q=${encodeURIComponent(query)}` : "/api/admin/theses";
  const res = await fetch(url);
  const rows = await res.json();
  tableBody.innerHTML = rows.map(rowHtml).join("");
  countLabel.textContent = `${rows.length} record${rows.length === 1 ? "" : "s"}`;
}

async function saveRow(tr) {
  const id = tr.dataset.id;
  const indicator = tr.querySelector(".save-indicator");
  const payload = {
    supervisorName: tr.querySelector(".supervisor-name").value.trim() || null,
    supervisorPhone: tr.querySelector(".supervisor-phone").value.trim() || null,
    status: tr.querySelector(".status-select").value,
  };

  indicator.textContent = "Saving...";
  try {
    const res = await fetch(`/api/admin/theses/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error();
    indicator.textContent = "Saved";
    setTimeout(() => { indicator.textContent = ""; }, 1500);
  } catch {
    indicator.textContent = "Save failed";
  }
}

tableBody.addEventListener("change", (e) => {
  const tr = e.target.closest("tr");
  if (!tr) return;

  if (e.target.matches(".supervisor-name, .supervisor-phone, .status-select")) {
    saveRow(tr);
  }

  if (e.target.matches("[data-action='delete']")) return; // handled by click
});

tableBody.addEventListener("click", async (e) => {
  if (!e.target.matches("[data-action='delete']")) return;
  const tr = e.target.closest("tr");
  const id = tr.dataset.id;
  if (!confirm("Delete this thesis record? This cannot be undone.")) return;

  const res = await fetch(`/api/admin/theses/${id}`, { method: "DELETE" });
  if (res.ok) {
    tr.remove();
  } else {
    alert("Failed to delete record.");
  }
});

document.getElementById("refreshBtn").addEventListener("click", () => loadTheses(searchInput.value.trim()));
document.getElementById("exportBtn").addEventListener("click", () => {
  window.location.href = "/api/admin/export";
});

importBtn.addEventListener("click", async () => {
  const file = importFile.files[0];
  if (!file) {
    showImportMessage("error", "Select an .xlsx file to import.");
    return;
  }

  importBtn.disabled = true;
  showImportMessage("success", "Importing workbook...");

  try {
    const res = await fetch("/api/admin/import", {
      method: "POST",
      headers: {
        "Content-Type": file.type || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
      body: await file.arrayBuffer(),
    });
    const data = await res.json();

    if (!res.ok) {
      throw new Error((data.errors || ["Import failed."]).join(" "));
    }

    const skippedText = data.skipped
      ? ` ${data.skipped} row${data.skipped === 1 ? "" : "s"} skipped.`
      : "";
    const detailText = data.skippedRows && data.skippedRows.length
      ? ` First skipped row: ${data.skippedRows[0].row} (${data.skippedRows[0].reason})`
      : "";

    showImportMessage("success", `${data.message}${skippedText}${detailText}`);
    importFile.value = "";
    await loadTheses(searchInput.value.trim());
  } catch (err) {
    showImportMessage("error", err.message || "Import failed.");
  } finally {
    importBtn.disabled = false;
  }
});

let searchTimer;
searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => loadTheses(searchInput.value.trim()), 300);
});

loadTheses();
