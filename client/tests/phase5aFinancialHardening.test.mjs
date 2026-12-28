import assert from "node:assert/strict";
import test from "node:test";

import {
  normalizeFinancialPermissions,
  normalizeMemberRoles,
  resolveProjectFinancialPermissions,
} from "../src/features/Project/projectPermissionsHelpers.ts";
import {
  getExpenseStatusMeta,
  normalizeBudgetSummary,
  normalizeExpense,
  normalizePnlOverviewSnapshot,
} from "../src/features/Project/projectOverviewHelpers.ts";
import { normalizeProjectPnl } from "../src/features/Project/projectPnlHelpers.ts";
import { normalizePortfolioSummary } from "../src/features/dashboard/dashboardHelpers.ts";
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
