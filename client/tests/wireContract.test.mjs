import assert from "node:assert/strict";
import test from "node:test";

import {
  buildProjectCostConfigUpdatePayload,
  buildQuotationTemplatePayload,
  buildQuotationUpdatePayload,
  DEFAULT_BUDGET_CATEGORIES,
  normalizeProjectCostConfig,
  normalizeQuotationDetail,
  normalizeQuotationSection,
} from "../src/features/Project/projectQuotationHelpers.ts";
import {
  buildMaterialCatalogPayload,
  buildProjectMaterialsCsv,
  buildSupplierPayload,
  computeTransactionPreview,
  getOverPlanExcessPct,
  normalizeMaterialCatalogItem,
  normalizeProjectMaterialRow,
  normalizeSupplierItem,
} from "../src/features/Materials/materialsHelpers.ts";
import {
  canCreateSubcontractAcceptance,
  computeAttendanceCostPreview,
  getAllowedPaymentStatusTransitions,
  normalizeProjectLaborSummary,
  requiresDirectorApprovalForAmount,
  validateAndBuildSubcontractAcceptancePayload,
} from "../src/features/Labor/laborHelpers.ts";
import {
  filterPortfolioAlerts,
  normalizePortfolioSummary,
} from "../src/features/dashboard/dashboardHelpers.ts";

// =============================================================================
// PHASE 1: QUOTATION / BOQ / TEMPLATE / COST CONFIG WIRE CONTRACTS
// =============================================================================

