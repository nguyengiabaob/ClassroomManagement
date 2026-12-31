import assert from "node:assert/strict";
import test from "node:test";

import {
  normalizeFinancialPermissions,
  normalizeMemberRoles,
  resolveProjectFinancialPermissions,
} from "../src/features/Project/projectPermissionsHelpers.ts";
import {
  computeExpenseSummaryTotals,
  getExpenseRowActionState,
  getExpenseStatusMeta,
  isExpenseStatusBlockedByDirector,
  normalizeBudgetSummary,
  normalizeExpense,
  normalizePnlOverviewSnapshot,
} from "../src/features/Project/projectOverviewHelpers.ts";
import {
  canActOnPendingApproval,
  isMaterialPolicyLockedError,
  normalizePendingApprovalItem,
  parseFinancialApiError,
} from "../src/features/Project/financialApprovalsHelpers.ts";
import { normalizeProjectPnl } from "../src/features/Project/projectPnlHelpers.ts";
import {
  computeScopedPortfolioKpis,
  normalizePortfolioSummary,
} from "../src/features/dashboard/dashboardHelpers.ts";
import {
  getExpenseSourceMeta,
  normalizeMaterialTransaction,
} from "../src/features/Materials/materialsHelpers.ts";
import {
  normalizeLaborSettlement,
  normalizeSubcontractAcceptance,
} from "../src/features/Labor/laborHelpers.ts";
import {
  buildSampleBoqCsv,
  parseBoqRowsForImport,
  parseExcelNumber,
} from "../src/features/Project/quotationImportParser.ts";

test("P0.4 RBAC: resolveProjectFinancialPermissions prefers BE permissions and falls back safely", () => {
  const bePerms = normalizeFinancialPermissions({
    projectRole: "QS",
    canViewContractValue: true,
    canViewPnl: false,
    canViewQuotations: true,
    canEditQuotations: true,
    canEditCostConfig: false,
    canManageExpenses: false,
    canManageMaterialPlans: true,
    canPostMaterialTransactions: false,
    canManageLaborFinancials: false,
    canApproveBelowThreshold: false,
    canApproveAboveThreshold: false,
    canManageMemberRoles: false,
  });
  assert.ok(bePerms);
  const resolvedBe = resolveProjectFinancialPermissions(
    { id: 10, role: "USER" },
    { createdBy: 10, financialPermissions: bePerms },
  );
  assert.equal(resolvedBe.projectRole, "QS");
  assert.equal(resolvedBe.canEditQuotations, true);
  assert.equal(resolvedBe.canViewPnl, false);

  // Fallback for ADMIN vs PM vs SITE_ENGINEER when BE omits financialPermissions
  const adminPerms = resolveProjectFinancialPermissions(
    { id: 1, role: "ADMIN" },
    { createdBy: 2 },
  );
  assert.equal(adminPerms.canEditCostConfig, true);
  assert.equal(adminPerms.canApproveAboveThreshold, true);

  const pmPerms = resolveProjectFinancialPermissions(
    { id: 2, role: "USER" },
    { createdBy: 2, managerIds: [2] },
  );
  assert.equal(pmPerms.projectRole, "PM");
  assert.equal(pmPerms.canEditCostConfig, false);
  assert.equal(pmPerms.canApproveBelowThreshold, true);
  assert.equal(pmPerms.canApproveAboveThreshold, false);

  const siteEngPerms = resolveProjectFinancialPermissions(
    { id: 5, role: "USER" },
    { participantIds: [5] },
  );
  assert.equal(siteEngPerms.projectRole, "SITE_ENGINEER");
  assert.equal(siteEngPerms.canViewContractValue, false);
  assert.equal(siteEngPerms.canViewPnl, false);
  assert.equal(siteEngPerms.canViewQuotations, false);

  const roles = normalizeMemberRoles({ "2": "pm", "5": "SITE_ENGINEER", "9": "INVALID" });
  assert.deepEqual(roles, { "2": "PM", "5": "SITE_ENGINEER" });
});

