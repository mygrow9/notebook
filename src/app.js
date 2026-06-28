import {
  CANONICAL_HEADERS,
  buildReport,
  monthSheetName,
  normalizeHeader,
  parseNumber,
} from "./report-core.js";

const XLSX = window.XLSX;

const els = {
  fileInput: document.querySelector("#fileInput"),
  dropZone: document.querySelector("#dropZone"),
  downloadBtn: document.querySelector("#downloadBtn"),
  tabs: document.querySelector("#tabs"),
  previewTable: document.querySelector("#previewTable"),
  tableTitle: document.querySelector("#tableTitle"),
  tableMeta: document.querySelector("#tableMeta"),
  chartPanel: document.querySelector("#chartPanel"),
  messagePanel: document.querySelector("#messagePanel"),
  monthMetric: document.querySelector("#monthMetric"),
  unitMetric: document.querySelector("#unitMetric"),
  totalMetric: document.querySelector("#totalMetric"),
  statusMetric: document.querySelector("#statusMetric"),
};

const state = {
  report: null,
  activeTab: null,
};

els.fileInput.addEventListener("change", async (event) => {
  await handleFiles(Array.from(event.target.files ?? []));
  event.target.value = "";
});

els.downloadBtn.addEventListener("click", () => {
  if (!state.report) return;
  downloadWorkbook(state.report);
});

for (const eventName of ["dragenter", "dragover"]) {
  els.dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    els.dropZone.classList.add("dragging");
  });
}

for (const eventName of ["dragleave", "drop"]) {
  els.dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    els.dropZone.classList.remove("dragging");
  });
}

els.dropZone.addEventListener("drop", async (event) => {
  await handleFiles(Array.from(event.dataTransfer?.files ?? []));
});

async function handleFiles(files) {
  clearMessage();

  const excelFiles = files.filter((file) => /\.(xlsx|xls)$/i.test(file.name));
  if (excelFiles.length === 0) {
    showMessage(["請選擇 Excel 檔案。"]);
    return;
  }

  try {
    const parsedReports = [];
    const errors = [];

    for (const file of excelFiles) {
      try {
        parsedReports.push(await parseWorkbookFile(file));
      } catch (error) {
        errors.push(`${file.name}：${error.message}`);
      }
    }

    if (errors.length) {
      showMessage(errors);
      resetResults("部分檔案無法解析");
      return;
    }

    const dedupedReports = dedupeByMonth(parsedReports);
    state.report = buildReport(dedupedReports);
    state.activeTab = "加總";
    renderAll();
  } catch (error) {
    showMessage([error.message]);
    resetResults("產生失敗");
  }
}

async function parseWorkbookFile(file) {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error("找不到工作表。");

  const sheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: "",
    raw: false,
    blankrows: false,
  });

  const headerIndex = rawRows.findIndex((row) =>
    row.some((cell) => normalizeHeader(cell) === "單位"),
  );
  if (headerIndex < 0) throw new Error("找不到「單位」標題列。");

  const headers = rawRows[headerIndex].map((cell) => String(cell ?? "").trim());
  const columnIndexes = mapColumns(headers);
  const month = detectMonth({ fileName: file.name, sheetName, rows: rawRows });

  const rows = rawRows.slice(headerIndex + 1)
    .map((rawRow) => rowToRecord(rawRow, columnIndexes))
    .filter((row) => row["單位"]);

  return {
    month,
    fileName: file.name,
    sheetName: monthSheetName(month),
    headers: CANONICAL_HEADERS,
    rows,
    rawRows: trimRows(rawRows),
  };
}

function mapColumns(headers) {
  const normalizedHeaders = headers.map(normalizeHeader);
  const indexes = {};

  for (const header of CANONICAL_HEADERS) {
    const index = normalizedHeaders.indexOf(normalizeHeader(header));
    if (index < 0) throw new Error(`缺少欄位「${header}」。`);
    indexes[header] = index;
  }

  return indexes;
}