test("Phase 1: normalizeQuotationDetail parses real BE DTO (sections.title, machineUnitPrice, lineTotal, categoryBreakdown.pct, note) and outbound serializers match BE DTO", () => {
  const backendQuotationDetailFixture = {
    id: 42,
    projectId: 7,
    code: "QT-2026-042",
    version: 1,
    title: "Báo giá phần thô & M&E Block A",
    status: "DRAFT",
    pricingMode: "DETAILED_BREAKDOWN",
    isVariationOrder: false,
    parentQuotationId: null,
    clientName: "Công ty Địa ốc Sài Gòn",
    clientPhone: "0909111222",
    clientAddress: "Quận 7, TP.HCM",
    validUntil: "2027-02-28",
    directCostTotal: 250_000_000,
    overheadPct: 6,
    overheadAmount: 15_000_000,
    contingencyPct: 4,
    contingencyAmount: 10_000_000,
    profitPct: 10,
    profitAmount: 27_500_000,
    subtotalBeforeVat: 302_500_000,
    vatPct: 8,
    vatAmount: 24_200_000,
    grandTotal: 326_700_000,
    note: "Tạm ứng 30% sau khi ký hợp đồng, bảo hành 24 tháng.",
    sections: [
      {
        id: 1001,
        sortOrder: 1,
        code: "I",
        title: "Kết cấu móng & thân BTCT",
        pricingMode: "DETAILED_BREAKDOWN",
        budgetCategoryCode: "STRUCTURE",
        sectionTotal: 185_000_000,
        items: [
          {
            id: 5001,
            sortOrder: 1,
            code: "KC-01",
            name: "Bê tông móng M300 đá 1x2",
            unit: "m³",
            quantity: 100,
            areaFactor: 1,
            materialUnitPrice: 1_350_000,
            laborUnitPrice: 320_000,
            machineUnitPrice: 180_000,
            unitPrice: 1_850_000,
            lineTotal: 185_000_000,
            budgetCategoryCode: "STRUCTURE",
          },
        ],
      },
      {
        id: 1002,
        sortOrder: 2,
        code: "",
        title: "Hệ thống điện nước PCCC",
        pricingMode: "UNIT_RATE",
        budgetCategoryCode: "ME_FIRE",
        sectionTotal: 65_000_000,
        items: [
          {
            id: 5002,
            sortOrder: 1,
            code: "ME-01",
            name: "Tủ điện tổng MSB 400A",
            unit: "tủ",
            quantity: 1,
            areaFactor: 1,
            materialUnitPrice: 0,
            laborUnitPrice: 0,
            machineUnitPrice: 0,
            unitPrice: 65_000_000,
            lineTotal: 65_000_000,
            budgetCategoryCode: "ME_FIRE",
          },
        ],
      },
    ],
    categoryBreakdown: [
      {
        categoryCode: "STRUCTURE",
        name: "Kết cấu & Phần thô",
        amount: 185_000_000,
        pct: 74,
      },
      {
        categoryCode: "ME_FIRE",
        name: "Cơ điện & PCCC",
        amount: 65_000_000,
        pct: 26,
      },
    ],
  };

  const detail = normalizeQuotationDetail(backendQuotationDetailFixture);

  // Inbound read checks
  assert.equal(detail.sections[0].name, "Kết cấu móng & thân BTCT");
  assert.equal(detail.sections[0].subtotal, 185_000_000);
  assert.equal(detail.sections[1].name, "Hệ thống điện nước PCCC");
  assert.equal(detail.sections[1].subtotal, 65_000_000);
  assert.equal(detail.sections[0].items[0].machineUnitPrice, 180_000);
  assert.equal(detail.sections[0].items[0].lineTotal, 185_000_000);
  assert.equal(detail.categoryBreakdown[0].pct, 74);
  assert.equal(detail.categoryBreakdown[1].pct, 26);

  // Empty-item backend section preserves sectionTotal cleanly
  const emptyItemsSection = normalizeQuotationSection({
    id: 1003,
    sortOrder: 3,
    code: "III",
    title: "Chi phí tạm tính",
    sectionTotal: 12_500_000,
    items: [],
  });
  assert.equal(emptyItemsSection.name, "Chi phí tạm tính");
  assert.equal(emptyItemsSection.subtotal, 12_500_000);
  assert.equal(
    detail.note,
    "Tạm ứng 30% sau khi ký hợp đồng, bảo hành 24 tháng.",
  );

  // Outbound update serializer checks
  const outbound = buildQuotationUpdatePayload(detail);
  assert.equal(outbound.note, "Tạm ứng 30% sau khi ký hợp đồng, bảo hành 24 tháng.");
  assert.equal("notes" in outbound, false);
  assert.equal("terms" in outbound, false);

  assert.equal(outbound.sections[0].code, "I");
  assert.equal(outbound.sections[0].title, "Kết cấu móng & thân BTCT");
  assert.equal("name" in outbound.sections[0], false);

  // Blank section code falls back to non-empty zero-padded index ("02")
  assert.equal(outbound.sections[1].code, "02");
  assert.equal(outbound.sections[1].title, "Hệ thống điện nước PCCC");

  // Outbound item keys use machineUnitPrice & lineTotal (not equipmentUnitPrice / amount)
  const item0 = outbound.sections[0].items[0];
  assert.equal(item0.machineUnitPrice, 180_000);
  assert.equal(item0.lineTotal, 185_000_000);
  assert.equal("equipmentUnitPrice" in item0, false);

  // Outbound Save-as-Template serializer checks
  const tplPayload = buildQuotationTemplatePayload({
    code: "",
    name: "Mẫu Nhà xưởng chuẩn",
    description: "Bóc tách kết cấu + M&E",
    profileCode: "CIVIL_INDUSTRIAL",
    quotation: detail,
    timestamp: 1700001234,
  });
  assert.ok(tplPayload.code.startsWith("TPL-"));
  assert.equal(tplPayload.templateData.sections[0].code, "I");
  assert.equal(tplPayload.templateData.sections[0].title, "Kết cấu móng & thân BTCT");
  assert.equal(tplPayload.templateData.sections[1].code, "02");
  assert.equal(
    tplPayload.templateData.sections[0].items[0].machineUnitPrice,
    180_000,
  );
  assert.equal(
    tplPayload.templateData.sections[0].items[0].lineTotal,
    185_000_000,
  );

  // Budget category presets match backend codes
  assert.deepEqual(
    DEFAULT_BUDGET_CATEGORIES.map((c) => c.code),
    ["STRUCTURE", "ME_FIRE", "LABOR_OPS", "MACHINE", "CONTINGENCY", "GENERAL"],
  );
});