test("P0.1 & P0.2 Expense Void Ledger, VAT fields, and MATERIAL_ADJUSTMENT source", () => {
  const voided = normalizeExpense({
    id: 101,
    projectId: 7,
    allocationId: 12,
    amount: 50_000_000,
    subtotalNet: 50_000_000,
    vatAmount: 4_000_000,
    status: "VOIDED",
    entryType: "NORMAL",
    voidReason: "Nhập trùng hóa đơn",
    sourceType: "MATERIAL_ADJUSTMENT",
    needsDirectorApproval: true,
    spentDate: "2026-12-10",
  });
  assert.equal(voided.status, "VOIDED");
  assert.equal(voided.subtotalNet, 50_000_000);
  assert.equal(voided.vatAmount, 4_000_000);
  assert.equal(voided.sourceType, "MATERIAL_ADJUSTMENT");
  assert.equal(voided.voidReason, "Nhập trùng hóa đơn");
  assert.equal(voided.needsDirectorApproval, true);
  assert.equal(getExpenseStatusMeta("VOIDED", false).tone, "voided");

  const sourceMeta = getExpenseSourceMeta("MATERIAL_ADJUSTMENT", true, 1000, false);
  assert.equal(sourceMeta.tone, "material");
  assert.match(sourceMeta.label, /Kiểm kê/);

  const summary = normalizeBudgetSummary(
    {
      totalBudget: 1_000_000_000,
      disbursedTotal: 200_000_000,
      disbursedVatTotal: 16_000_000,
      approvedTotal: 50_000_000,
      approvedVatTotal: 4_000_000,
      allocations: [],
    },
    1_000_000_000,
  );
  assert.equal(summary.disbursedVatTotal, 16_000_000);
  assert.equal(summary.approvedVatTotal, 4_000_000);
});

test("P0.2 & P0.4 P&L and Portfolio Summary handle VAT fields and SITE_ENGINEER omissions", () => {
  const pnl = normalizeProjectPnl({
    projectId: 7,
    projectName: "Dự án A",
    projectCode: "DA-01",
    progress: 40,
    contractValue: 1_000_000_000,
    contractValueVat: 80_000_000,
    contractValueGross: 1_080_000_000,
    budgetBaseline: 800_000_000,
    actualCost: 300_000_000,
    actualVatTotal: 24_000_000,
    committedCost: 50_000_000,
    committedVatTotal: 4_000_000,
  });
  assert.equal(pnl.contractValue, 1_000_000_000);
  assert.equal(pnl.contractValueVat, 80_000_000);
  assert.equal(pnl.contractValueGross, 1_080_000_000);
  assert.equal(pnl.actualVatTotal, 24_000_000);
  assert.equal(pnl.committedVatTotal, 4_000_000);

  // SITE_ENGINEER portfolio omits contractValue & margin fields -> must stay null, never 0
  const sitePortfolio = normalizePortfolioSummary({
    kpis: {
      totalProjects: 2,
      activeProjects: 2,
      averageProgress: 35,
      totalBudgetBaseline: 500_000_000,
      totalActualCost: 150_000_000,
      totalCommittedCost: 20_000_000,
    },
    projects: [
      {
        id: 1,
        projectCode: "PRJ-1",
        name: "Site A",
        budgetBaseline: 500_000_000,
        actualCost: 150_000_000,
      },
    ],
  });
  assert.equal(sitePortfolio.kpis.totalContractValue, null);
  assert.equal(sitePortfolio.kpis.totalProjectedMargin, null);
  assert.equal(sitePortfolio.projects[0].contractValue, null);
  assert.equal(sitePortfolio.projects[0].projectedMargin, null);

  const omittedEvSnapshot = normalizePnlOverviewSnapshot({
    actualCost: 100,
    committedCost: 20,
    healthStatus: "HEALTHY",
  });
  assert.equal(omittedEvSnapshot?.earnedValue, null);
});

