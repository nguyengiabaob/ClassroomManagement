import assert from "node:assert/strict";
import test from "node:test";

import {
  computeAttendanceCostPreview,
  computeSubcontractAcceptancePreview,
  formatYearMonthLabel,
  getAttendanceStatusMeta,
  getDefaultWorkUnitsForAttendance,
  getMonthDateBounds,
  getSettlementStatusMeta,
  getSubcontractTypeMeta,
  getWorkerTypeMeta,
  normalizeDailyAttendance,
  normalizeLaborAssignment,
  normalizeLaborSettlement,
  normalizeProjectLaborSummary,
  normalizeSubcontract,
  normalizeWorkerItem,
  shiftYearMonth,
} from "../src/features/Labor/laborHelpers.ts";
import { getExpenseSourceMeta } from "../src/features/Materials/materialsHelpers.ts";
import {
  normalizeLaborOverviewSummary,
  normalizePnlOverviewSnapshot,
} from "../src/features/Project/projectOverviewHelpers.ts";
import {
  formatCpi,
  formatMonthShort,
  formatSignedPct,
  formatSignedVnd,
  getCpiInterpretation,
  getHealthStatusMeta,
  normalizeProjectPnl,
} from "../src/features/Project/projectPnlHelpers.ts";
import { normalizePortfolioSummary } from "../src/features/dashboard/dashboardHelpers.ts";

test("computeAttendanceCostPreview computes base, OT multipliers, allowance, and zero-unit absence", () => {
  const weekday = computeAttendanceCostPreview({
    workUnits: 1,
    dailyRate: 800_000,
    otHours: 2,
    otType: "WEEKDAY",
    allowanceAmount: 50_000,
  });
  assert.equal(weekday.baseCost, 800_000);
  assert.equal(weekday.hourlyRate, 100_000);
  assert.equal(weekday.otMultiplier, 1.5);
  assert.equal(weekday.otCost, 300_000);
  assert.equal(weekday.allowanceAmount, 50_000);
  assert.equal(weekday.computedCost, 1_150_000);

  const holidayCustom = computeAttendanceCostPreview({
    workUnits: 0.5,
    dailyRate: 800_000,
    otHours: 4,
    otType: "HOLIDAY",
    allowanceAmount: 40_000,
    otRates: { otRateWeekday: 1.5, otRateWeekend: 2.0, otRateHoliday: 3.5 },
  });
  assert.equal(holidayCustom.baseCost, 400_000);
  assert.equal(holidayCustom.otMultiplier, 3.5);
  assert.equal(holidayCustom.otCost, 1_400_000);
  assert.equal(holidayCustom.computedCost, 1_840_000);

  // Absent (0 workUnits) drops daily allowance
  const absent = computeAttendanceCostPreview({
    workUnits: getDefaultWorkUnitsForAttendance("ABSENT"),
    dailyRate: 600_000,
    otHours: 0,
    allowanceAmount: 50_000,
  });
  assert.equal(absent.baseCost, 0);
  assert.equal(absent.allowanceAmount, 0);
  assert.equal(absent.computedCost, 0);
});

test("computeSubcontractAcceptancePreview calculates lump-sum, unit-rate, retention, and net payable", () => {
  const lump = computeSubcontractAcceptancePreview({
    contractType: "LUMP_SUM",
    contractValue: 500_000_000,
    retentionPct: 5,
    completionPct: 40,
  });
  assert.equal(lump.grossAmount, 200_000_000);
  assert.equal(lump.retentionAmount, 10_000_000);
  assert.equal(lump.netPayableAmount, 190_000_000);
  assert.equal(lump.effectivePct, 40);

  const unitRate = computeSubcontractAcceptancePreview({
    contractType: "UNIT_RATE",
    contractValue: 200_000_000,
    contractedQty: 1000,
    unitRate: 200_000,
    retentionPct: 10,
    completedQty: 250,
  });
  assert.equal(unitRate.grossAmount, 50_000_000);
  assert.equal(unitRate.retentionAmount, 5_000_000);
  assert.equal(unitRate.netPayableAmount, 45_000_000);
  assert.equal(unitRate.effectivePct, 25);

  const explicitGross = computeSubcontractAcceptancePreview({
    contractType: "LUMP_SUM",
    contractValue: 100_000_000,
    retentionPct: 5,
    grossAmount: 30_000_000,
  });
  assert.equal(explicitGross.grossAmount, 30_000_000);
  assert.equal(explicitGross.retentionAmount, 1_500_000);
  assert.equal(explicitGross.netPayableAmount, 28_500_000);
  assert.equal(explicitGross.effectivePct, 30);
});

