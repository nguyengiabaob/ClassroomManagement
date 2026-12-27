import assert from "node:assert/strict";
import test from "node:test";

import {
  buildDefaultCostConfig,
  buildQuotationUpdatePayload,
  computeCategoryBreakdown,
  computeQuotationItem,
  computeQuotationTotals,
  computeTargetMargin,
  getMaterialPolicyLabel,
  getPricingModeLabel,
  getQuotationStatusMeta,
  normalizeMaterialCostPolicy,
  normalizeProjectCostConfig,
  normalizeProjectProfileCode,
  normalizeQuotationDetail,
  normalizeQuotationOverviewSummary,
  normalizeQuotationPricingMode,
  normalizeQuotationStatus,
  normalizeQuotationTemplate,
  resolveSectionPricingMode,
  SYSTEM_FALLBACK_TEMPLATES,
} from "../src/features/Project/projectQuotationHelpers.ts";

test("computeQuotationItem calculates DETAILED_BREAKDOWN, UNIT_RATE, and AREA_PACKAGE accurately", () => {
  const detailed = computeQuotationItem(
    {
      sortOrder: 1,
      name: "Bê tông móng M300",
      unit: "m³",
      quantity: 100,
      areaFactor: 1,
      materialUnitPrice: 1_350_000,
      laborUnitPrice: 320_000,
      machineUnitPrice: 180_000,
      unitPrice: 0,
      lineTotal: 0,
    },
    "DETAILED_BREAKDOWN",
  );
  assert.equal(detailed.unitPrice, 1_850_000);
  assert.equal(detailed.lineTotal, 185_000_000);

  const unitRate = computeQuotationItem(
    {
      sortOrder: 2,
      name: "Tủ điện tổng MSB",
      unit: "tủ",
      quantity: 3,
      areaFactor: 1,
      materialUnitPrice: 0,
      laborUnitPrice: 0,
      machineUnitPrice: 0,
      unitPrice: 25_000_000,
      lineTotal: 0,
    },
    "UNIT_RATE",
  );
  assert.equal(unitRate.unitPrice, 25_000_000);
  assert.equal(unitRate.lineTotal, 75_000_000);

  const areaPackage = computeQuotationItem(
    {
      sortOrder: 3,
      name: "Móng băng (hệ số 50%)",
      unit: "m²",
      quantity: 80,
      areaFactor: 0.5,
      materialUnitPrice: 0,
      laborUnitPrice: 0,
      machineUnitPrice: 0,
      unitPrice: 6_000_000,
      lineTotal: 0,
    },
    "AREA_PACKAGE",
  );
  assert.equal(areaPackage.lineTotal, 240_000_000);
});

