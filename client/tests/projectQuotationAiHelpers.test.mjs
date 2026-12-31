import assert from "node:assert/strict";
import test from "node:test";

import {
  countLowConfidenceItems,
  countTotalDraftItems,
  filterEligibleParentQuotations,
  isFailedQuotationAiStatus,
  isSupportedAiQuotationFile,
  isTerminalQuotationAiStatus,
  MAX_AI_QUOTATION_FILES,
  normalizeAiDraftResult,
  normalizeExtractionSummary,
  normalizeQuotationAiJobState,
  parseQuotationAiSseChunk,
  parseQuotationAiSseEvent,
  resolveQuotationAiStageIndex,
  stripAiDraftMetadataToSections,
  validateQuotationAiStep1,
} from "../src/features/Project/projectQuotationAiHelpers.ts";
import {
  extractQuotationLinkFromToolOrApproval,
  MAX_CHAT_PROJECT_FILES,
} from "../src/features/chat/chatWorkspaceHelpers.ts";

test("stripAiDraftMetadataToSections strips AI metadata and recomputes unitPrice & lineTotal across all 3 modes", () => {
  const sections = [
    {
      clientKey: "ai-sec-1",
      sortOrder: 1,
      code: "I",
      name: "Kết cấu bê tông",
      pricingMode: "DETAILED_BREAKDOWN",
      budgetCategoryCode: "STRUCTURE",
      subtotal: 0,
      items: [
        {
          clientKey: "ai-item-1",
          sortOrder: 1,
          code: "KC.01",
          name: "Bê tông móng M300",
          unit: "m³",
          quantity: 12,
          areaFactor: 1,
          materialUnitPrice: 1_300_000,
          laborUnitPrice: 350_000,
          machineUnitPrice: 150_000,
          unitPrice: 999, // intentionally stale
          lineTotal: 999, // intentionally stale
          materialCatalogId: 42,
          sourceRef: "Layer: S-FOUNDATION",
          confidence: "high",
        },
      ],
    },
    {
      clientKey: "ai-sec-2",
      sortOrder: 2,
      code: "II",
      name: "Mái & Sàn trọn gói",
      pricingMode: "AREA_PACKAGE",
      budgetCategoryCode: "STRUCTURE",
      subtotal: 0,
      items: [
        {
          clientKey: "ai-item-2",
          sortOrder: 1,
          code: "M.01",
          name: "Mái BTCT chống thấm",
          unit: "m²",
          quantity: 80,
          areaFactor: 0.5,
          materialUnitPrice: 0,
          laborUnitPrice: 0,
          machineUnitPrice: 0,
          unitPrice: 6_000_000,
          lineTotal: 0,
          sourceRef: "Block: ROOF-PLAN",
          confidence: "low",
        },
      ],
    },
    {
      clientKey: "ai-sec-3",
      sortOrder: 3,
      code: "III",
      name: "Hệ thống điện",
      pricingMode: null, // inherits quotationPricingMode = UNIT_RATE
      budgetCategoryCode: "ME_FIRE",
      subtotal: 0,
      items: [
        {
          clientKey: "ai-item-3",
          sortOrder: 1,
          code: "EL.01",
          name: "Tủ điện MSB",
          unit: "tủ",
          quantity: 2,
          areaFactor: 1,
          materialUnitPrice: 0,
          laborUnitPrice: 0,
          machineUnitPrice: 0,
          unitPrice: 25_000_000,
          lineTotal: 0,
          sourceRef: "Sheet 1!B14",
          confidence: "medium",
        },
      ],
    },
  ];

  const stripped = stripAiDraftMetadataToSections(sections, "UNIT_RATE");
  assert.equal(stripped.length, 3);

  // Wire contract uses `title`, not `name`, and strips UI-only keys
  assert.equal(stripped[0].title, "Kết cấu bê tông");
  assert.equal("clientKey" in stripped[0], false);
  assert.equal("subtotal" in stripped[0], false);

  const item0 = stripped[0].items[0];
  assert.equal("sourceRef" in item0, false);
  assert.equal("confidence" in item0, false);
  assert.equal("clientKey" in item0, false);
  assert.equal(item0.unitPrice, 1_800_000);
  assert.equal(item0.lineTotal, 21_600_000);
  assert.equal(item0.materialCatalogId, 42);
  assert.equal(item0.budgetCategoryCode, "STRUCTURE");

  // AREA_PACKAGE recomputes quantity * areaFactor * unitPrice
  const item1 = stripped[1].items[0];
  assert.equal(item1.lineTotal, 240_000_000);
  assert.equal("sourceRef" in item1, false);
  assert.equal("confidence" in item1, false);

  // UNIT_RATE inherited from quotationPricingMode
  const item2 = stripped[2].items[0];
  assert.equal(item2.lineTotal, 50_000_000);
  assert.equal(item2.budgetCategoryCode, "ME_FIRE");
});