test("Phase 1: normalizeProjectCostConfig & buildProjectCostConfigUpdatePayload use exact BE OT multiplier keys", () => {
  const backendCostConfigFixture = {
    id: 9,
    projectId: 7,
    profileCode: "CIVIL_INDUSTRIAL",
    defaultPricingMode: "DETAILED_BREAKDOWN",
    materialCostPolicy: "ON_SITE_ISSUE",
    enableCentralWarehouse: true,
    enableDailyAttendance: true,
    enableSubcontract: true,
    enableSalaryAllocation: true,
    defaultOverheadPct: 6.5,
    defaultContingencyPct: 5,
    defaultProfitPct: 10,
    defaultVatPct: 8,
    otNormalMultiplier: 1.6,
    otWeekendMultiplier: 2.2,
    otHolidayMultiplier: 3.5,
    approvalRequiredAbove: 100_000_000,
  };

  const cfg = normalizeProjectCostConfig(backendCostConfigFixture, 7);
  assert.equal(cfg.otNormalMultiplier, 1.6);
  assert.equal(cfg.otWeekendMultiplier, 2.2);
  assert.equal(cfg.otHolidayMultiplier, 3.5);

  const outbound = buildProjectCostConfigUpdatePayload(cfg);
  assert.equal(outbound.otNormalMultiplier, 1.6);
  assert.equal(outbound.otWeekendMultiplier, 2.2);
  assert.equal(outbound.otHolidayMultiplier, 3.5);
  assert.equal("otRateWeekday" in outbound, false);
  assert.equal("otRateWeekend" in outbound, false);
  assert.equal("otRateHoliday" in outbound, false);
});

// =============================================================================
// PHASE 2: MATERIALS CATALOG / SUPPLIER / OVERPLAN / LANDED COST WIRE CONTRACTS
// =============================================================================

test("Phase 2: catalog & supplier normalizers/serializers use referencePrice & specs and omit blank code", () => {
  const backendCatalogFixture = {
    id: 18,
    code: "MAT-0018",
    name: "Thép vằn Hòa Phát D18",
    category: "Cốt thép & Kết cấu",
    unit: "Tấn",
    referencePrice: 15_800_000,
    defaultMinStock: 4,
    specs: "CB400-V, thanh 11.7m",
    isActive: true,
  };

  const item = normalizeMaterialCatalogItem(backendCatalogFixture);
  assert.equal(item.referencePrice, 15_800_000);
  assert.equal(item.specs, "CB400-V, thanh 11.7m");

  const outboundCatBlankCode = buildMaterialCatalogPayload({
    code: "   ",
    name: "Xi măng Hà Tiên PCB40",
    category: "Bê tông & Vữa",
    unit: "Bao",
    referencePrice: 92_000,
    defaultMinStock: 50,
    specs: "Bao 50kg TCVN 6260",
  });
  assert.equal("code" in outboundCatBlankCode, false);
  assert.equal(outboundCatBlankCode.referencePrice, 92_000);
  assert.equal(outboundCatBlankCode.specs, "Bao 50kg TCVN 6260");
  assert.equal("defaultUnitPrice" in outboundCatBlankCode, false);
  assert.equal("specification" in outboundCatBlankCode, false);

  const backendSupplierFixture = {
    id: 5,
    code: "SUP-0005",
    name: "VLXD Toàn Cầu",
    phone: "0908000111",
    contactName: "Chị Lan",
    isActive: true,
  };
  const sup = normalizeSupplierItem(backendSupplierFixture);
  assert.equal(sup.code, "SUP-0005");

  const outboundSupBlankCode = buildSupplierPayload({
    code: "",
    name: "Bê tông tươi Fico",
    phone: "0911222333",
  });
  assert.equal("code" in outboundSupBlankCode, false);
  assert.equal(outboundSupBlankCode.name, "Bê tông tươi Fico");
});

