import assert from "node:assert/strict";
import test from "node:test";

import {
  buildFallbackOverview,
  formatCompactVnd,
  formatDateRange,
  formatVnd,
  getExpenseStatusMeta,
  getMilestoneStatusMeta,
  normalizeBudgetAllocation,
  normalizeBudgetSummary,
  normalizeExpense,
  normalizeMilestone,
  sortAllocations,
  sortMilestones,
} from "../src/features/Project/projectOverviewHelpers.ts";
import { normalizeBackendTask } from "../src/features/Task/taskMappers.ts";

test("normalizeMilestone handles camelCase, snake_case, clamping, and status defaults", () => {
  const ms = normalizeMilestone({
    id: 12,
    project_id: 5,
    code: "M02",
    title: "Thi công móng",
    description: "Ép cọc & đài móng",
    sort_order: 2,
    weight: 30,
    planned_start_date: "2026-04-01T00:00:00.000Z",
    planned_end_date: "2026-06-15",
    status: "IN_PROGRESS",
    derived_status: "DELAYED",
    progress_mode: "AUTO_FROM_TASKS",
    manual_progress: 140,
    computed_progress: 64.4,
    total_tasks: 10,
    done_tasks: 6,
    in_progress_tasks: 2,
    is_overdue: true,
  });

  assert.equal(ms.id, 12);
  assert.equal(ms.projectId, 5);
  assert.equal(ms.code, "M02");
  assert.equal(ms.sortOrder, 2);
  assert.equal(ms.weight, 30);
  assert.equal(ms.plannedStartDate, "2026-04-01");
  assert.equal(ms.plannedEndDate, "2026-06-15");
  assert.equal(ms.status, "IN_PROGRESS");
  assert.equal(ms.derivedStatus, "DELAYED");
  assert.equal(ms.progressMode, "AUTO_FROM_TASKS");
  assert.equal(ms.manualProgress, 100);
  assert.equal(ms.computedProgress, 64);
  assert.equal(ms.totalTasks, 10);
  assert.equal(ms.doneTasks, 6);
  assert.equal(ms.isOverdue, true);
});

test("normalizeBudgetSummary preserves server metrics and detects over-budget and empty expense states", () => {
  const empty = normalizeBudgetSummary(null, 5_000_000_000);
  assert.equal(empty.totalBudget, 5_000_000_000);
  assert.equal(empty.disbursedTotal, 0);
  assert.equal(empty.remainingBudget, 5_000_000_000);
  assert.equal(empty.hasAllocations, false);
  assert.equal(empty.hasExpenses, false);
  assert.equal(empty.isOverBudget, false);

  const summary = normalizeBudgetSummary(
    {
      totalBudget: 1_000_000_000,
      allocatedTotal: 1_100_000_000,
      unallocatedBudget: -100_000_000,
      disbursedTotal: 1_050_000_000,
      approvedTotal: 50_000_000,
      remainingBudget: -50_000_000,
      disbursementPct: 105,
      isOverAllocated: true,
      isOverBudget: true,
      hasAllocations: true,
      hasExpenses: true,
      allocations: [
        {
          id: 2,
          projectId: 1,
          categoryCode: "MEP",
          name: "Cơ điện M&E",
          sortOrder: 2,
          allocatedAmount: 400_000_000,
          spentAmount: 450_000_000,
          approvedAmount: 20_000_000,
          draftAmount: 0,
          remainingAmount: -50_000_000,
          allocationPct: 40,
          utilizationPct: 112.5,
          isOverBudget: true,
        },
        {
          id: 1,
          projectId: 1,
          categoryCode: "STRUCT",
          name: "Kết cấu",
          sortOrder: 1,
          allocatedAmount: 700_000_000,
          spentAmount: 600_000_000,
          approvedAmount: 30_000_000,
          draftAmount: 10_000_000,
          remainingAmount: 100_000_000,
          allocationPct: 70,
          utilizationPct: 85.7,
          isOverBudget: false,
        },
      ],
    },
    1_000_000_000,
  );

  assert.equal(summary.isOverAllocated, true);
  assert.equal(summary.isOverBudget, true);
  assert.equal(summary.allocations[0].categoryCode, "STRUCT");
  assert.equal(summary.allocations[1].isOverBudget, true);
  assert.equal(summary.allocations[1].remainingAmount, -50_000_000);
});