test("P0.3 Materials & Labor normalize needsDirectorApproval and netAmount", () => {
  const tx = normalizeMaterialTransaction({
    id: 55,
    projectId: 7,
    code: "NK-055",
    type: "PURCHASE_IMPORT",
    status: "DRAFT",
    transactionDate: "2026-12-15",
    subtotalAmount: 100_000_000,
    vatPct: 8,
    vatAmount: 8_000_000,
    freightCost: 2_000_000,
    netAmount: 102_000_000,
    totalAmount: 110_000_000,
    needsDirectorApproval: true,
    items: [],
  });
  assert.equal(tx.netAmount, 102_000_000);
  assert.equal(tx.vatAmount, 8_000_000);
  assert.equal(tx.needsDirectorApproval, true);

  const settlement = normalizeLaborSettlement({
    id: 8,
    projectId: 7,
    code: "CL-008",
    totalAmount: 120_000_000,
    needsDirectorApproval: true,
  });
  assert.equal(settlement.needsDirectorApproval, true);
  assert.equal(settlement.requiresDirectorApproval, true);

  const acc = normalizeSubcontractAcceptance({
    id: 9,
    subcontractId: 3,
    projectId: 7,
    grossAmount: 150_000_000,
    needsDirectorApproval: true,
  });
  assert.equal(acc.needsDirectorApproval, true);
  assert.equal(acc.requiresDirectorApproval, true);
});

test("ONLYOFFICE Mode A BOQ Excel Parser handles all 3 modes and validation errors", () => {
  assert.equal(parseExcelNumber("1.250.000 đ"), 1250000);
  assert.equal(parseExcelNumber("1,500,000"), 1500000);
  assert.equal(parseExcelNumber("0,5"), 0.5);

  // DETAILED_BREAKDOWN with section column
  const detailed = parseBoqRowsForImport(
    [
      [
        "Chương",
        "Mã hiệu",
        "Tên công tác",
        "ĐVT",
        "Khối lượng",
        "ĐG Vật tư",
        "ĐG Nhân công",
        "ĐG Máy",
        "Nhóm ngân sách",
      ],
      [
        "I. Kết cấu",
        "KC.01",
        "Bê tông móng M300",
        "m³",
        10,
        1_000_000,
        300_000,
        200_000,
        "STRUCTURE",
      ],
    ],
    "DETAILED_BREAKDOWN",
  );
  assert.equal(detailed.errors.length, 0);
  assert.equal(detailed.sections.length, 1);
  assert.equal(detailed.sections[0].items[0].unitPrice, 1_500_000);
  assert.equal(detailed.sections[0].items[0].lineTotal, 15_000_000);

  // AREA_PACKAGE with standalone Roman numeral section row
  const area = parseBoqRowsForImport(
    [
      ["Mã", "Tên công tác", "ĐVT", "Khối lượng", "Hệ số", "Đơn giá"],
      ["I", "Phần móng", "", "", "", ""],
      ["M.01", "Móng băng BTCT", "m²", 80, 0.5, 5_000_000],
      ["", "Tổng cộng", "", "", "", 200_000_000],
    ],
    "AREA_PACKAGE",
  );
  assert.equal(area.errors.length, 0);
  assert.equal(area.sections.length, 1);
  assert.equal(area.sections[0].title, "Phần móng");
  assert.equal(area.sections[0].items.length, 1);
  assert.equal(area.sections[0].items[0].lineTotal, 200_000_000);

  // UNIT_RATE with negative quantity validation error
  const invalid = parseBoqRowsForImport(
    [
      ["Tên công tác", "ĐVT", "Khối lượng", "Đơn giá"],
      ["Tủ điện MSB", "tủ", -2, 20_000_000],
    ],
    "UNIT_RATE",
  );
  assert.equal(invalid.errors.length, 1);
  assert.equal(invalid.totalItems, 0);

  assert.ok(buildSampleBoqCsv("DETAILED_BREAKDOWN").includes("ĐG Vật tư"));
  assert.ok(buildSampleBoqCsv("AREA_PACKAGE").includes("Hệ số diện tích"));
  assert.ok(buildSampleBoqCsv("UNIT_RATE").includes("Đơn giá"));
});