test("Phase 2: backend overPlanPct=120 displays as +20% excess (NOT +120%) and landed cost preview includes VAT + freight", () => {
  const backendRowFixture = {
    planId: 31,
    projectId: 7,
    materialId: 18,
    code: "MAT-0018",
    name: "Thép vằn Hòa Phát D18",
    category: "Cốt thép & Kết cấu",
    unit: "Tấn",
    plannedQty: 100,
    plannedUnitPrice: 15_500_000,
    plannedValue: 1_550_000_000,
    purchasedQty: 130,
    issuedQty: 125,
    returnedQty: 5,
    netConsumedQty: 120,
    qtyOnHand: 10,
    avgUnitCost: 16_000_000,
    stockValue: 160_000_000,
    consumedValue: 1_920_000_000,
    minStockThreshold: 15,
    isLowStock: true,
    isOverPlan: true,
    overPlanPct: 120,
  };

  const row = normalizeProjectMaterialRow(backendRowFixture);
  assert.equal(row.overPlanPct, 120);
  assert.equal(getOverPlanExcessPct(row), 20);

  const csv = buildProjectMaterialsCsv([row]);
  assert.ok(csv.includes("Vượt định mức +20%"));
  assert.equal(csv.includes("+120%"), false);

  // Landed cost preview includes BOTH VAT (10%) and freight (2,000,000)
  // Subtotal = 10 * 10,000,000 = 100,000,000; VAT = 10,000,000; Freight = 2,000,000
  // Total landed = 112,000,000 -> landedUnitCost = 11,200,000 / unit
  const preview = computeTransactionPreview({
    items: [{ quantity: 10, unitCost: 10_000_000 }],
    vatPct: 10,
    freightCost: 2_000_000,
  });
  assert.equal(preview.subtotalAmount, 100_000_000);
  assert.equal(preview.vatAmount, 10_000_000);
  assert.equal(preview.totalAmount, 112_000_000);
  assert.equal(preview.lines[0].allocatedVat, 10_000_000);
  assert.equal(preview.lines[0].allocatedFreight, 2_000_000);
  assert.equal(preview.lines[0].landedUnitCost, 11_200_000);
});

// =============================================================================
// PHASE 3: LABOR OT MULTIPLIERS / STATE MACHINE / SUBCONTRACT ACCEPTANCE
// =============================================================================

test("Phase 3: normalizeProjectLaborSummary normalizes BE OT multipliers and attendance preview uses them", () => {
  const backendLaborSummaryFixture = {
    projectId: 7,
    month: "2026-12",
    costConfig: {
      id: 9,
      projectId: 7,
      profileCode: "CIVIL_INDUSTRIAL",
      defaultPricingMode: "DETAILED_BREAKDOWN",
      materialCostPolicy: "ON_SITE_ISSUE",
      otNormalMultiplier: 1.75,
      otWeekendMultiplier: 2.5,
      otHolidayMultiplier: 4.0,
    },
    kpis: {
      activeWorkersCount: 5,
      internalStaffCount: 1,
      dailyWorkersCount: 4,
      subcontractorCount: 0,
    },
    assignments: [],
    settlements: [],
    subcontracts: [],
  };

  const summary = normalizeProjectLaborSummary(backendLaborSummaryFixture, 7, "2026-12");
  assert.equal(summary.costConfig?.otNormalMultiplier, 1.75);
  assert.equal(summary.costConfig?.otWeekendMultiplier, 2.5);
  assert.equal(summary.costConfig?.otHolidayMultiplier, 4.0);

  const weekendPreview = computeAttendanceCostPreview({
    workUnits: 1,
    dailyRate: 800_000, // 100,000 / hr
    otHours: 2,
    otType: "WEEKEND",
    allowanceAmount: 0,
    otRates: summary.costConfig,
  });
  assert.equal(weekendPreview.otMultiplier, 2.5);
  assert.equal(weekendPreview.otCost, 500_000);
  assert.equal(weekendPreview.computedCost, 1_300_000);
});

