import assert from "node:assert/strict";
import test from "node:test";

import {
  buildProjectMaterialsCsv,
  computeMaterialControlFlags,
  computeTransactionPreview,
  getExpenseSourceMeta,
  getMaterialTxStatusMeta,
  getMaterialTxTypeMeta,
  getOverPlanExcessPct,
  normalizeMaterialCatalogItem,
  normalizeMaterialTransaction,
  normalizeProjectMaterialRow,
  normalizeProjectMaterialsSummary,
  normalizeSupplierItem,
} from "../src/features/Materials/materialsHelpers.ts";
import {
  normalizeExpense,
  normalizeExpenseBreakdownBySource,
  normalizeMaterialOverviewSummary,
} from "../src/features/Project/projectOverviewHelpers.ts";

test("computeTransactionPreview computes subtotal, VAT, freight allocation, and landed unit cost", () => {
  const preview = computeTransactionPreview({
    items: [
      { quantity: 10, unitCost: 15_000_000 }, // 150,000,000 (75% of subtotal)
      { quantity: 50, unitCost: 1_000_000 }, // 50,000,000 (25% of subtotal)
    ],
    vatPct: 8,
    freightCost: 4_000_000,
  });

  assert.equal(preview.subtotalAmount, 200_000_000);
  assert.equal(preview.vatAmount, 16_000_000);
  assert.equal(preview.freightCost, 4_000_000);
  assert.equal(preview.totalAmount, 220_000_000);

  // Line 1 receives 75% of 16M VAT (12M) + 75% of 4M freight (3M) -> 165M / 10 = 16,500,000 / unit
  assert.equal(preview.lines[0].lineTotal, 150_000_000);
  assert.equal(preview.lines[0].allocatedVat, 12_000_000);
  assert.equal(preview.lines[0].allocatedFreight, 3_000_000);
  assert.equal(preview.lines[0].landedUnitCost, 16_500_000);

  // Line 2 receives 25% of 16M VAT (4M) + 25% of 4M freight (1M) -> 55M / 50 = 1,100,000 / unit
  assert.equal(preview.lines[1].lineTotal, 50_000_000);
  assert.equal(preview.lines[1].allocatedVat, 4_000_000);
  assert.equal(preview.lines[1].allocatedFreight, 1_000_000);
  assert.equal(preview.lines[1].landedUnitCost, 1_100_000);
});

test("computeMaterialControlFlags detects low-stock and over-plan thresholds accurately", () => {
  const ok = computeMaterialControlFlags({
    plannedQty: 100,
    netConsumedQty: 60,
    qtyOnHand: 25,
    minStockThreshold: 10,
  });
  assert.equal(ok.isLowStock, false);
  assert.equal(ok.isOverPlan, false);
  assert.equal(ok.overPlanPct, 0);
  assert.equal(ok.consumedPctOfPlan, 60);

  const alerted = computeMaterialControlFlags({
    plannedQty: 100,
    netConsumedQty: 115,
    qtyOnHand: 8,
    minStockThreshold: 10,
  });
  assert.equal(alerted.isLowStock, true);
  assert.equal(alerted.isOverPlan, true);
  assert.equal(alerted.overPlanPct, 115);
  assert.equal(getOverPlanExcessPct(alerted), 15);
  assert.equal(alerted.consumedPctOfPlan, 115);

  // Threshold 0 disables low-stock alert
  const noThreshold = computeMaterialControlFlags({
    plannedQty: 0,
    netConsumedQty: 5,
    qtyOnHand: 0,
    minStockThreshold: 0,
  });
  assert.equal(noThreshold.isLowStock, false);
  assert.equal(noThreshold.isOverPlan, false);
});