test("QC Fix #5: parseExcelNumber preserves 0.xxx / 0,xxx decimals and valid thousands formats", () => {
  // Leading 0 with 3 decimal places MUST parse as decimal, never thousands
  assert.equal(parseExcelNumber("0.125"), 0.125);
  assert.equal(parseExcelNumber("0,125"), 0.125);
  assert.equal(parseExcelNumber("0.005"), 0.005);
  assert.equal(parseExcelNumber("0,005"), 0.005);
  assert.equal(parseExcelNumber("-0.125"), -0.125);
  assert.equal(parseExcelNumber("-0,125"), -0.125);
  assert.equal(parseExcelNumber("0.5"), 0.5);
  assert.equal(parseExcelNumber("0,5"), 0.5);

  // Valid thousands formats with non-zero leading digit
  assert.equal(parseExcelNumber("1,250.50"), 1250.5);
  assert.equal(parseExcelNumber("1.250,50"), 1250.5);
  assert.equal(parseExcelNumber("1,000"), 1000);
  assert.equal(parseExcelNumber("1.000"), 1000);
  assert.equal(parseExcelNumber("1.250.000 đ"), 1250000);
  assert.equal(parseExcelNumber("1,500,000 VND"), 1500000);

  // Invalid numeric strings return null
  assert.equal(parseExcelNumber("abc"), null);
  assert.equal(parseExcelNumber("=SUM(A1)"), null);
  assert.equal(parseExcelNumber("12d34"), null);
  assert.equal(parseExcelNumber("1,2,3"), null);
  assert.equal(parseExcelNumber("1.2.3"), null);
});

test("QC Fix #5: parseBoqRowsForImport rejects invalid numeric cells and negative areaFactor", () => {
  // Decimal areaFactor "0.125" and "0,125" calculate accurately
  const validDecimals = parseBoqRowsForImport(
    [
      ["Tên công tác", "ĐVT", "Khối lượng", "Hệ số diện tích", "Đơn giá"],
      ["Mái phụ A", "m²", "100", "0.125", "4.000.000"],
      ["Mái phụ B", "m²", "100", "0,125", "4,000,000"],
    ],
    "AREA_PACKAGE",
  );
  assert.equal(validDecimals.errors.length, 0);
  assert.equal(validDecimals.totalItems, 2);
  assert.equal(validDecimals.sections[0].items[0].areaFactor, 0.125);
  assert.equal(validDecimals.sections[0].items[0].lineTotal, 50_000_000);
  assert.equal(validDecimals.sections[0].items[1].areaFactor, 0.125);
  assert.equal(validDecimals.sections[0].items[1].lineTotal, 50_000_000);

  // Invalid strings ("abc", "=SUM(A1)") and negative areaFactor ("-0.5") emit explicit errors
  const badRows = parseBoqRowsForImport(
    [
      ["Tên công tác", "ĐVT", "Khối lượng", "Hệ số diện tích", "Đơn giá"],
      ["Công tác lỗi KL", "m²", "abc", "1", "1000000"],
      ["Công tác công thức", "m²", "10", "1", "=SUM(A1)"],
      ["Công tác hệ số âm", "m²", "10", "-0.5", "1000000"],
      ["CÔNG TÁC CHỮ HOA LỖI", "", "abc", "", ""],
    ],
    "AREA_PACKAGE",
  );
  assert.equal(badRows.totalItems, 0);
  assert.equal(badRows.errors.length, 4);
  assert.match(badRows.errors[0].messageEn, /Invalid Quantity/i);
  assert.match(badRows.errors[1].messageEn, /Invalid Unit price/i);
  assert.match(badRows.errors[2].messageEn, /Area factor cannot be negative/i);
  assert.match(badRows.errors[3].messageEn, /Invalid Quantity/i);
});