function rowToRecord(rawRow, columnIndexes) {
  const record = {};
  for (const header of CANONICAL_HEADERS) {
    const value = rawRow[columnIndexes[header]];
    record[header] = header === "單位" ? String(value ?? "").trim() : parseNumber(value);
  }
  return record;
}

function detectMonth({ fileName, sheetName, rows }) {
  const textSources = [
    fileName,
    sheetName,
    ...rows.slice(0, 5).flat().map((value) => String(value ?? "")),
  ];

  for (const text of textSources) {
    const periodMatch = text.match(/統計期間[:：]\s*(?:\d{4}\s*\/\s*)?(\d{1,2})/);
    if (periodMatch) return parseMonth(periodMatch[1]);
  }

  for (const text of [fileName, sheetName]) {
    const simpleMatch = text.match(/(?:^|[^\d])([01]?\d)(?:[^\d]|$)/);
    if (simpleMatch) return parseMonth(simpleMatch[1]);
  }

  throw new Error("無法從檔名、工作表或統計期間辨識月份。");
}

function parseMonth(value) {
  const month = parseInt(value, 10);
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error(`月份不在 1-12 範圍：${value}`);
  }
  return month;
}

function trimRows(rows) {
  return rows
    .map((row) => {
      let last = row.length - 1;
      while (last >= 0 && String(row[last] ?? "").trim() === "") last -= 1;
      return row.slice(0, last + 1);
    })
    .filter((row) => row.some((cell) => String(cell ?? "").trim() !== ""));
}

function dedupeByMonth(reports) {
  const byMonth = new Map();
  for (const report of reports) {
    byMonth.set(report.month, report);
  }
  return Array.from(byMonth.values()).sort((a, b) => a.month - b.month);
}

function renderAll() {
  const { report } = state;
  const totalRow = report.parentRows.at(-1);
  els.monthMetric.textContent = report.months.length;
  els.unitMetric.textContent = Math.max(0, report.totalRows.length - 1).toLocaleString("zh-TW");
  els.totalMetric.textContent = Number(totalRow.at(-1) ?? 0).toLocaleString("zh-TW");
  els.statusMetric.textContent = "已產生";
  els.downloadBtn.disabled = false;

  renderTabs();
  renderActiveTab();
}

function renderTabs() {
  const tabNames = getTabs().map((tab) => tab.name);
  els.tabs.replaceChildren(...tabNames.map((name) => {
    const button = document.createElement("button");
    button.className = `tab-button${state.activeTab === name ? " active" : ""}`;
    button.type = "button";
    button.textContent = name;
    button.addEventListener("click", () => {
      state.activeTab = name;
      renderTabs();
      renderActiveTab();
    });
    return button;
  }));
}

function getTabs() {
  if (!state.report) return [];
  return [
    { name: "加總", rows: state.report.totalRows },
    { name: "母單位月彙總", rows: state.report.parentRows },
    { name: "直條圖", rows: state.report.chartRows },
    ...state.report.monthlyReports.map((report) => ({
      name: report.sheetName,
      rows: rowsForMonthlyPreview(report),
    })),
  ];
}

function renderActiveTab() {
  const tab = getTabs().find((item) => item.name === state.activeTab);
  if (!tab) return;

  els.tableTitle.textContent = tab.name;
  els.tableMeta.textContent = `${Math.max(0, tab.rows.length - 1).toLocaleString("zh-TW")} 筆資料`;
  renderTable(tab.rows);
  renderChart(tab.name === "直條圖" ? tab.rows : null);
}

function rowsForMonthlyPreview(report) {
  return [
    CANONICAL_HEADERS,
    ...report.rows.map((row) => CANONICAL_HEADERS.map((header) => row[header])),
  ];
}