test("computeQuotationTotals handles mixed-mode sections and overhead/contingency/profit/VAT waterfall math", () => {
  assert.equal(
    resolveSectionPricingMode(null, "UNIT_RATE"),
    "UNIT_RATE",
  );
  assert.equal(
    resolveSectionPricingMode("AREA_PACKAGE", "UNIT_RATE"),
    "AREA_PACKAGE",
  );

  const result = computeQuotationTotals({
    pricingMode: "UNIT_RATE",
    overheadPct: 6,
    contingencyPct: 4,
    profitPct: 10,
    vatPct: 8,
    sections: [
      {
        sortOrder: 1,
        code: "I",
        name: "Phần diện tích (Trọn gói m²)",
        pricingMode: "AREA_PACKAGE",
        budgetCategoryCode: "STRUCTURE",
        subtotal: 0,
        items: [
          {
            sortOrder: 1,
            name: "Móng băng 50%",
            unit: "m²",
            quantity: 100,
            areaFactor: 0.5,
            materialUnitPrice: 0,
            laborUnitPrice: 0,
            machineUnitPrice: 0,
            unitPrice: 5_000_000,
            lineTotal: 0,
          },
          {
            sortOrder: 2,
            name: "Sàn tầng 1",
            unit: "m²",
            quantity: 100,
            areaFactor: 1,
            materialUnitPrice: 0,
            laborUnitPrice: 0,
            machineUnitPrice: 0,
            unitPrice: 6_000_000,
            lineTotal: 0,
            budgetCategoryCode: "GENERAL",
          },
        ],
      },
      {
        sortOrder: 2,
        code: "II",
        name: "Bóc tách kết cấu phụ",
        pricingMode: "DETAILED_BREAKDOWN",
        budgetCategoryCode: "STRUCTURE",
        subtotal: 0,
        items: [
          {
            sortOrder: 1,
            name: "Cốt thép dầm",
            unit: "tấn",
            quantity: 5,
            areaFactor: 1,
            materialUnitPrice: 15_000_000,
            laborUnitPrice: 4_000_000,
            machineUnitPrice: 1_000_000,
            unitPrice: 0,
            lineTotal: 0,
          },
        ],
      },
      {
        sortOrder: 3,
        code: "III",
        name: "Hệ thống M&E (kế thừa UNIT_RATE)",
        pricingMode: null,
        budgetCategoryCode: "ME_FIRE",
        subtotal: 0,
        items: [
          {
            sortOrder: 1,
            name: "Lắp đặt điện nhẹ",
            unit: "gói",
            quantity: 1,
            areaFactor: 1,
            materialUnitPrice: 0,
            laborUnitPrice: 0,
            machineUnitPrice: 0,
            unitPrice: 50_000_000,
            lineTotal: 0,
          },
        ],
      },
    ],
  });

  // Section I: 250M + 600M = 850M
  assert.equal(result.sections[0].subtotal, 850_000_000);
  // Section II: 5 * 20M = 100M
  assert.equal(result.sections[1].subtotal, 100_000_000);
  // Section III: 50M
  assert.equal(result.sections[2].subtotal, 50_000_000);

  // Direct total: 1,000,000,000
  assert.equal(result.directCostTotal, 1_000_000_000);
  // Overhead 6%: 60,000,000
  assert.equal(result.overheadAmount, 60_000_000);
  // Contingency 4%: 40,000,000
  assert.equal(result.contingencyAmount, 40_000_000);
  // Profit 10% on (1,000M + 60M + 40M = 1,100M): 110,000,000
  assert.equal(result.profitAmount, 110_000_000);
  // Subtotal before VAT: 1,210,000,000
  assert.equal(result.subtotalBeforeVat, 1_210_000_000);
  // VAT 8% on 1,210M: 96,800,000
  assert.equal(result.vatAmount, 96_800_000);
  // Grand total: 1,306,800,000
  assert.equal(result.grandTotal, 1_306_800_000);

  // Category breakdown: GENERAL = 600M (60%), STRUCTURE = 350M (35%), ME_FIRE = 50M (5%)
  assert.equal(result.categoryBreakdown.length, 3);
  assert.deepEqual(
    result.categoryBreakdown.map((c) => ({
      code: c.categoryCode,
      amount: c.amount,
      pct: c.pct,
    })),
    [
      { code: "GENERAL", amount: 600_000_000, pct: 60 },
      { code: "STRUCTURE", amount: 350_000_000, pct: 35 },
      { code: "ME_FIRE", amount: 50_000_000, pct: 5 },
    ],
  );
});

test("computeCategoryBreakdown falls back to GENERAL when neither item nor section specifies a category", () => {
  const breakdown = computeCategoryBreakdown(
    [
      {
        sortOrder: 1,
        name: "Phát sinh chung",
        subtotal: 20_000_000,
        items: [
          {
            sortOrder: 1,
            name: "Vận chuyển xà bần",
            unit: "chuyến",
            quantity: 10,
            areaFactor: 1,
            materialUnitPrice: 0,
            laborUnitPrice: 0,
            machineUnitPrice: 0,
            unitPrice: 2_000_000,
            lineTotal: 20_000_000,
          },
        ],
      },
    ],
    { GENERAL: "Chi phí chung" },
  );

  assert.equal(breakdown.length, 1);
  assert.equal(breakdown[0].categoryCode, "GENERAL");
  assert.equal(breakdown[0].name, "Chi phí chung");
  assert.equal(breakdown[0].amount, 20_000_000);
  assert.equal(breakdown[0].pct, 100);
});