test("labor normalizers handle camelCase and snake_case payloads and locked attendance state", () => {
  const worker = normalizeWorkerItem({
    id: 5,
    code: "NV-005",
    full_name: "KS. Nguyễn Văn Nam",
    worker_type: "INTERNAL_STAFF",
    role: "Chỉ huy trưởng",
    department: "Ban chỉ huy",
    monthly_salary: 28_000_000,
    default_daily_rate: 1_100_000,
    daily_allowance: 80_000,
    active_projects_count: 2,
    active_project_names: ["Horizon Tower", "Green Plaza"],
  });
  assert.equal(worker.id, 5);
  assert.equal(worker.workerType, "INTERNAL_STAFF");
  assert.equal(worker.monthlySalary, 28_000_000);
  assert.equal(worker.activeProjectsCount, 2);
  assert.deepEqual(worker.activeProjectNames, ["Horizon Tower", "Green Plaza"]);

  const assignment = normalizeLaborAssignment({
    id: 14,
    project_id: 7,
    worker_id: 5,
    worker: { code: "NV-005", full_name: "KS. Nguyễn Văn Nam", worker_type: "INTERNAL_STAFF" },
    pay_model: "MONTHLY_SALARY",
    project_daily_rate: 1_100_000,
    monthly_allocation_pct: 60,
    is_active: true,
  });
  assert.equal(assignment.workerName, "KS. Nguyễn Văn Nam");
  assert.equal(assignment.payModel, "MONTHLY_SALARY");
  assert.equal(assignment.monthlyAllocationPct, 60);

  const lockedAtt = normalizeDailyAttendance({
    id: 91,
    project_id: 7,
    assignment_id: 14,
    work_date: "2026-12-20T00:00:00.000Z",
    status: "PRESENT",
    work_units: 1,
    ot_hours: 2,
    ot_type: "WEEKDAY",
    computed_cost: 950_000,
    settlement_id: 33,
  });
  assert.equal(lockedAtt.workDate, "2026-12-20");
  assert.equal(lockedAtt.settlementId, 33);
  assert.equal(lockedAtt.isLocked, true);

  const settlement = normalizeLaborSettlement({
    id: 33,
    project_id: 7,
    code: "CL-2026-12-01",
    settlement_type: "DAILY_WAGE",
    period_start: "2026-12-01",
    period_end: "2026-12-15",
    total_work_units: 42.5,
    total_amount: 38_500_000,
    status: "APPROVED",
    requires_director_approval: true,
  });
  assert.equal(settlement.status, "APPROVED");
  assert.equal(settlement.requiresDirectorApproval, true);
  assert.equal(settlement.totalAmount, 38_500_000);

  const subcontract = normalizeSubcontract({
    id: 8,
    project_id: 7,
    code: "HDK-008",
    title: "Khoán xây tô tầng 1-3",
    subcontractor_name: "Tổ đội Minh Phát",
    contract_type: "LUMP_SUM",
    contract_value: 200_000_000,
    retention_pct: 5,
    acceptances: [
      {
        id: 101,
        subcontract_id: 8,
        project_id: 7,
        acceptance_no: "NT-01",
        acceptance_date: "2026-12-18",
        gross_amount: 80_000_000,
        retention_amount: 4_000_000,
        net_payable_amount: 76_000_000,
        status: "PAID",
      },
    ],
  });
  assert.equal(subcontract.completionPct, 40);
  assert.equal(subcontract.totalNetPaid, 76_000_000);
  assert.equal(subcontract.remainingContractValue, 120_000_000);

  const summary = normalizeProjectLaborSummary({
    project_id: 7,
    month: "2026-12",
    assignments: [assignment],
    settlements: [settlement],
    subcontracts: [subcontract],
  });
  assert.equal(summary.kpis.activeWorkersCount, 1);
  assert.equal(summary.kpis.internalStaffCount, 1);
  assert.equal(summary.kpis.settledLaborApproved, 38_500_000);
  assert.equal(summary.kpis.subcontractTotalValue, 200_000_000);
  assert.equal(summary.kpis.subcontractAcceptedPaid, 76_000_000);

  assert.equal(shiftYearMonth("2026-12", 1), "2027-01");
  assert.equal(shiftYearMonth("2026-01", -1), "2025-12");
  assert.deepEqual(getMonthDateBounds("2026-02"), {
    start: "2026-02-01",
    end: "2026-02-28",
  });
  assert.equal(formatYearMonthLabel("2026-12", false), "Tháng 12/2026");
  assert.equal(getWorkerTypeMeta("SUBCONTRACTOR_LEAD", false).shortLabel, "Tổ đội khoán");
  assert.equal(getAttendanceStatusMeta("HALF_DAY", false).label, "Nửa công");
  assert.equal(getSettlementStatusMeta("APPROVED", false).label, "Đã duyệt · Chờ chi");
  assert.equal(getSubcontractTypeMeta("UNIT_RATE", false).label, "Đơn giá khối lượng");
});