test("QC Fix #6: parseFinancialApiError and isMaterialPolicyLockedError support top-level and nested error payloads", () => {
  const makeAxiosErr = (status, data) => ({
    isAxiosError: true,
    response: { status, data },
  });

  // Top-level 403 DIRECTOR_APPROVAL_REQUIRED
  const topDir = parseFinancialApiError(
    makeAxiosErr(403, {
      code: "DIRECTOR_APPROVAL_REQUIRED",
      threshold: 50_000_000,
      amountNet: 75_000_000,
    }),
    true,
  );
  assert.ok(topDir);
  assert.match(topDir, /Director \(ADMIN\) approval required/);
  assert.match(topDir, /75/);
  assert.match(topDir, /50/);

  // Nested error.response.data.error 403 DIRECTOR_APPROVAL_REQUIRED
  const nestedDir = parseFinancialApiError(
    makeAxiosErr(403, {
      success: false,
      error: {
        code: "DIRECTOR_APPROVAL_REQUIRED",
        threshold: 50_000_000,
        amountNet: 75_000_000,
      },
    }),
    false,
  );
  assert.ok(nestedDir);
  assert.match(nestedDir, /Giám đốc \(ADMIN\)/);
  assert.match(nestedDir, /75/);
  assert.match(nestedDir, /50/);

  // Top-level and nested 409 MATERIAL_POLICY_LOCKED
  const topLockedErr = makeAxiosErr(409, { code: "MATERIAL_POLICY_LOCKED" });
  const nestedLockedErr = makeAxiosErr(409, {
    success: false,
    error: { code: "MATERIAL_POLICY_LOCKED" },
  });
  assert.equal(isMaterialPolicyLockedError(topLockedErr), true);
  assert.equal(isMaterialPolicyLockedError(nestedLockedErr), true);
  assert.match(parseFinancialApiError(topLockedErr, true) ?? "", /locked/i);
  assert.match(parseFinancialApiError(nestedLockedErr, false) ?? "", /bị khóa/i);

  // Unrelated / non-Axios errors
  assert.equal(isMaterialPolicyLockedError(makeAxiosErr(409, { code: "OTHER" })), false);
  assert.equal(parseFinancialApiError(new Error("boom"), true), null);
});

test("QC Fix #2: computeExpenseSummaryTotals excludes both VOIDED and REVERSAL entries", () => {
  const totals = computeExpenseSummaryTotals([
    { status: "PAID", entryType: "NORMAL", subtotalNet: 100_000_000, amount: 100_000_000, vatAmount: 8_000_000 },
    // Voided original PAID entry + its negative PAID REVERSAL pair:
    { status: "VOIDED", entryType: "NORMAL", subtotalNet: 50_000_000, amount: 50_000_000, vatAmount: 4_000_000 },
    { status: "PAID", entryType: "REVERSAL", subtotalNet: -50_000_000, amount: -50_000_000, vatAmount: -4_000_000 },
    { status: "APPROVED", entryType: "NORMAL", subtotalNet: 30_000_000, amount: 30_000_000, vatAmount: 2_400_000 },
    { status: "DRAFT", entryType: "NORMAL", subtotalNet: 10_000_000, amount: 10_000_000, vatAmount: 0 },
  ]);

  assert.equal(totals.paid, 100_000_000);
  assert.equal(totals.paidVat, 8_000_000);
  assert.equal(totals.approved, 30_000_000);
  assert.equal(totals.approvedVat, 2_400_000);
  assert.equal(totals.draft, 10_000_000);
  assert.equal(totals.sum, 140_000_000);

  // Single voided paid expense with reversal produces 0 (never negative)
  const onlyVoidedPair = computeExpenseSummaryTotals([
    { status: "VOIDED", entryType: "NORMAL", subtotalNet: 50_000_000, amount: 50_000_000, vatAmount: 4_000_000 },
    { status: "PAID", entryType: "REVERSAL", subtotalNet: -50_000_000, amount: -50_000_000, vatAmount: -4_000_000 },
  ]);
  assert.equal(onlyVoidedPair.paid, 0);
  assert.equal(onlyVoidedPair.paidVat, 0);
});

