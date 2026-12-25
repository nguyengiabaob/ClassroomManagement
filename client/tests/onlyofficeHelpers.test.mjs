import assert from "node:assert/strict";
import test from "node:test";

import {
  formatCellValue,
  getDocumentServerHostLabel,
  getExcelColumnLabel,
  getFallbackPreviewKind,
  getOfficeDocumentType,
  getOfficeExtension,
  isMixedContentDocumentServer,
  isOfficeDocument,
  normalizeDocumentServerUrl,
  normalizeOnlyOfficeLang,
  normalizeSheetRows,
  parseCsvText,
} from "../src/features/FilesPage/onlyofficeHelpers.ts";
import { fetchPublicOnlyOfficeConfig } from "../src/features/FilesPage/onlyofficeService.ts";

test("isOfficeDocument recognizes all supported Office formats and rejects non-Office or active web files", () => {
  const supported = [
    "contract.doc",
    "proposal.DOCX",
    "boq.xls",
    "estimate.xlsx?v=2",
    "deck.ppt",
    "review.pptx#slide=1",
    "memo.odt",
    "budget.ods",
    "slides.odp",
    "notes.rtf",
    "materials.csv",
  ];
  for (const name of supported) {
    assert.equal(isOfficeDocument(name), true, `Expected ${name} to be Office`);
  }

  // MIME fallback when filename has no extension
  assert.equal(
    isOfficeDocument(
      "unnamed",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ),
    true,
  );
  assert.equal(
    isOfficeDocument(
      "unnamed",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet; charset=binary",
    ),
    true,
  );
  assert.equal(isOfficeDocument("unnamed", "text/csv; charset=utf-8"), true);

  // Non-Office and dangerous active web formats must be rejected
  assert.equal(isOfficeDocument("plan.pdf", "application/pdf"), false);
  assert.equal(isOfficeDocument("photo.png", "image/png"), false);
  assert.equal(isOfficeDocument("tower.ifc", "model/ifc"), false);
  assert.equal(isOfficeDocument("evil.html", "text/csv"), false);
  assert.equal(isOfficeDocument("vector.svg", "application/msword"), false);
  assert.equal(isOfficeDocument("script.js", "text/csv"), false);
  assert.equal(isOfficeDocument(null, null), false);
});

test("getOfficeDocumentType classifies word, cell, and slide accurately", () => {
  assert.equal(getOfficeDocumentType("spec.doc"), "word");
  assert.equal(getOfficeDocumentType("spec.docx"), "word");
  assert.equal(getOfficeDocumentType("spec.odt"), "word");
  assert.equal(getOfficeDocumentType("spec.rtf"), "word");

  assert.equal(getOfficeDocumentType("boq.xls"), "cell");
  assert.equal(getOfficeDocumentType("boq.xlsx"), "cell");
  assert.equal(getOfficeDocumentType("boq.ods"), "cell");
  assert.equal(getOfficeDocumentType("boq.csv"), "cell");

  assert.equal(getOfficeDocumentType("pitch.ppt"), "slide");
  assert.equal(getOfficeDocumentType("pitch.pptx"), "slide");
  assert.equal(getOfficeDocumentType("pitch.odp"), "slide");

  assert.equal(getOfficeDocumentType("drawing.dwg"), null);
  assert.equal(getOfficeExtension("report.DOCX?dl=1"), "docx");
});

test("getFallbackPreviewKind distinguishes docx, xlsx, csv, and unsupported legacy/slide formats", () => {
  assert.equal(getFallbackPreviewKind("report.docx"), "docx");
  assert.equal(getFallbackPreviewKind("budget.xlsx"), "xlsx");
  assert.equal(getFallbackPreviewKind("export.csv"), "csv");

  assert.equal(getFallbackPreviewKind("legacy.doc"), "unsupported");
  assert.equal(getFallbackPreviewKind("legacy.xls"), "unsupported");
  assert.equal(getFallbackPreviewKind("slides.ppt"), "unsupported");
  assert.equal(getFallbackPreviewKind("slides.pptx"), "unsupported");
  assert.equal(getFallbackPreviewKind("doc.odt"), "unsupported");
  assert.equal(getFallbackPreviewKind("notes.rtf"), "unsupported");
});

test("parseCsvText handles RFC-4180 quotes, escaped quotes, embedded newlines, BOM, and row caps", () => {
  const csv = [
    '\uFEFFItem,Description,"Unit, Price"',
    'Steel,"Rebar ""D16""\nGrade CB400",18500',
    "Cement,PCB40,92000",
    "Sand,River sand,310000",
    "",
  ].join("\r\n");

  const full = parseCsvText(csv, 10);
  assert.equal(full.totalRows, 4);
  assert.equal(full.truncated, false);
  assert.equal(full.columnCount, 3);
  assert.deepEqual(full.rows[0], ["Item", "Description", "Unit, Price"]);
  assert.deepEqual(full.rows[1], ["Steel", 'Rebar "D16"\nGrade CB400', "18500"]);
  assert.deepEqual(full.rows[3], ["Sand", "River sand", "310000"]);

  const capped = parseCsvText(csv, 2);
  assert.equal(capped.totalRows, 4);
  assert.equal(capped.truncated, true);
  assert.equal(capped.rows.length, 2);

  const empty = parseCsvText("");
  assert.deepEqual(empty, {
    rows: [],
    totalRows: 0,
    truncated: false,
    columnCount: 0,
  });
});