test("parseQuotationAiSseEvent and parseQuotationAiSseChunk parse progress, result, and error events cleanly", () => {
  const progressBlock = [
    "event: progress",
    'data: {"jobId":"job-1","status":"EXTRACTING_CAD","progressPct":35,"message":"Đang đọc DWG","extractionSummary":{"files_processed":2,"layers_count":18,"blocks_count":45,"texts_count":120,"warnings":["Layer 0 trống"]}}',
  ].join("\n");

  const progressEvt = parseQuotationAiSseEvent(progressBlock);
  assert.ok(progressEvt);
  assert.equal(progressEvt.event, "progress");
  assert.equal(progressEvt.data.status, "EXTRACTING_CAD");
  assert.equal(progressEvt.data.progressPct, 35);
  assert.equal(progressEvt.data.extractionSummary?.filesProcessed, 2);
  assert.equal(progressEvt.data.extractionSummary?.layersCount, 18);
  assert.equal(progressEvt.data.extractionSummary?.blocksCount, 45);
  assert.equal(progressEvt.data.extractionSummary?.textsCount, 120);
  assert.deepEqual(progressEvt.data.extractionSummary?.warnings, ["Layer 0 trống"]);

  // Streaming chunk with CRLF, ping comment, partial trailing frame, and malformed frame
  const chunk1 =
    ": ping\r\n\r\n" +
    'event: progress\r\ndata: {"stage":"MATCHING_PRICES","progressPct":65}\r\n\r\n' +
    "event: progress\r\ndata: {bad json}\r\n\r\n" +
    'event: result\r\ndata: {"title":"Báo giá AI Nhà phố","pricingMode":"UNIT_RATE","sections":[{"code":"I","title":"Phần thô","items":[{"name":"Xây tường gạch","unit":"m²","quantity":100,"unitPrice":320000,"sourceRef":"Layer: A-WALL","confidence":"low"}]}]}';

  const first = parseQuotationAiSseChunk(chunk1);
  assert.equal(first.events.length, 1);
  assert.equal(first.events[0].event, "progress");
  assert.equal(first.events[0].data.stage, "MATCHING_PRICES");
  assert.ok(first.remainder.includes("Báo giá AI Nhà phố"));

  const chunk2 = `${first.remainder}\n\nevent: error\ndata: {"message":"Rate limited","code":"429"}\n\n`;
  const second = parseQuotationAiSseChunk(chunk2);
  assert.equal(second.events.length, 2);
  assert.equal(second.events[0].event, "result");
  assert.equal(second.events[0].data.title, "Báo giá AI Nhà phố");
  assert.equal(second.events[0].data.sections[0].items[0].lineTotal, 32_000_000);
  assert.equal(second.events[0].data.sections[0].items[0].sourceRef, "Layer: A-WALL");
  assert.equal(second.events[0].data.sections[0].items[0].confidence, "low");

  assert.equal(second.events[1].event, "error");
  assert.equal(second.events[1].data.message, "Rate limited");
  assert.equal(second.events[1].data.code, "429");
  assert.equal(second.remainder, "");
});