test("normalizers map camelCase and snake_case catalog, supplier, summary, row, and transaction payloads", () => {
  const cat = normalizeMaterialCatalogItem({
    id: 11,
    code: "VT-THEP-D16",
    name: "Thép D16 Hòa Phát",
    category: "Cốt thép & Kết cấu",
    unit: "Tấn",
    reference_price: 15_200_000,
    default_min_stock: 5,
    specs: "CB400-V",
    is_active: true,
  });
  assert.equal(cat.id, 11);
  assert.equal(cat.referencePrice, 15_200_000);
  assert.equal(cat.defaultMinStock, 5);
  assert.equal(cat.specs, "CB400-V");
  assert.equal(cat.isActive, true);

  const sup = normalizeSupplierItem({
    id: 3,
    code: "NCC-HP",
    name: "Thép Hòa Phát",
    tax_code: "0101234567",
    contact_name: "Anh Minh",
    phone: "0909123456",
    is_active: true,
  });
  assert.equal(sup.taxCode, "0101234567");
  assert.equal(sup.contactName, "Anh Minh");

  const row = normalizeProjectMaterialRow({
    plan_id: 99,
    project_id: 7,
    material_id: 11,
    code: "VT-THEP-D16",
    name: "Thép D16 Hòa Phát",
    category: "Cốt thép & Kết cấu",
    unit: "Tấn",
    milestone_id: 2,
    milestone_code: "M02",
    allocation_id: 5,
    allocation_name: "Kết cấu",
    planned_qty: 20,
    planned_unit_price: 15_000_000,
    purchased_qty: 25,
    issued_qty: 23,
    returned_qty: 1,
    qty_on_hand: 3,
    avg_unit_cost: 15_200_000,
    min_stock_threshold: 5,
    cocq_verified: true,
    eta_date: "2026-12-30T00:00:00.000Z",
  });
  assert.equal(row.netConsumedQty, 22);
  assert.equal(row.isLowStock, true);
  assert.equal(row.isOverPlan, true);
  assert.equal(row.overPlanPct, 110);
  assert.equal(getOverPlanExcessPct(row), 10);
  assert.equal(row.etaDate, "2026-12-30");

  const summary = normalizeProjectMaterialsSummary({
    project_id: 7,
    material_cost_policy: "ON_SITE_ISSUE",
    location: { id: 1, code: "SITE-7", name: "Kho CT #7", type: "PROJECT_SITE" },
    kpis: {
      total_catalog_items: 1,
      planned_total_value: 300_000_000,
      stock_on_hand_value: 45_600_000,
      purchased_total_value: 380_000_000,
      consumed_total_value: 334_400_000,
      low_stock_count: 1,
      over_plan_count: 1,
    },
    items: [row],
    category_breakdown: [
      {
        category: "Cốt thép & Kết cấu",
        planned_value: 300_000_000,
        stock_value: 45_600_000,
        consumed_value: 334_400_000,
        item_count: 1,
      },
    ],
  });
  assert.equal(summary.materialCostPolicy, "ON_SITE_ISSUE");
  assert.equal(summary.kpis.lowStockCount, 1);
  assert.equal(summary.categoryBreakdown[0].itemCount, 1);

  const tx = normalizeMaterialTransaction({
    id: 501,
    code: "PNK-2026-001",
    project_id: 7,
    type: "PURCHASE_IMPORT",
    status: "POSTED",
    transaction_date: "2026-12-27T08:00:00.000Z",
    supplier_id: 3,
    supplier_name: "Thép Hòa Phát",
    vat_pct: 8,
    freight_cost: 2_000_000,
    items: [
      {
        id: 1,
        material_id: 11,
        material_code: "VT-THEP-D16",
        material_name: "Thép D16",
        unit: "Tấn",
        quantity: 10,
        unit_cost: 15_000_000,
      },
    ],
  });
  assert.equal(tx.code, "PNK-2026-001");
  assert.equal(tx.transactionDate, "2026-12-27");
  assert.equal(tx.subtotalAmount, 150_000_000);
  assert.equal(tx.vatAmount, 12_000_000);
  assert.equal(tx.totalAmount, 164_000_000);
});

test("expense source metadata, negative return credits, overview breakdowns, and CSV export work cleanly", () => {
  const manualMeta = getExpenseSourceMeta("MANUAL", false, 10_000_000, false);
  assert.equal(manualMeta.tone, "manual");
  assert.equal(manualMeta.label, "Nhập thủ công");
  assert.equal(manualMeta.isReturnCredit, false);

  const matIssueMeta = getExpenseSourceMeta(
    "MATERIAL_ISSUE",
    true,
    45_000_000,
    false,
  );
  assert.equal(matIssueMeta.tone, "material");
  assert.equal(matIssueMeta.isReturnCredit, false);

  const returnCreditMeta = getExpenseSourceMeta(
    "MATERIAL_ISSUE",
    true,
    -15_200_000,
    false,
  );
  assert.equal(returnCreditMeta.tone, "return");
  assert.equal(returnCreditMeta.isReturnCredit, true);
  assert.equal(returnCreditMeta.label, "Tự động · Hoàn kho");

  const returnExpense = normalizeExpense({
    id: 77,
    project_id: 7,
    allocation_id: 5,
    amount: -15_200_000,
    status: "PAID",
    spent_date: "2026-12-27",
    source_type: "MATERIAL_ISSUE",
    source_ref_id: 502,
    is_auto_generated: true,
    created_by: 1,
  });
  assert.equal(returnExpense.amount, -15_200_000);
  assert.equal(returnExpense.sourceType, "MATERIAL_ISSUE");
  assert.equal(returnExpense.sourceRefId, 502);
  assert.equal(returnExpense.isAutoGenerated, true);

  const breakdown = normalizeExpenseBreakdownBySource({
    manual: 50_000_000,
    material: 320_000_000,
    labor: 110_000_000,
    subcontractor: 0,
  });
  assert.equal(breakdown?.material, 320_000_000);

  const matSummary = normalizeMaterialOverviewSummary({
    item_count: 8,
    planned_value: 500_000_000,
    stock_on_hand_value: 80_000_000,
    consumed_value: 320_000_000,
    low_stock_count: 2,
    over_plan_count: 1,
  });
  assert.equal(matSummary?.lowStockCount, 2);

  assert.equal(getMaterialTxTypeMeta("SITE_RETURN", false).label, "Hoàn kho");
  assert.equal(getMaterialTxStatusMeta("POSTED", true).label, "Posted");

  const csv = buildProjectMaterialsCsv([
    normalizeProjectMaterialRow({
      planId: 1,
      projectId: 7,
      materialId: 11,
      code: "VT-01",
      name: 'Thép "D16", Hòa Phát',
      category: "Cốt thép",
      unit: "Tấn",
      plannedQty: 10,
      plannedUnitPrice: 15_000_000,
      issuedQty: 12,
      returnedQty: 0,
      qtyOnHand: 1,
      avgUnitCost: 15_000_000,
      minStockThreshold: 2,
    }),
  ]);
  assert.ok(csv.startsWith("\uFEFFMã VT,"));
  assert.ok(csv.includes('""D16""'));
  assert.ok(csv.includes("Sắp hết kho | Vượt định mức +20%"));
});