test("Phase 3: settlement & acceptance state machine transitions and UNIT_RATE/LUMP_SUM validation", () => {
  // Exact backend state machine: NO direct DRAFT -> PAID; PAID can CANCELLED (reverse)
  assert.deepEqual(getAllowedPaymentStatusTransitions("DRAFT"), [
    "APPROVED",
    "CANCELLED",
  ]);
  assert.deepEqual(getAllowedPaymentStatusTransitions("APPROVED"), [
    "PAID",
    "CANCELLED",
  ]);
  assert.deepEqual(getAllowedPaymentStatusTransitions("PAID"), ["CANCELLED"]);
  assert.deepEqual(getAllowedPaymentStatusTransitions("CANCELLED"), []);

  const unitRateSubcontract = {
    status: "ACTIVE",
    contractType: "UNIT_RATE",
    contractValue: 200_000_000,
    unitRate: 200_000,
    retentionPct: 5,
    completionPct: 25,
    remainingContractValue: 150_000_000,
    milestoneId: 3,
  };

  // UNIT_RATE must reject blank/zero acceptedQty (never send acceptedQty: null)
  const invalidUnitRate = validateAndBuildSubcontractAcceptancePayload({
    subcontract: unitRateSubcontract,
    acceptanceDate: "2026-12-27",
    completedQtyRaw: "",
    grossAmountRaw: "50000000",
  });
  assert.equal(invalidUnitRate.ok, false);

  const validUnitRate = validateAndBuildSubcontractAcceptancePayload({
    subcontract: unitRateSubcontract,
    acceptanceDate: "2026-12-27",
    completedQtyRaw: "125",
    milestoneId: 3,
    note: "[NT-02] Đợt 2",
  });
  assert.equal(validUnitRate.ok, true);
  if (validUnitRate.ok) {
    assert.equal(validUnitRate.payload.acceptedQty, 125);
    assert.equal(validUnitRate.payload.acceptedPct, null);
  }

  // LUMP_SUM clamps / rejects pct > remaining (100 - 70 = 30%)
  const lumpSumSubcontract = {
    status: "ACTIVE",
    contractType: "LUMP_SUM",
    contractValue: 500_000_000,
    unitRate: 0,
    retentionPct: 5,
    completionPct: 70,
    remainingContractValue: 150_000_000,
    milestoneId: null,
  };
  const overPct = validateAndBuildSubcontractAcceptancePayload({
    subcontract: lumpSumSubcontract,
    acceptanceDate: "2026-12-27",
    completionPctRaw: "40",
  });
  assert.equal(overPct.ok, false);

  const validPct = validateAndBuildSubcontractAcceptancePayload({
    subcontract: lumpSumSubcontract,
    acceptanceDate: "2026-12-27",
    completionPctRaw: "30",
  });
  assert.equal(validPct.ok, true);
  if (validPct.ok) {
    assert.equal(validPct.payload.acceptedPct, 30);
  }

  // Disabled when status !== ACTIVE or remainingContractValue <= 0
  assert.equal(
    canCreateSubcontractAcceptance({
      status: "COMPLETED",
      remainingContractValue: 10_000_000,
    }),
    false,
  );
  assert.equal(
    canCreateSubcontractAcceptance({
      status: "ACTIVE",
      remainingContractValue: 0,
    }),
    false,
  );
  assert.equal(
    canCreateSubcontractAcceptance({
      status: "ACTIVE",
      remainingContractValue: 10_000_000,
    }),
    true,
  );

  // Director approval preview uses Math.max(grossAmount, netPayableAmount) > threshold
  assert.equal(
    requiresDirectorApprovalForAmount({
      grossAmount: 52_000_000,
      netPayableAmount: 46_800_000,
      approvalRequiredAbove: 50_000_000,
    }),
    true,
  );
  assert.equal(
    requiresDirectorApprovalForAmount({
      grossAmount: 48_000_000,
      netPayableAmount: 45_600_000,
      approvalRequiredAbove: 50_000_000,
    }),
    false,
  );
  assert.equal(
    requiresDirectorApprovalForAmount({
      grossAmount: 100_000_000,
      netPayableAmount: 95_000_000,
      approvalRequiredAbove: null,
    }),
    false,
  );
});