test("normalizeBudgetAllocation and normalizeExpense map nested and flat fields accurately", () => {
  const alloc = normalizeBudgetAllocation({
    id: 9,
    projectId: 3,
    categoryCode: "LABOR",
    name: "Nhân công",
    sortOrder: 3,
    allocatedAmount: 250_000_000,
    spentAmount: 125_000_000,
    allocationPct: 25,
  });
  assert.equal(alloc.remainingAmount, 125_000_000);
  assert.equal(alloc.utilizationPct, 50);
  assert.equal(alloc.isOverBudget, false);

  const expense = normalizeExpense({
    id: 88,
    project_id: 3,
    allocation_id: 9,
    allocation_name: "Nhân công",
    allocationCategoryCode: "LABOR",
    milestone_id: 12,
    milestone_code: "M02",
    milestone_title: "Thi công móng",
    amount: 45_000_000,
    status: "PAID",
    spent_date: "2026-05-12T08:00:00.000Z",
    vendor: "Tổ đội An Phú",
    description: "Thanh toán đợt 1",
    created_by: 4,
  });

  assert.equal(expense.id, 88);
  assert.equal(expense.allocationId, 9);
  assert.equal(expense.allocationName, "Nhân công");
  assert.equal(expense.allocationCategoryCode, "LABOR");
  assert.equal(expense.milestoneId, 12);
  assert.equal(expense.milestoneCode, "M02");
  assert.equal(expense.status, "PAID");
  assert.equal(expense.spentDate, "2026-05-12");
});

test("buildFallbackOverview produces honest zero-spend fallback without synthetic disbursement", () => {
  const fallback = buildFallbackOverview({
    id: 7,
    projectCode: "PRJ-07",
    name: "Sky Tower",
    location: "TP.HCM",
    status: "Đang thi công",
    progress: 65,
    budget: 2_000_000_000,
    expectedPersonnel: 40,
    managerIds: [],
    participantIds: [],
    leftLabel: "Ngân sách dự kiến",
    leftValue: "2.000.000.000 VNĐ",
    rightLabel: "Nhân lực dự kiến",
    rightValue: "40 người",
  });

  assert.equal(fallback.progressSource, "MANUAL");
  assert.deepEqual(fallback.milestones, []);
  assert.equal(fallback.budgetSummary.disbursedTotal, 0);
  assert.equal(fallback.budgetSummary.remainingBudget, 2_000_000_000);
  assert.equal(fallback.budgetSummary.hasAllocations, false);
  assert.equal(fallback.budgetSummary.hasExpenses, false);
});

test("sorting, formatting, status metadata, and task milestoneId normalization work as expected", () => {
  const orderedMs = sortMilestones([
    normalizeMilestone({ id: 3, projectId: 1, title: "C", sortOrder: 2 }),
    normalizeMilestone({ id: 2, projectId: 1, title: "B", sortOrder: 1 }),
    normalizeMilestone({ id: 1, projectId: 1, title: "A", sortOrder: 1 }),
  ]);
  assert.deepEqual(
    orderedMs.map((m) => m.id),
    [1, 2, 3],
  );

  const orderedAlloc = sortAllocations([
    normalizeBudgetAllocation({ id: 5, projectId: 1, name: "Z", sortOrder: 3 }),
    normalizeBudgetAllocation({ id: 4, projectId: 1, name: "A", sortOrder: 1 }),
  ]);
  assert.deepEqual(
    orderedAlloc.map((a) => a.id),
    [4, 5],
  );

  assert.equal(formatDateRange("2026-04-01", "2026-06-30", false), "01/04/2026 – 30/06/2026");
  assert.equal(formatDateRange(null, null, false), "Chưa đặt lịch");
  assert.equal(formatVnd(0), "0 đ");
  assert.equal(formatCompactVnd(1_500_000_000, false), "1,5 tỷ đ");

  assert.equal(getMilestoneStatusMeta("IN_PROGRESS", true, false).tone, "delayed");
  assert.equal(getMilestoneStatusMeta("COMPLETED", true, false).tone, "done");
  assert.equal(getExpenseStatusMeta("PAID", false).tone, "paid");

  const task = normalizeBackendTask({
    id: 101,
    key: "SKY-101",
    projectId: 7,
    summary: "Đổ bê tông móng",
    milestone_id: 12,
  });
  assert.equal(task.milestoneId, 12);
});
