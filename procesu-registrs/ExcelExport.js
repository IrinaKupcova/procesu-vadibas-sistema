/**
 * Excel eksports (HTML .xls) — kopīgas funkcijas un sadaļu pogas.
 */
(function () {
  "use strict";

  function statusMsg(text, kind) {
    if (typeof window.status === "function") window.status(text, kind || "info");
  }

  function escCell(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function downloadExcelHtml(bodyHtml, filePrefix) {
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"></head><body>${bodyHtml}</body></html>`;
    const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${filePrefix}_${stamp}.xls`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function cloneTableForExport(table) {
    const clone = table.cloneNode(true);
    clone.classList.remove("table-body-hidden", "hidden");
    clone.querySelectorAll("button, .th-filter-wrap, .th-filter-btn, .th-filter-checklist").forEach((el) => {
      el.remove();
    });
    clone.querySelectorAll("tbody").forEach((tb) => {
      tb.style.display = "";
    });
    clone.querySelectorAll("tbody tr").forEach((tr) => {
      tr.style.display = "";
      tr.classList.remove("process-accordion-part");
    });
    return clone;
  }

  function exportTableToExcel(tableId, filePrefix) {
    const table = document.getElementById(tableId);
    if (!table) {
      statusMsg("Eksports nav pieejams: tabula nav atrasta.", "error");
      return;
    }
    const clone = cloneTableForExport(table);
    downloadExcelHtml(clone.outerHTML, filePrefix || "eksports");
    statusMsg("Excel fails lejupielādēts.", "success");
  }

  function exportMultiTablesToExcel(tableIds, filePrefix, sectionTitles) {
    const ids = Array.isArray(tableIds) ? tableIds : [];
    const parts = [];
    ids.forEach((id, i) => {
      const table = document.getElementById(id);
      if (!table) return;
      const title = (sectionTitles && sectionTitles[i]) || id;
      const clone = cloneTableForExport(table);
      parts.push(`<h3 style="font-family:Calibri,sans-serif;margin:16px 0 8px;">${escCell(title)}</h3>${clone.outerHTML}`);
    });
    if (!parts.length) {
      statusMsg("Eksports nav pieejams: nav datu tabulu.", "error");
      return;
    }
    downloadExcelHtml(parts.join("<br/>"), filePrefix || "eksports");
    statusMsg("Excel fails lejupielādēts.", "success");
  }

  function exportRowsToExcel(headers, rows, filePrefix) {
    const ths = (headers || []).map((h) => `<th>${escCell(h)}</th>`).join("");
    const body = (rows || [])
      .map((row) => {
        const tds = (row || []).map((c) => `<td>${escCell(c)}</td>`).join("");
        return `<tr>${tds}</tr>`;
      })
      .join("");
    const tableHtml = `<table border="1"><thead><tr>${ths}</tr></thead><tbody>${body}</tbody></table>`;
    downloadExcelHtml(tableHtml, filePrefix || "eksports");
    statusMsg("Excel fails lejupielādēts.", "success");
  }

  function ensureHiddenExportTable(tableId, headers) {
    let table = document.getElementById(tableId);
    if (!table) {
      table = document.createElement("table");
      table.id = tableId;
      table.className = "ex-export-table hidden";
      table.setAttribute("aria-hidden", "true");
      document.body.appendChild(table);
    }
    const thHtml = (headers || []).map((h) => `<th>${escCell(h)}</th>`).join("");
    table.innerHTML = `<thead><tr>${thHtml}</tr></thead><tbody></tbody>`;
    return table;
  }

  function syncProcessSliceExport(tableId, headers, pickRow) {
    const table = ensureHiddenExportTable(tableId, headers);
    const tbody = table.querySelector("tbody");
    if (!tbody) return;
    const rows =
      typeof window.getProcessRows === "function" ? window.getProcessRows() || [] : [];
    tbody.innerHTML = "";
    rows.forEach((r) => {
      const cells = pickRow(r);
      if (!cells) return;
      const tr = document.createElement("tr");
      tr.innerHTML = cells.map((c) => `<td>${escCell(c)}</td>`).join("");
      tbody.appendChild(tr);
    });
  }

  function syncMetricsExportTable() {
    syncProcessSliceExport(
      "metricsExportTable",
      ["Procesa grupa", "Procesa Nr.", "Process", "Optimizācija", "Citi rādītāji"],
      (r) => [
        r.group || "",
        r.processNo || "",
        r.process || "",
        r.optimization || "",
        r.otherMetrics || "",
      ]
    );
  }

  function syncPlusmasExportTable() {
    syncProcessSliceExport(
      "plusmasExportTable",
      ["Procesa grupa", "Procesa Nr.", "Process", "Plūsmas shēmas"],
      (r) => [r.group || "", r.processNo || "", r.process || "", r.flowcharts || ""]
    );
  }

  function ensureExportStyles() {
    if (document.getElementById("pvExcelExportCss")) return;
    const s = document.createElement("style");
    s.id = "pvExcelExportCss";
    s.textContent = ".ex-export-table.hidden{display:none!important}";
    document.head.appendChild(s);
  }

  function bindClick(id, handler) {
    const el = document.getElementById(id);
    if (!el || el.dataset.pvExcelBound) return;
    el.dataset.pvExcelBound = "1";
    el.addEventListener("click", (ev) => {
      ev.preventDefault();
      try {
        handler();
      } catch (e) {
        console.error("Excel eksports:", e);
        statusMsg("Eksports neizdevās: " + String(e.message || e), "error");
      }
    });
  }

  function fieldValue(id) {
    const el = document.getElementById(id);
    if (!el) return "";
    if (el.tagName === "SELECT") {
      const opt = el.options[el.selectedIndex];
      return String((opt && (opt.value || opt.textContent)) || "").trim();
    }
    return String(el.value || "").trim();
  }

  function safeFilePart(value, fallback) {
    const cleaned = String(value || "")
      .trim()
      .replace(/[\\/:*?"<>|]+/g, "_")
      .replace(/\s+/g, "_")
      .slice(0, 60);
    return cleaned || fallback;
  }

  function fieldTableHtml(title, pairs) {
    const rows = (pairs || [])
      .map((pair) => `<tr><th>${escCell(pair[0])}</th><td>${escCell(pair[1])}</td></tr>`)
      .join("");
    return `<h3>${escCell(title)}</h3><table border="1"><tbody>${rows}</tbody></table>`;
  }

  function rowsTableHtml(title, headers, rows, emptyText) {
    const head = `<h3>${escCell(title)}</h3>`;
    if (!rows || !rows.length) {
      return `${head}<p>${escCell(emptyText || "")}</p>`;
    }
    const ths = (headers || []).map((h) => `<th>${escCell(h)}</th>`).join("");
    const body = rows
      .map((row) => `<tr>${(row || []).map((c) => `<td>${escCell(c)}</td>`).join("")}</tr>`)
      .join("");
    return `${head}<table border="1"><thead><tr>${ths}</tr></thead><tbody>${body}</tbody></table>`;
  }

  function processGpRows() {
    const mount = document.getElementById("eGpActions");
    if (!mount) return [];
    return Array.from(mount.querySelectorAll(".editor-gp-row")).map((row) => {
      const nameEls = row.querySelectorAll(".editor-gp-cell--name");
      const nameEl = nameEls.length > 1 ? nameEls[1] : nameEls[0];
      const jomaEl = Array.from(row.querySelectorAll(".editor-gp-cell")).find(
        (el) => !el.classList.contains("editor-gp-cell--name")
      );
      const btn = row.querySelector("button");
      const gp = nameEl ? String(nameEl.textContent || "").trim() : "";
      const joma = jomaEl ? String(jomaEl.textContent || "").trim() : "";
      const title = btn ? String(btn.getAttribute("title") || "").trim() : "";
      let no = "";
      if (title && gp && title !== gp && title.endsWith(" " + gp)) {
        no = title.slice(0, title.length - gp.length).trim();
      } else if (title && title !== gp) {
        no = title;
      }
      return [no, gp, joma === "—" ? "" : joma];
    });
  }

  function naRows(mountId, withPants) {
    const mount = document.getElementById(mountId);
    if (!mount || mount.querySelector(".na-empty-msg")) return [];
    return Array.from(mount.querySelectorAll(".na-linked-item")).map((line) => {
      const titleEl = line.querySelector(".na-linked-item__title") || line.querySelector("span");
      const title = titleEl ? String(titleEl.textContent || "").trim() : "";
      if (withPants) {
        const pants = line.querySelector(".na-linked-item__pants");
        return [title, pants ? String(pants.value || "").trim() : ""];
      }
      const detail = line.querySelector(".hint");
      return [title, detail ? String(detail.textContent || "").trim() : ""];
    });
  }

  function gpResponsibleRows() {
    const root = document.getElementById("cGpResponsibleRoot");
    if (!root) {
      return [[fieldValue("cUnit"), fieldValue("cDepartment")]];
    }
    return Array.from(root.querySelectorAll(".gp-resp-row")).map((row) => {
      const unit = row.querySelector(".gp-resp-unit");
      const dept = row.querySelector(".gp-resp-dept");
      return [unit ? String(unit.value || "").trim() : "", dept ? String(dept.value || "").trim() : ""];
    });
  }

  function gpAttachmentNames() {
    const list = document.getElementById("cAttachmentsList");
    if (!list) return [];
    return Array.from(list.querySelectorAll("a"))
      .map((a) => String(a.textContent || "").trim())
      .filter(Boolean)
      .map((name) => [name]);
  }

  function exportProcessCardToExcel() {
    const card = document.getElementById("editorCard");
    if (!card || card.classList.contains("hidden")) {
      statusMsg("Procesa kartiņa nav atvērta.", "error");
      return;
    }
    const procNo = fieldValue("eProcNo");
    const processName = fieldValue("eProcess");
    const parts = [
      fieldTableHtml("Procesa kartiņa", [
        ["Procesa grupa", fieldValue("eGroup")],
        ["Procesa Nr.", procNo],
        ["Process", processName],
        ["Patstāvīgā struktūrvienība", fieldValue("eExecutorPatstaviga")],
        ["Pakalpojumi", fieldValue("eAvg")],
        ["Saistītie procesi", fieldValue("eOutCount")],
        ["IT resursi", fieldValue("eRisk")],
      ]),
    ];
    const gpWrap = document.getElementById("eGpEditorWrap");
    const gpHidden = !gpWrap || gpWrap.offsetParent === null || card.classList.contains("editor-new-process");
    if (!gpHidden) {
      parts.push(
        rowsTableHtml(
          "Procesa galaprodukti",
          ["Procesa galaprodukta Nr.", "Galaprodukts", "Galaprodukta joma"],
          processGpRows(),
          "Nav piesaistītu galaproduktu."
        )
      );
    }
    parts.push(
      rowsTableHtml(
        "Procesu reglamentējošie normatīvie akti",
        ["Normatīvais akts", "Papildu informācija"],
        naRows("eNaActions", false),
        "Nav piesaistītu normatīvo aktu."
      )
    );
    downloadExcelHtml(parts.join("<br/>"), "procesa_kartina_" + safeFilePart(procNo || processName, "jauns"));
    statusMsg("Excel fails lejupielādēts.", "success");
  }

  function exportCatalogCardToExcel() {
    const card = document.getElementById("catalogEditorCard");
    if (!card || card.classList.contains("hidden")) {
      statusMsg("Galaprodukta kartiņa nav atvērta.", "error");
      return;
    }
    const typeNo = fieldValue("cTypeNo");
    const typeName = fieldValue("cType");
    const processPick = document.getElementById("cProcessPick");
    const processLabel =
      processPick && processPick.selectedIndex >= 0
        ? String(processPick.options[processPick.selectedIndex].textContent || "").trim()
        : fieldValue("cProcess");
    const parts = [
      fieldTableHtml("Galaprodukta kartiņa", [
        ["Procesa galaprodukta Nr.", typeNo],
        ["Galaprodukta nosaukums", typeName],
        ["Galaprodukta joma", fieldValue("cDarbibasJoma")],
        ["Procesa Nr.", fieldValue("cProcNo")],
        ["Process", processLabel || fieldValue("cProcess")],
        ["Procesa grupa", fieldValue("cGroup")],
        ["Galaprodukta veidi", fieldValue("cGalaproduktaVeidi")],
        ["Paraksttiesības", fieldValue("cParaksttiesibas")],
        ["Galaprodukta papildu informācija", fieldValue("cAdditionalInfo")],
        ["Informācija par galaprodukta riskiem", fieldValue("cRiskuParvaldiba")],
      ]),
      rowsTableHtml(
        "Struktūrvienība/ amats, kas atbild par galaprodukta radīšanu",
        ["Patstāvīgā struktūrvienība", "Daļa/ amats"],
        gpResponsibleRows().filter((row) => row[0] || row[1]),
        "Nav norādīta struktūrvienība."
      ),
      rowsTableHtml(
        "Reglamentējoši normatīvie akti",
        ["Normatīvais akts", "Informācija par pantu, punktu, sadaļu u.t.t."],
        naRows("cNaActions", true),
        "Nav piesaistītu normatīvo aktu."
      ),
      rowsTableHtml("Pielikumi", ["Fails"], gpAttachmentNames(), "Nav pielikumu."),
    ];
    downloadExcelHtml(parts.join("<br/>"), "gp_kartina_" + safeFilePart(typeNo || typeName, "jauns"));
    statusMsg("Excel fails lejupielādēts.", "success");
  }

  function wireSectionExportButtons() {
    bindClick("exportProcessExcelBtn", () => exportTableToExcel("processTable", "procesu_registrs"));
    bindClick("exportCatalogExcelBtn", () => exportTableToExcel("catalogTable", "gp_katalogs"));
    bindClick("exportJomasExcelBtn", () => {
      if (typeof window.renderProcessJomasView === "function") window.renderProcessJomasView();
      exportTableToExcel("processJomasTable", "jomas");
    });
    bindClick("exportExecutorsExcelBtn", () => {
      if (typeof window.renderExecutorsView === "function") window.renderExecutorsView();
      exportTableToExcel("executorsTable", "izpilditaji");
    });
    bindClick("exportNormActsExcelBtn", () => exportTableToExcel("naTable", "normativie_akti"));
    bindClick("exportOptimizacijaExcelBtn", () => {
      if (window.Optimizacija && typeof window.Optimizacija.syncExportTable === "function") {
        window.Optimizacija.syncExportTable();
      }
      exportTableToExcel("optimizacijaExportTable", "optimizacija");
    });
    bindClick("exportReportsExcelBtn", () => {
      if (typeof window.renderOrgStats === "function") window.renderOrgStats();
      exportMultiTablesToExcel(
        ["orgStatsTable", "processOutputStatsTable", "jomaStatsTable"],
        "statistika",
        ["Struktūrvienību statistika", "Procesu iznākums", "Jomu statistika"]
      );
    });
    bindClick("exportMetricsExcelBtn", () => {
      syncMetricsExportTable();
      exportTableToExcel("metricsExportTable", "procesu_raditaji");
    });
    bindClick("exportPlusmasExcelBtn", () => {
      syncPlusmasExportTable();
      exportTableToExcel("plusmasExportTable", "plusmas_shemas");
    });
    bindClick("exportTasksExcelBtn", () => {
      if (typeof window.renderTasksView === "function") window.renderTasksView();
      exportTableToExcel("tasksSummaryTable", "uzdevumu_skats");
    });
    bindClick("exportProcessGroupsExcelBtn", () => {
      if (typeof window.renderProcessGroupsView === "function") window.renderProcessGroupsView();
      exportTableToExcel("processGroupsTable", "procesu_grupas");
    });
    bindClick("exportProcessCardExcelBtn", exportProcessCardToExcel);
    bindClick("exportCatalogCardExcelBtn", exportCatalogCardToExcel);
  }

  window.exportTableToExcel = exportTableToExcel;
  window.PVExcel = {
    exportTableToExcel,
    exportMultiTablesToExcel,
    exportRowsToExcel,
    exportProcessCardToExcel,
    exportCatalogCardToExcel,
    syncMetricsExportTable,
    syncPlusmasExportTable,
    syncProcessSliceExport,
  };

  function boot() {
    ensureExportStyles();
    wireSectionExportButtons();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