// =============================================================================
// PHASE 4: DASHBOARD PORTFOLIO ALERTS SCOPING
// =============================================================================

test("Phase 4: normalizePortfolioSummary enriches alert projectCode and filterPortfolioAlerts scopes strictly by projectId or projectCode", () => {
  const backendPortfolioFixture = {
    kpis: {
      totalProjects: 2,
      activeProjects: 2,
      averageProgress: 55,
      totalContractValue: 15_000_000_000,
      totalBudgetBaseline: 12_000_000_000,
      totalActualCost: 7_000_000_000,
      totalCommittedCost: 500_000_000,
      totalProjectedMargin: 2_500_000_000,
      atRiskProjectsCount: 1,
      overBudgetProjectsCount: 1,
      totalActiveWorkers: 30,
      totalLowStockItems: 2,
      totalOverPlanMaterials: 1,
      pendingApprovalCount: 4,
    },
    costBySource: {
      material: 3_000_000_000,
      labor: 2_000_000_000,
      subcontractor: 1_500_000_000,
      manual: 500_000_000,
    },
    taskSummary: {
      total: 20,
      todo: 4,
      inProgress: 8,
      inReview: 2,
      done: 6,
      overdue: 3,
    },
    projects: [
      {
        id: 10,
        projectCode: "PRJ-A",
        name: "Dự án Alpha",
        status: "Đang thi công",
        progress: 60,
        budgetBaseline: 7_000_000_000,
        actualCost: 4_500_000_000,
        overdueTasksCount: 2,
      },
      {
        id: 20,
        projectCode: "PRJ-B",
        name: "Dự án Beta",
        status: "Đang thi công",
        progress: 50,
        budgetBaseline: 5_000_000_000,
        actualCost: 2_500_000_000,
        overdueTasksCount: 1,
      },
    ],
    alerts: [
      // Real BE alert with projectId ONLY (no projectCode)
      {
        severity: "CRITICAL",
        category: "BUDGET",
        code: "CPI_LOW",
        projectId: 10,
        projectName: "Dự án Alpha",
        message: "CPI dưới 0.90",
      },
      // Real BE alert with projectId + projectCode for Project B
      {
        severity: "WARNING",
        category: "MATERIAL",
        code: "LOW_STOCK",
        projectId: 20,
        projectCode: "PRJ-B",
        projectName: "Dự án Beta",
        message: "Thép D16 dưới ngưỡng tồn tối thiểu",
      },
      // Global alert without projectId/projectCode
      {
        severity: "INFO",
        category: "APPROVAL",
        code: "PENDING_APPROVAL",
        projectId: null,
        message: "4 chứng từ chờ duyệt toàn hệ thống",
      },
    ],
  };

  const summary = normalizePortfolioSummary(backendPortfolioFixture);

  // Enriched projectCode from projects map when BE omitted projectCode
  assert.equal(summary.alerts[0].projectCode, "PRJ-A");
  assert.equal(summary.alerts[1].projectCode, "PRJ-B");
  assert.equal(summary.alerts[2].projectCode, null);

  // Scoped to PRJ-A -> ONLY Project A alert (no PRJ-B or global alert leaks!)
  const alphaAlerts = filterPortfolioAlerts(
    summary.alerts,
    summary.projects,
    "PRJ-A",
  );
  assert.equal(alphaAlerts.length, 1);
  assert.equal(alphaAlerts[0].projectId, 10);

  // Scoped to PRJ-B -> ONLY Project B alert
  const betaAlerts = filterPortfolioAlerts(
    summary.alerts,
    summary.projects,
    "PRJ-B",
  );
  assert.equal(betaAlerts.length, 1);
  assert.equal(betaAlerts[0].projectId, 20);

  // Unfiltered ("all") -> all 3 alerts
  const allAlerts = filterPortfolioAlerts(
    summary.alerts,
    summary.projects,
    "all",
  );
  assert.equal(allAlerts.length, 3);
});