function renderTable(rows) {
  if (!rows.length) {
    els.previewTable.replaceChildren();
    return;
  }

  const [headers, ...bodyRows] = rows;
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  headers.forEach((header, index) => {
    const th = document.createElement("th");
    th.textContent = header;
    if (index > 0) th.classList.add("number");
    headRow.append(th);
  });
  thead.append(headRow);

  const tbody = document.createElement("tbody");
  bodyRows.forEach((row) => {
    const tr = document.createElement("tr");
    row.forEach((cell, index) => {
      const td = document.createElement("td");
      td.textContent = typeof cell === "number" ? cell.toLocaleString("zh-TW") : String(cell ?? "");
      if (index > 0 && typeof cell === "number") td.classList.add("number");
      tr.append(td);
    });
    tbody.append(tr);
  });

  els.previewTable.replaceChildren(thead, tbody);
}

function renderChart(rows) {
  if (!rows) {
    els.chartPanel.hidden = true;
    els.chartPanel.replaceChildren();
    return;
  }

  const data = rows.slice(1, 21);
  const max = Math.max(...data.map((row) => Number(row[1]) || 0), 1);
  els.chartPanel.replaceChildren(...data.map(([label, value]) => {
    const row = document.createElement("div");
    row.className = "bar-row";
    const name = document.createElement("span");
    name.textContent = label;
    const track = document.createElement("div");
    track.className = "bar-track";
    const fill = document.createElement("div");
    fill.className = "bar-fill";
    fill.style.width = `${Math.max(2, (Number(value) / max) * 100)}%`;
    track.append(fill);
    const total = document.createElement("strong");
    total.textContent = Number(value).toLocaleString("zh-TW");
    row.append(name, track, total);
    return row;
  }));
  els.chartPanel.hidden = false;
}

function downloadWorkbook(report) {
  const workbook = XLSX.utils.book_new();

  for (const monthlyReport of report.monthlyReports) {
    const worksheet = XLSX.utils.aoa_to_sheet(monthlyReport.rawRows);
    styleWorksheetColumns(worksheet, monthlyReport.rawRows);
    XLSX.utils.book_append_sheet(workbook, worksheet, monthlyReport.sheetName);
  }

  appendSheet(workbook, "加總", report.totalRows);
  appendSheet(workbook, "母單位月彙總", report.parentRows);
  appendSheet(workbook, "直條圖", report.chartRows);

  XLSX.writeFile(workbook, "總表.xlsx", { compression: true });
}

function appendSheet(workbook, name, rows) {
  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  styleWorksheetColumns(worksheet, rows);
  XLSX.utils.book_append_sheet(workbook, worksheet, name);
}

function styleWorksheetColumns(worksheet, rows) {
  const colCount = rows.reduce((max, row) => Math.max(max, row.length), 0);
  worksheet["!cols"] = Array.from({ length: colCount }, (_, colIndex) => {
    const width = rows.reduce((max, row) => {
      const text = String(row[colIndex] ?? "");
      return Math.max(max, Math.min(text.length + 4, 32));
    }, colIndex === 0 ? 18 : 10);
    return { wch: width };
  });
}

function showMessage(messages) {
  els.messagePanel.innerHTML = messages.map((message) => `<div>${escapeHtml(message)}</div>`).join("");
  els.messagePanel.hidden = false;
}

function clearMessage() {
  els.messagePanel.hidden = true;
  els.messagePanel.replaceChildren();
}

function resetResults(status) {
  state.report = null;
  state.activeTab = null;
  els.downloadBtn.disabled = true;
  els.monthMetric.textContent = "0";
  els.unitMetric.textContent = "0";
  els.totalMetric.textContent = "0";
  els.statusMetric.textContent = status;
  els.tabs.replaceChildren();
  els.previewTable.replaceChildren();
  els.chartPanel.replaceChildren();
  els.chartPanel.hidden = true;
  els.tableTitle.textContent = "尚未產生結果";
  els.tableMeta.textContent = "上傳月報後會顯示總表內容。";
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
