import test from "node:test";
import assert from "node:assert/strict";

import {
  buildReport,
  inferParentUnit,
  monthSheetName,
  parseNumber,
} from "../src/report-core.js";

const headers = [
  "單位",
  "總數(正常車及警示車)",
  "正常車",
  "警示車",
  "失車",
  "註(吊)銷",
  "典當車",
  "AB車",
  "權利車",
  "偽造車",
  "警示車_未分類",
];

function monthlyReport(month, rows) {
  return {
    month,
    sheetName: monthSheetName(month),
    headers,
    rows: rows.map((row) => {
      const out = {};
      headers.forEach((header, index) => {
        out[header] = row[index];
      });
      return out;
    }),
    rawRows: [headers, ...rows],
  };
}

test("formats months as two digit worksheet names", () => {
  assert.equal(monthSheetName(1), "01");
  assert.equal(monthSheetName("6"), "06");
  assert.equal(monthSheetName("12"), "12");
});

test("parses numeric strings and empty values", () => {
  assert.equal(parseNumber("1,234"), 1234);
  assert.equal(parseNumber(" 08 "), 8);
  assert.equal(parseNumber(null), 0);
  assert.equal(parseNumber(""), 0);
});

test("infers parent unit names from police unit labels", () => {
  assert.equal(inferParentUnit("高市鼓山分局龍華派出所"), "高市鼓山分局");
  assert.equal(inferParentUnit("高市警局保大黎明中隊"), "高市警局保大");
  assert.equal(inferParentUnit("高市警局交大機動分隊"), "高市警局交大");
  assert.equal(inferParentUnit("高市警局婦幼隊"), "高市警局婦幼隊");
});

test("builds full-unit totals, parent monthly summary, and chart rows", () => {
  const reports = [
    monthlyReport(1, [
      ["高市鼓山分局龍華派出所", "10", "8", "2", "1", "1", "0", "0", "0", "0", "0"],
      ["高市警局保大黎明中隊", "30", "28", "2", "0", "2", "0", "0", "0", "0", "0"],
      ["小計", "40", "36", "4", "1", "3", "0", "0", "0", "0", "0"],
    ]),
    monthlyReport(2, [
      ["高市鼓山分局龍華派出所", "5", "5", "0", "0", "0", "0", "0", "0", "0", "0"],
      ["高市鼓山分局鼓山派出所", "7", "6", "1", "0", "1", "0", "0", "0", "0", "0"],
      ["高市警局保大雷霆中隊", "4", "4", "0", "0", "0", "0", "0", "0", "0", "0"],
      ["小計", "16", "15", "1", "0", "1", "0", "0", "0", "0", "0"],
    ]),
  ];

  const report = buildReport(reports);

  assert.deepEqual(report.totalRows[0], headers);
  assert.deepEqual(report.totalRows[1], [
    "高市鼓山分局龍華派出所",
    15,
    13,
    2,
    1,
    1,
    0,
    0,
    0,
    0,
    0,
  ]);

  assert.deepEqual(report.parentRows[0], ["母單位", "1月", "2月", "總計"]);
  assert.deepEqual(report.parentRows.find((row) => row[0] === "高市鼓山分局"), [
    "高市鼓山分局",
    10,
    12,
    22,
  ]);
  assert.deepEqual(report.parentRows.at(-1), ["總計", 40, 16, 56]);
  assert.deepEqual(report.totalRows.find((row) => row[0] === "小計"), [
    "小計",
    56,
    51,
    5,
    1,
    4,
    0,
    0,
    0,
    0,
    0,
  ]);

  assert.deepEqual(report.chartRows[0], ["母單位", "總計"]);
  assert.deepEqual(report.chartRows[1], ["高市警局保大", 34]);
  assert.deepEqual(report.chartRows[2], ["高市鼓山分局", 22]);
});