test("P&L / EVM normalizer, health/CPI helpers, overview extensions, and 6 expense source badges", () => {
  const pnl = normalizeProjectPnl({
    project_id: 7,
    project_name: "Horizon Tower",
    project_code: "HRZ-01",
    progress: 60,
    contract_value: 10_000_000_000,
    budget_baseline: 8_000_000_000,
    actual_cost: 5_200_000_000,
    committed_cost: 400_000_000,
    subcontract_remaining: 600_000_000,
    earned_value: 4_800_000_000,
    cpi: 0.923,
    eac: 8_667_000_000,
    cost_variance: -400_000_000,
    target_margin: 2_000_000_000,
    target_margin_pct: 20,
    current_margin: 4_800_000_000,
    projected_margin: 1_333_000_000,
    projected_margin_pct: 13.3,
    health_status: "WATCH",
    alerts: [
      { severity: "WARNING", code: "CPI_LOW", message: "CPI dưới 0.95" },
    ],
    cost_by_source: {
      material: { paid: 2_500_000_000, approved: 150_000_000 },
      labor: { paid: 1_200_000_000, approved: 100_000_000 },
      subcontractor: { paid: 1_300_000_000, approved: 150_000_000 },
      manual: { paid: 200_000_000, approved: 0 },
    },
    category_variance: [
      {
        allocation_id: 1,
        category_code: "MAT",
        name: "Vật tư xây dựng",
        budget_amount: 2_000_000_000,
        actual_amount: 2_500_000_000,
        approved_amount: 150_000_000,
      },
    ],
    milestone_cost_breakdown: [
      {
        milestone_id: 2,
        code: "M02",
        title: "Phần thô",
        progress: 80,
        material_cost: 1_800_000_000,
        labor_cost: 900_000_000,
        subcontractor_cost: 800_000_000,
        manual_cost: 100_000_000,
      },
    ],
    monthly_spend_series: [
      {
        month: "2026-11",
        material: 1_000_000_000,
        labor: 500_000_000,
        subcontractor: 400_000_000,
        manual: 100_000_000,
      },
    ],
  });

  assert.equal(pnl.healthStatus, "WATCH");
  assert.equal(pnl.totalExposure, 6_200_000_000);
  assert.equal(pnl.alerts.length, 1);
  assert.equal(pnl.categoryVariance[0].isOverBudget, true);
  assert.equal(pnl.categoryVariance[0].variance, -500_000_000);
  assert.equal(pnl.milestoneCostBreakdown[0].totalCost, 3_600_000_000);
  assert.equal(pnl.monthlySpendSeries[0].total, 2_000_000_000);

  assert.equal(getHealthStatusMeta("AT_RISK", false).tone, "at_risk");
  assert.equal(getHealthStatusMeta("HEALTHY", true).shortLabel, "Healthy");
  assert.equal(formatCpi(0.923, true), "0.92");
  assert.equal(formatCpi(null), "—");
  assert.equal(getCpiInterpretation(1.05, false).tone, "healthy");
  assert.equal(getCpiInterpretation(0.93, false).tone, "watch");
  assert.equal(getCpiInterpretation(0.82, false).tone, "at_risk");
  assert.equal(formatSignedPct(13.3, true), "+13.3%");
  assert.equal(formatSignedVnd(-500_000), "-500.000 đ");
  assert.equal(formatMonthShort("2026-11"), "T11/26");

  // Overview Phase 3/4 extensions
  const laborOverview = normalizeLaborOverviewSummary({
    active_workers_count: 18,
    internal_staff_count: 4,
    daily_workers_count: 12,
    subcontractor_count: 2,
    settled_labor_paid: 120_000_000,
    subcontract_accepted_paid: 300_000_000,
  });
  assert.equal(laborOverview?.activeWorkersCount, 18);
  assert.equal(laborOverview?.internalStaffCount, 4);

  const pnlSnap = normalizePnlOverviewSnapshot({
    actual_cost: 5_200_000_000,
    committed_cost: 400_000_000,
    earned_value: 4_800_000_000,
    cpi: 0.92,
    eac: 8_667_000_000,
    projected_margin: 1_333_000_000,
    health_status: "WATCH",
  });
  assert.equal(pnlSnap?.healthStatus, "WATCH");
  assert.equal(pnlSnap?.cpi, 0.92);

  // All 6 ExpenseSourceType labels
  assert.equal(getExpenseSourceMeta("MATERIAL_PURCHASE", true, 1000, false).label, "Vật tư · Nhập mua");
  assert.equal(getExpenseSourceMeta("MATERIAL_ISSUE", true, 1000, false).label, "Vật tư · Xuất/Hoàn");
  assert.equal(getExpenseSourceMeta("LABOR_TIMESHEET", true, 1000, false).label, "Nhân công · Chốt công");
  assert.equal(getExpenseSourceMeta("SALARY_ALLOCATION", true, 1000, false).label, "Lương phân bổ");
  assert.equal(getExpenseSourceMeta("SUBCONTRACT_PAYMENT", true, 1000, false).label, "Thầu phụ · Giao khoán");
  assert.equal(getExpenseSourceMeta("MANUAL", false, 1000, false).label, "Nhập thủ công");
});