test("computeTargetMargin computes positive, negative, and null contract values cleanly", () => {
  assert.deepEqual(computeTargetMargin(2_000_000_000, 1_600_000_000), {
    targetMargin: 400_000_000,
    targetMarginPct: 20,
  });
  assert.deepEqual(computeTargetMargin(1_000_000_000, 1_150_000_000), {
    targetMargin: -150_000_000,
    targetMarginPct: -15,
  });
  assert.deepEqual(computeTargetMargin(null, 500_000_000), {
    targetMargin: null,
    targetMarginPct: null,
  });
  assert.deepEqual(computeTargetMargin(0, 500_000_000), {
    targetMargin: null,
    targetMarginPct: null,
  });
});

test("response normalizers handle camelCase and snake_case payloads for costConfig, overview summary, templates, and quotation detail", () => {
  assert.equal(normalizeProjectProfileCode("civil_industrial"), "CIVIL_INDUSTRIAL");
  assert.equal(normalizeProjectProfileCode("UNKNOWN"), "CUSTOM");
  assert.equal(normalizeQuotationPricingMode("area_package"), "AREA_PACKAGE");
  assert.equal(normalizeMaterialCostPolicy("on_site_issue"), "ON_SITE_ISSUE");
  assert.equal(normalizeQuotationStatus("approved"), "APPROVED");

  const defaultCfg = buildDefaultCostConfig(12, "TOWNHOUSE_TURNKEY");
  assert.equal(defaultCfg.projectId, 12);
  assert.equal(defaultCfg.defaultPricingMode, "AREA_PACKAGE");
  assert.equal(defaultCfg.materialCostPolicy, "ON_PURCHASE_DIRECT");

  const cfg = normalizeProjectCostConfig({
    id: null,
    project_id: 12,
    profile_code: "CIVIL_INDUSTRIAL",
    default_pricing_mode: "DETAILED_BREAKDOWN",
    material_cost_policy: "ON_SITE_ISSUE",
    enable_central_warehouse: true,
    enable_daily_attendance: true,
    enable_subcontract: false,
    enable_salary_allocation: true,
    default_overhead_pct: 7,
    default_contingency_pct: 4.5,
    default_profit_pct: 11,
    default_vat_pct: 10,
    ot_normal_multiplier: 1.5,
    ot_weekend_multiplier: 2.0,
    ot_holiday_multiplier: 3.0,
    approval_required_above: 120_000_000,
  });
  assert.equal(cfg.id, null);
  assert.equal(cfg.profileCode, "CIVIL_INDUSTRIAL");
  assert.equal(cfg.enableCentralWarehouse, true);
  assert.equal(cfg.enableSubcontract, false);
  assert.equal(cfg.defaultOverheadPct, 7);
  assert.equal(cfg.otNormalMultiplier, 1.5);
  assert.equal(cfg.otWeekendMultiplier, 2.0);
  assert.equal(cfg.otHolidayMultiplier, 3.0);
  assert.equal(cfg.approvalRequiredAbove, 120_000_000);

  assert.deepEqual(
    SYSTEM_FALLBACK_TEMPLATES.map((t) => t.code),
    ["SYS_TOWNHOUSE", "SYS_CIVIL", "SYS_ME_INTERIOR", "SYS_BLANK"],
  );

  const overviewSummary = normalizeQuotationOverviewSummary({
    total_count: 3,
    approved_count: 1,
    latest_approved_id: 9,
    latest_approved_code: "BG-2026-001",
    latest_approved_grand_total: 2_500_000_000,
    target_margin: 450_000_000,
    target_margin_pct: 18,
  });
  assert.equal(overviewSummary?.totalCount, 3);
  assert.equal(overviewSummary?.latestApprovedCode, "BG-2026-001");
  assert.equal(overviewSummary?.targetMarginPct, 18);

  const template = normalizeQuotationTemplate({
    id: null,
    code: "SYS_ME_INTERIOR",
    name: "Mẫu M&E Chuẩn",
    profileCode: "ME_INTERIOR",
    pricingMode: "UNIT_RATE",
    templateData: {
      overheadPct: 6,
      contingencyPct: 3,
      profitPct: 12,
      vatPct: 8,
      sections: [
        {
          sortOrder: 1,
          code: "I",
          name: "Hệ thống điện",
          budgetCategoryCode: "MEP",
          items: [
            {
              sortOrder: 1,
              name: "Tủ điện",
              unit: "tủ",
              quantity: 2,
              unitPrice: 15_000_000,
            },
          ],
        },
      ],
    },
  });
  assert.equal(template.id, null);
  assert.equal(template.code, "SYS_ME_INTERIOR");
  assert.equal(template.profileCode, "ME_INTERIOR");
  assert.equal(template.isSystem, true);
  assert.equal(template.defaultProfitPct, 12);
  assert.equal(template.sections[0].items[0].unitPrice, 15_000_000);
  assert.equal(template.templateData?.sections.length, 1);

  const detail = normalizeQuotationDetail({
    id: 21,
    project_id: 12,
    code: "BG-12-001",
    version: 2,
    title: "Báo giá thương thảo lần 2",
    status: "APPROVED",
    pricing_mode: "UNIT_RATE",
    is_variation_order: false,
    valid_until: "2027-01-31T00:00:00.000Z",
    direct_cost_total: 300_000_000,
    overhead_pct: 5,
    overhead_amount: 15_000_000,
    contingency_pct: 0,
    contingency_amount: 0,
    profit_pct: 10,
    profit_amount: 31_500_000,
    subtotal_before_vat: 346_500_000,
    vat_pct: 8,
    vat_amount: 27_720_000,
    grand_total: 374_220_000,
    exported_file_id: 77,
    exported_file_name: "BG-12-001-v2.xlsx",
    sections: [
      {
        id: 101,
        sort_order: 1,
        code: "I",
        name: "Hạng mục 1",
        budget_category_code: "STRUCT",
        items: [
          {
            id: 501,
            sort_order: 1,
            name: "Đào đất hố móng",
            unit: "m³",
            quantity: 100,
            unit_price: 3_000_000,
          },
        ],
      },
    ],
  });

  assert.equal(detail.id, 21);
  assert.equal(detail.version, 2);
  assert.equal(detail.validUntil, "2027-01-31");
  assert.equal(detail.exportedFileId, 77);
  assert.equal(detail.sections[0].items[0].lineTotal, 300_000_000);
  assert.equal(detail.categoryBreakdown[0].categoryCode, "STRUCT");

  const payload = buildQuotationUpdatePayload(detail);
  assert.equal(payload.sections[0].sortOrder, 1);
  assert.equal(payload.sections[0].title, "Hạng mục 1");
  assert.equal(payload.sections[0].items[0].unitPrice, 3_000_000);
  assert.equal(payload.sections[0].items[0].lineTotal, 300_000_000);
  assert.equal("clientKey" in payload.sections[0], false);

  assert.equal(getPricingModeLabel("AREA_PACKAGE", false), "Trọn gói theo m²");
  assert.equal(getMaterialPolicyLabel("ON_SITE_ISSUE", true), "Inventory & cost on site issue");
  assert.equal(getQuotationStatusMeta("SUPERSEDED", false).tone, "superseded");
});