test("QC Fix #1: expense row action gating (Delete DRAFT-only, Void APPROVED+PAID, Director Edit/Modal gating)", () => {
  const pmOpts = {
    canManageExpenses: true,
    canApproveAboveThreshold: false,
    canApproveBelowThreshold: true,
    approvalRequiredAbove: 50_000_000,
  };
  const adminOpts = { ...pmOpts, canApproveAboveThreshold: true };

  // Manual DRAFT -> deletable & editable, not voidable
  const draftState = getExpenseRowActionState(
    { status: "DRAFT", entryType: "NORMAL", isAutoGenerated: false, amount: 10_000_000, subtotalNet: 10_000_000 },
    pmOpts,
  );
  assert.equal(draftState.canDeleteRow, true);
  assert.equal(draftState.canEditRow, true);
  assert.equal(draftState.canShowVoid, false);

  // Manual APPROVED below threshold -> NOT deletable, voidable by PM, editable by PM
  const approvedBelow = getExpenseRowActionState(
    { status: "APPROVED", entryType: "NORMAL", isAutoGenerated: false, amount: 20_000_000, subtotalNet: 20_000_000 },
    pmOpts,
  );
  assert.equal(approvedBelow.canDeleteRow, false);
  assert.equal(approvedBelow.canShowVoid, true);
  assert.equal(approvedBelow.voidBlockedByDirector, false);
  assert.equal(approvedBelow.canEditRow, true);

  // Manual APPROVED above threshold -> NOT deletable, Edit & Void blocked for PM, allowed for ADMIN
  const approvedAbovePm = getExpenseRowActionState(
    { status: "APPROVED", entryType: "NORMAL", isAutoGenerated: false, amount: 80_000_000, subtotalNet: 80_000_000, needsDirectorApproval: true },
    pmOpts,
  );
  assert.equal(approvedAbovePm.canDeleteRow, false);
  assert.equal(approvedAbovePm.canShowVoid, true);
  assert.equal(approvedAbovePm.voidBlockedByDirector, true);
  assert.equal(approvedAbovePm.canEditRow, false);
  assert.equal(approvedAbovePm.editBlockedByDirector, true);

  const approvedAboveAdmin = getExpenseRowActionState(
    { status: "APPROVED", entryType: "NORMAL", isAutoGenerated: false, amount: 80_000_000, subtotalNet: 80_000_000, needsDirectorApproval: true },
    adminOpts,
  );
  assert.equal(approvedAboveAdmin.canDeleteRow, false);
  assert.equal(approvedAboveAdmin.canShowVoid, true);
  assert.equal(approvedAboveAdmin.voidBlockedByDirector, false);
  assert.equal(approvedAboveAdmin.canEditRow, true);

  // Manual PAID above threshold -> Void shown, blocked for PM, allowed for ADMIN
  const paidAbovePm = getExpenseRowActionState(
    { status: "PAID", entryType: "NORMAL", isAutoGenerated: false, amount: 60_000_000, subtotalNet: 60_000_000, needsDirectorApproval: true },
    pmOpts,
  );
  assert.equal(paidAbovePm.canDeleteRow, false);
  assert.equal(paidAbovePm.canEditRow, false);
  assert.equal(paidAbovePm.canShowVoid, true);
  assert.equal(paidAbovePm.voidBlockedByDirector, true);

  // Modal status gating at >= threshold
  assert.equal(
    isExpenseStatusBlockedByDirector("DRAFT", 50_000_000, pmOpts),
    false,
  );
  assert.equal(
    isExpenseStatusBlockedByDirector("APPROVED", 50_000_000, pmOpts),
    true,
  );
  assert.equal(
    isExpenseStatusBlockedByDirector("PAID", 50_000_000, pmOpts),
    true,
  );
  assert.equal(
    isExpenseStatusBlockedByDirector("APPROVED", 49_999_999, pmOpts),
    false,
  );
  assert.equal(
    isExpenseStatusBlockedByDirector("PAID", 80_000_000, adminOpts),
    false,
  );
});