test("normalizePortfolioSummary normalizes KPIs, costBySource, taskSummary, projects, and alerts", () => {
  const portfolio = normalizePortfolioSummary({
    kpis: {
      total_projects: 3,
      active_projects: 2,
      average_progress: 58,
      total_contract_value: 25_000_000_000,
      total_budget_baseline: 20_000_000_000,
      total_actual_cost: 11_000_000_000,
      total_committed_cost: 900_000_000,
      total_projected_margin: 4_100_000_000,
      at_risk_projects_count: 1,
      over_budget_projects_count: 1,
      total_active_workers: 46,
      total_low_stock_items: 4,
      total_over_plan_materials: 2,
      pending_approval_count: 3,
    },
    cost_by_source: {
      material: 5_000_000_000,
      labor: 2_500_000_000,
      subcontractor: 3_000_000_000,
      manual: 500_000_000,
    },
    task_summary: {
      total: 40,
      todo: 8,
      in_progress: 12,
      in_review: 5,
      done: 15,
      overdue: 3,
    },
    projects: [
      {
        id: 7,
        project_code: "HRZ-01",
        name: "Horizon Tower",
        status: "Đang thi công",
        progress: 60,
        contract_value: 10_000_000_000,
        budget_baseline: 8_000_000_000,
        actual_cost: 5_200_000_000,
        projected_margin: 1_333_000_000,
        cpi: 0.92,
        health_status: "WATCH",
        active_workers_count: 18,
      },
    ],
    alerts: [
      {
        severity: "CRITICAL",
        code: "PROJECT_AT_RISK",
        project_id: 7,
        project_code: "HRZ-01",
        project_name: "Horizon Tower",
        message: "Dự báo vượt dự toán 8%",
      },
    ],
  });

  assert.equal(portfolio.kpis.totalProjects, 3);
  assert.equal(portfolio.kpis.totalActiveWorkers, 46);
  assert.equal(portfolio.kpis.pendingApprovalCount, 3);
  assert.equal(portfolio.costBySource.subcontractor, 3_000_000_000);
  assert.equal(portfolio.taskSummary.overdue, 3);
  assert.equal(portfolio.projects[0].projectCode, "HRZ-01");
  assert.equal(portfolio.projects[0].cpi, 0.92);
  assert.equal(portfolio.alerts[0].severity, "CRITICAL");
  assert.equal(portfolio.alerts[0].targetUrl, "/projects/7");
});