test("normalizeSheetRows, formatCellValue, and getExcelColumnLabel format spreadsheet values safely", () => {
  assert.equal(formatCellValue(null), "");
  assert.equal(formatCellValue(undefined), "");
  assert.equal(formatCellValue(42.5), "42.5");
  assert.equal(formatCellValue(true), "TRUE");
  assert.equal(formatCellValue(false), "FALSE");
  assert.equal(formatCellValue(new Date("2026-12-25T00:00:00Z")), "2026-12-25");
  assert.equal(
    formatCellValue(new Date("2026-12-25T09:30:00Z")),
    "2026-12-25 09:30",
  );

  const normalized = normalizeSheetRows(
    [
      ["Code", "Qty", "Active", null],
      ["A-01", 10, true, ""],
      ["A-02", 25, false],
      [null, "", null],
    ],
    2,
  );
  assert.equal(normalized.totalRows, 3);
  assert.equal(normalized.truncated, true);
  assert.equal(normalized.columnCount, 3);
  assert.deepEqual(normalized.rows, [
    ["Code", "Qty", "Active"],
    ["A-01", "10", "TRUE"],
  ]);

  assert.equal(getExcelColumnLabel(0), "A");
  assert.equal(getExcelColumnLabel(25), "Z");
  assert.equal(getExcelColumnLabel(26), "AA");
  assert.equal(getExcelColumnLabel(27), "AB");
  assert.equal(getExcelColumnLabel(51), "AZ");
  assert.equal(getExcelColumnLabel(52), "BA");
});

test("URL, mixed-content, and language helpers validate ONLYOFFICE document server endpoints", () => {
  assert.equal(
    normalizeDocumentServerUrl("https://office.longdainam.com///"),
    "https://office.longdainam.com",
  );
  assert.equal(normalizeDocumentServerUrl("javascript:alert(1)"), "");
  assert.equal(normalizeDocumentServerUrl("not a url"), "");

  assert.equal(
    getDocumentServerHostLabel("https://office.longdainam.com:8443/"),
    "office.longdainam.com:8443",
  );

  assert.equal(
    isMixedContentDocumentServer("http://office.local:8082", "https:"),
    true,
  );
  assert.equal(
    isMixedContentDocumentServer("https://office.longdainam.com", "https:"),
    false,
  );
  assert.equal(
    isMixedContentDocumentServer("http://office.local:8082", "http:"),
    false,
  );

  assert.equal(normalizeOnlyOfficeLang("en"), "en");
  assert.equal(normalizeOnlyOfficeLang("en-US"), "en");
  assert.equal(normalizeOnlyOfficeLang("vi"), "vi");
  assert.equal(normalizeOnlyOfficeLang(undefined), "vi");
});

test("fetchPublicOnlyOfficeConfig sends no Authorization header and enforces view-only canEdit: false", async () => {
  const prevFetch = globalThis.fetch;
  try {
    let seenUrl = "";
    let seenHeaders;
    globalThis.fetch = async (url, init) => {
      seenUrl = String(url);
      seenHeaders = init?.headers;
      return new Response(
        JSON.stringify({
          configured: true,
          documentServerUrl: "https://office.longdainam.com/",
          config: { documentType: "word", editorConfig: { mode: "view" } },
          token: "signed-jwt",
          canEdit: true, // Even if a buggy server sends true, public helper must force false
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const res = await fetchPublicOnlyOfficeConfig(
      "tok/abc",
      "en",
      undefined,
      "https://api.longdainam.com/",
    );
    assert.equal(
      seenUrl,
      "https://api.longdainam.com/api/public/files/tok%2Fabc/office-config?lang=en",
    );
    assert.equal(seenHeaders?.Authorization, undefined);
    assert.equal(seenHeaders?.authorization, undefined);
    assert.equal(res.configured, true);
    assert.equal(res.documentServerUrl, "https://office.longdainam.com");
    assert.equal(res.canEdit, false);
    assert.equal(res.token, "signed-jwt");

    globalThis.fetch = async () => new Response("", { status: 404 });
    const unconfigured = await fetchPublicOnlyOfficeConfig(
      "missing",
      "vi",
      undefined,
      "https://api.longdainam.com",
    );
    assert.deepEqual(unconfigured, { configured: false });
  } finally {
    globalThis.fetch = prevFetch;
  }
});