test("AI wizard validation, file support, stage mapping, and draft counters work accurately", () => {
  // Missing files & missing API key
  const invalid1 = validateQuotationAiStep1({
    fileIds: [],
    mode: "NEW_QUOTATION",
    parentQuotationId: null,
    provider: "google",
    model: "gemini-3.5-flash-lite",
    hasSavedKey: false,
    ephemeralApiKey: "",
    commitTarget: "NEW_DRAFT",
    targetQuotationId: null,
  });
  assert.equal(invalid1.valid, false);
  assert.deepEqual(
    invalid1.errors.map((e) => e.field),
    ["fileIds", "apiKey"],
  );

  // ADDENDUM requires parentQuotationId; EXISTING_DRAFT requires targetQuotationId
  const invalid2 = validateQuotationAiStep1({
    fileIds: [11],
    mode: "ADDENDUM",
    parentQuotationId: null,
    provider: "google",
    model: "gemini-3.5-flash-lite",
    hasSavedKey: true,
    commitTarget: "EXISTING_DRAFT",
    targetQuotationId: null,
  });
  assert.equal(invalid2.valid, false);
  assert.deepEqual(
    invalid2.errors.map((e) => e.field),
    ["parentQuotationId", "targetQuotationId"],
  );

  // Valid with ephemeral key when saved key is absent
  const valid = validateQuotationAiStep1({
    fileIds: [11, 12],
    mode: "ADDENDUM",
    parentQuotationId: 5,
    provider: "openai",
    model: "gpt-6.1-terra",
    hasSavedKey: false,
    ephemeralApiKey: "sk-proj-test-key",
    commitTarget: "NEW_DRAFT",
    targetQuotationId: null,
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.errors.length, 0);

  // Supported extensions
  assert.equal(isSupportedAiQuotationFile("mat-bang-tang-1.dwg"), true);
  assert.equal(isSupportedAiQuotationFile("ket-cau.DXF"), true);
  assert.equal(isSupportedAiQuotationFile("boq-mau.xlsx"), true);
  assert.equal(isSupportedAiQuotationFile("spec.pdf"), true);
  assert.equal(isSupportedAiQuotationFile("hien-trang.webp"), true);
  assert.equal(isSupportedAiQuotationFile("archive.zip"), false);
  assert.equal(isSupportedAiQuotationFile("installer.exe"), false);

  // Stage & status helpers
  assert.equal(resolveQuotationAiStageIndex("EXTRACTING_CAD"), 0);
  assert.equal(resolveQuotationAiStageIndex("MATCHING_PRICES"), 1);
  assert.equal(resolveQuotationAiStageIndex("GENERATING_BOQ"), 2);
  assert.equal(resolveQuotationAiStageIndex("COMPLETED"), 3);
  assert.equal(isTerminalQuotationAiStatus("COMPLETED"), true);
  assert.equal(isTerminalQuotationAiStatus("FAILED"), true);
  assert.equal(isTerminalQuotationAiStatus("GENERATING_BOQ"), false);
  assert.equal(isFailedQuotationAiStatus("FAILED"), true);
  assert.equal(isFailedQuotationAiStatus("COMPLETED"), false);

  const normalizedJob = normalizeQuotationAiJobState({
    job_id: "job-xyz",
    status: "COMPLETED",
    result: {
      title: "Draft BOQ",
      pricingMode: "UNIT_RATE",
      sections: [
        {
          title: "Chương 1",
          items: [
            { name: "Mục A", unit: "m²", quantity: 10, unitPrice: 100_000, confidence: "low" },
            { name: "Mục B", unit: "m²", quantity: 5, unitPrice: 200_000, confidence: "high" },
          ],
        },
      ],
    },
  });
  assert.equal(normalizedJob.jobId, "job-xyz");
  assert.ok(normalizedJob.result);
  assert.equal(countTotalDraftItems(normalizedJob.result.sections), 2);
  assert.equal(countLowConfidenceItems(normalizedJob.result.sections), 1);

  const normalizedDraft = normalizeAiDraftResult({
    draft: {
      title: "PL Phát sinh",
      is_variation_order: true,
      parent_quotation_id: 9,
      sections: [],
    },
  });
  assert.equal(normalizedDraft.isVariationOrder, true);
  assert.equal(normalizedDraft.parentQuotationId, 9);
});

test("extractQuotationLinkFromToolOrApproval resolves /projects/:projectId?tab=quotations for quotation tools", () => {
  const fromResult = extractQuotationLinkFromToolOrApproval({
    toolName: "create_quotation_draft",
    args: { title: "Báo giá AI" },
    result: { projectId: 14, code: "BG-14-V2" },
  });
  assert.deepEqual(fromResult, {
    projectId: 14,
    quotationCode: "BG-14-V2",
    url: "/projects/14?tab=quotations",
  });

  const fromJsonStringResult = extractQuotationLinkFromToolOrApproval({
    toolName: "generate_boq_from_dwg",
    result: JSON.stringify({ data: { project_id: 22, quotationCode: "VO-22-01" } }),
  });
  assert.deepEqual(fromJsonStringResult, {
    projectId: 22,
    quotationCode: "VO-22-01",
    url: "/projects/22?tab=quotations",
  });

  const fromFallbackProject = extractQuotationLinkFromToolOrApproval({
    toolName: "import_quotation_items",
    args: {},
    fallbackProjectId: 7,
  });
  assert.deepEqual(fromFallbackProject, {
    projectId: 7,
    url: "/projects/7?tab=quotations",
  });

  // Unrelated tools return null
  const unrelated = extractQuotationLinkFromToolOrApproval({
    toolName: "create_folder",
    args: { projectId: 7, name: "Hồ sơ" },
    result: { projectId: 7 },
  });
  assert.equal(unrelated, null);
  assert.equal(MAX_CHAT_PROJECT_FILES, 4);
});

test("QC Wire Contract: suggestedTitle/suggestedNote, defaults propagation, object error, SSE stages, and extractionSummary string/object", () => {
  // 1. suggestedTitle & suggestedNote take precedence over title & note, and defaults propagate without 5/3/10/8 fallback
  const customDefaults = {
    title: "Default Title",
    pricingMode: "DETAILED_BREAKDOWN",
    isVariationOrder: true,
    parentQuotationId: 19,
    overheadPct: 7.5,
    contingencyPct: 4.5,
    profitPct: 14,
    vatPct: 10,
  };

  const draftWithSuggested = normalizeAiDraftResult(
    {
      suggestedTitle: "Báo giá kết cấu thép (AI đề xuất)",
      title: "Generic Title",
      suggestedNote: "Đã bóc từ bản vẽ KC-01 đến KC-05",
      note: "Fallback note",
      sections: [
        {
          title: "Phần móng",
          items: [
            {
              name: "Bê tông M300",
              unit: "m³",
              quantity: 10,
              materialUnitPrice: 1_200_000,
              laborUnitPrice: 300_000,
              machineUnitPrice: 100_000,
            },
          ],
        },
      ],
    },
    customDefaults,
  );

  assert.equal(draftWithSuggested.title, "Báo giá kết cấu thép (AI đề xuất)");
  assert.equal(draftWithSuggested.note, "Đã bóc từ bản vẽ KC-01 đến KC-05");
  assert.equal(draftWithSuggested.pricingMode, "DETAILED_BREAKDOWN");
  assert.equal(draftWithSuggested.isVariationOrder, true);
  assert.equal(draftWithSuggested.parentQuotationId, 19);
  assert.equal(draftWithSuggested.overheadPct, 7.5);
  assert.equal(draftWithSuggested.contingencyPct, 4.5);
  assert.equal(draftWithSuggested.profitPct, 14);
  assert.equal(draftWithSuggested.vatPct, 10);
  // Item computed using propagated DETAILED_BREAKDOWN pricingMode
  assert.equal(draftWithSuggested.sections[0].items[0].unitPrice, 1_600_000);
  assert.equal(draftWithSuggested.sections[0].items[0].lineTotal, 16_000_000);

  // SSE event and chunk forward defaults into normalizeAiDraftResult
  const sseWithDefaults = parseQuotationAiSseEvent(
    'event: result\ndata: {"suggested_title":"PL-02 AI","suggested_note":"Phát sinh tầng 3","sections":[]}',
    customDefaults,
  );
  assert.ok(sseWithDefaults && sseWithDefaults.event === "result");
  assert.equal(sseWithDefaults.data.title, "PL-02 AI");
  assert.equal(sseWithDefaults.data.note, "Phát sinh tầng 3");
  assert.equal(sseWithDefaults.data.pricingMode, "DETAILED_BREAKDOWN");
  assert.equal(sseWithDefaults.data.overheadPct, 7.5);
  assert.equal(sseWithDefaults.data.vatPct, 10);

  // 2. normalizeQuotationAiJobState extracts object error { code, message } + string error
  const failedObjJob = normalizeQuotationAiJobState({
    jobId: "job-err-1",
    status: "FAILED",
    error: { code: "CAD_PARSE_ERROR", message: "Không đọc được tệp DWG bị hỏng" },
  });
  assert.equal(failedObjJob.status, "FAILED");
  assert.equal(failedObjJob.error, "Không đọc được tệp DWG bị hỏng");
  assert.equal(failedObjJob.errorCode, "CAD_PARSE_ERROR");

  const failedStrJob = normalizeQuotationAiJobState({
    jobId: "job-err-2",
    status: "FAILED",
    error: "Provider timeout",
  });
  assert.equal(failedStrJob.error, "Provider timeout");
  assert.equal(failedStrJob.errorCode, null);

  // Polling job normalization also forwards defaults
  const completedPollJob = normalizeQuotationAiJobState(
    {
      jobId: "job-ok-1",
      status: "COMPLETED",
      result: { suggestedTitle: "Poll Draft", sections: [] },
    },
    "job-ok-1",
    customDefaults,
  );
  assert.equal(completedPollJob.result?.title, "Poll Draft");
  assert.equal(completedPollJob.result?.pricingMode, "DETAILED_BREAKDOWN");
  assert.equal(completedPollJob.result?.profitPct, 14);

  // 3. resolveQuotationAiStageIndex maps all BE SSE stage names
  assert.equal(resolveQuotationAiStageIndex("EXTRACTING_FILES"), 0);
  assert.equal(resolveQuotationAiStageIndex("EXTRACTING_CAD"), 0);
  assert.equal(resolveQuotationAiStageIndex("LOADING_CONTEXT"), 1);
  assert.equal(resolveQuotationAiStageIndex("MATCHING_PRICES"), 1);
  assert.equal(resolveQuotationAiStageIndex("GENERATING_DRAFT"), 2);
  assert.equal(resolveQuotationAiStageIndex("VERIFYING_TOTALS"), 2);
  assert.equal(resolveQuotationAiStageIndex("COMPLETED"), 3);

  // 4. normalizeExtractionSummary supports plain string AND structured { files, summaryText }
  const strSummary = normalizeExtractionSummary("Đã đọc 2 bản vẽ DWG và 1 bảng PDF.");
  assert.ok(strSummary);
  assert.equal(strSummary.summaryText, "Đã đọc 2 bản vẽ DWG và 1 bảng PDF.");
  assert.equal(strSummary.filesProcessed, 0);

  const structuredSummary = normalizeExtractionSummary({
    filesProcessed: 2,
    summaryText: "2 files extracted with 14 CAD layers",
    files: [{ fileName: "A-101.dwg", layersCount: 14, blocksCount: 6, textsCount: 30 }],
  });
  assert.ok(structuredSummary);
  assert.equal(structuredSummary.filesProcessed, 2);
  assert.equal(structuredSummary.layersCount, 14);
  assert.equal(structuredSummary.summaryText, "2 files extracted with 14 CAD layers");
});

test("QC Validation: max 8 files cap and eligibleParentQuotations filtering", () => {
  assert.equal(MAX_AI_QUOTATION_FILES, 8);

  // 8 files passes
  const ok8 = validateQuotationAiStep1({
    fileIds: [1, 2, 3, 4, 5, 6, 7, 8],
    mode: "NEW_QUOTATION",
    parentQuotationId: null,
    provider: "google",
    model: "gemini-3.5-flash-lite",
    hasSavedKey: true,
    commitTarget: "NEW_DRAFT",
    targetQuotationId: null,
  });
  assert.equal(ok8.valid, true);

  // 9 unique files fails with bilingual max-8 error
  const over8 = validateQuotationAiStep1({
    fileIds: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    mode: "NEW_QUOTATION",
    parentQuotationId: null,
    provider: "google",
    model: "gemini-3.5-flash-lite",
    hasSavedKey: true,
    commitTarget: "NEW_DRAFT",
    targetQuotationId: null,
  });
  assert.equal(over8.valid, false);
  assert.equal(over8.errors.length, 1);
  assert.equal(over8.errors[0].field, "fileIds");
  assert.match(over8.errors[0].messageEn, /8/);
  assert.match(over8.errors[0].messageVi, /8/);

  // eligibleParentQuotations excludes variation orders, REJECTED, and SUPERSEDED
  const eligible = filterEligibleParentQuotations([
    { id: 1, isVariationOrder: false, status: "APPROVED" },
    { id: 2, isVariationOrder: false, status: "SENT" },
    { id: 3, isVariationOrder: false, status: "DRAFT" },
    { id: 4, isVariationOrder: true, status: "APPROVED" },
    { id: 5, isVariationOrder: false, status: "REJECTED" },
    { id: 6, isVariationOrder: false, status: "SUPERSEDED" },
  ]);
  assert.deepEqual(
    eligible.map((q) => q.id),
    [1, 2, 3],
  );
});

test("QC Re-verification: normalizeExtractionSummary handles singular layerCount/blockCount/textCount/sheetCount/rowCount and aggregates totals", () => {
  const fromSingularFiles = normalizeExtractionSummary({
    files: [
      {
        fileId: 10,
        fileName: "KT-01.dwg",
        fileType: "DWG",
        layerCount: 12,
        blockCount: 8,
        textCount: 45,
      },
      {
        file_id: 11,
        file_name: "KC-02.dxf",
        layer_count: 5,
        block_count: 4,
        text_count: 15,
      },
      {
        fileId: 12,
        fileName: "boq.xlsx",
        sheetCount: 3,
        rowCount: 120,
      },
    ],
    summaryText: "Extracted 2 CAD files and 1 Excel workbook",
  });

  assert.ok(fromSingularFiles);
  assert.equal(fromSingularFiles.filesProcessed, 3);
  assert.equal(fromSingularFiles.layersCount, 17);
  assert.equal(fromSingularFiles.blocksCount, 12);
  assert.equal(fromSingularFiles.textsCount, 60);
  assert.equal(fromSingularFiles.files[0].layersCount, 12);
  assert.equal(fromSingularFiles.files[0].blocksCount, 8);
  assert.equal(fromSingularFiles.files[0].textsCount, 45);
  assert.equal(fromSingularFiles.files[1].layersCount, 5);
  assert.equal(fromSingularFiles.files[1].blocksCount, 4);
  assert.equal(fromSingularFiles.files[1].textsCount, 15);
  assert.equal(fromSingularFiles.files[2].sheetsCount, 3);
  assert.equal(fromSingularFiles.files[2].rowsCount, 120);
  assert.equal(
    fromSingularFiles.summaryText,
    "Extracted 2 CAD files and 1 Excel workbook",
  );
});