test("QC Fix #4: canActOnPendingApproval fails closed when needsDirectorApproval is true/null/undefined", () => {
  const admin = { canApproveBelowThreshold: true, canApproveAboveThreshold: true };
  const pm = { canApproveBelowThreshold: true, canApproveAboveThreshold: false };
  const qs = { canApproveBelowThreshold: false, canApproveAboveThreshold: false };
  const siteEng = { canApproveBelowThreshold: false, canApproveAboveThreshold: false };

  // Omitted needsDirectorApproval normalizes to null (fail-closed)
  const omitted = normalizePendingApprovalItem({ entityId: 1, projectId: 2, title: "Test" });
  assert.equal(omitted.needsDirectorApproval, null);

  // Fail-closed for true / null / undefined -> ONLY ADMIN
  for (const flag of [true, null, undefined]) {
    assert.equal(canActOnPendingApproval({ needsDirectorApproval: flag }, admin), true);
    assert.equal(canActOnPendingApproval({ needsDirectorApproval: flag }, pm), false);
    assert.equal(canActOnPendingApproval({ needsDirectorApproval: flag }, qs), false);
    assert.equal(canActOnPendingApproval({ needsDirectorApproval: flag }, siteEng), false);
  }

  // Explicitly false -> PM and ADMIN allowed, QS and SITE_ENGINEER denied
  assert.equal(canActOnPendingApproval({ needsDirectorApproval: false }, admin), true);
  assert.equal(canActOnPendingApproval({ needsDirectorApproval: false }, pm), true);
  assert.equal(canActOnPendingApproval({ needsDirectorApproval: false }, qs), false);
  assert.equal(canActOnPendingApproval({ needsDirectorApproval: false }, siteEng), false);
});

test("QC Fix #7: computeScopedPortfolioKpis keeps contractValue & margin null for SITE_ENGINEER-redacted projects", () => {
  const portfolio = normalizePortfolioSummary({
    kpis: {
      totalProjects: 2,
      activeProjects: 2,
      averageProgress: 50,
      totalContractValue: 1_000_000_000,
      totalBudgetBaseline: 1_200_000_000,
      totalActualCost: 400_000_000,
      totalCommittedCost: 50_000_000,
      totalProjectedMargin: 200_000_000,
    },
    projects: [
      {
        id: 1,
        projectCode: "PRJ-PM",
        name: "PM Project",
        contractValue: 1_000_000_000,
        projectedMargin: 200_000_000,
        budgetBaseline: 700_000_000,
        actualCost: 250_000_000,
      },
      {
        id: 2,
        projectCode: "PRJ-SITE",
        name: "Site Engineer Redacted Project",
        budgetBaseline: 500_000_000,
        actualCost: 150_000_000,
      },
    ],
  });

  // Filtering strictly to the SITE_ENGINEER-redacted project must keep contract & margin null (not 0)
  const redactedScoped = computeScopedPortfolioKpis(portfolio.kpis, [portfolio.projects[1]]);
  assert.equal(redactedScoped.totalContractValue, null);
  assert.equal(redactedScoped.totalProjectedMargin, null);
  assert.equal(redactedScoped.totalBudgetBaseline, 500_000_000);

  // Filtering to the PM project shows its contract & margin
  const pmScoped = computeScopedPortfolioKpis(portfolio.kpis, [portfolio.projects[0]]);
  assert.equal(pmScoped.totalContractValue, 1_000_000_000);
  assert.equal(pmScoped.totalProjectedMargin, 200_000_000);
});
