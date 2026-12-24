import assert from "node:assert/strict";
import test from "node:test";

import {
  canManageProject,
  canWriteProjectTasks,
  getEffectiveProjectRole,
  parseMemberIds,
} from "../src/features/Project/projectPermissionsHelpers.ts";
import {
  getDefaultProjectTaskSettings,
  getProjectTaskSettingsStorageKey,
  loadProjectTaskSettings,
  mergeProjectTaskSettings,
  resetToDefaults,
  saveProjectTaskSettings,
} from "../src/features/Project/Detail/projectTaskSettings.ts";
import {
  backendPriorityLabel,
  backendPriorityToUi,
  backendStatusToUi,
  backendTypeToLabel,
  normalizeBackendTask,
  normalizeBackendTaskType,
  uiPriorityToBackend,
  uiStatusToBackend,
} from "../src/features/Task/taskMappers.ts";

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

test("parseMemberIds normalizes numeric, string, and object IDs and removes invalid/duplicate values", () => {
  assert.deepEqual(parseMemberIds([1, "2", 2, 0, -5, "abc", null, { id: 3 }, 3.5]), [
    1,
    2,
    3,
  ]);
  assert.deepEqual(parseMemberIds(null), []);
  assert.deepEqual(parseMemberIds("1,2"), []);
});

test("canManageProject and getEffectiveProjectRole enforce ADMIN, creator, manager, and participant rules", () => {
  const project = {
    createdBy: 10,
    managerIds: [20, 21],
    participantIds: [30, 31],
  };

  assert.equal(getEffectiveProjectRole({ id: 99, role: "ADMIN" }, project), "ADMIN");
  assert.equal(canManageProject({ id: 99, role: "admin" }, project), true);

  assert.equal(getEffectiveProjectRole({ id: 10, role: "USER" }, project), "CREATOR");
  assert.equal(canManageProject({ id: 10, role: "USER" }, project), true);

  assert.equal(getEffectiveProjectRole({ id: 20, role: "USER" }, project), "MANAGER");
  assert.equal(canManageProject({ id: 20, role: "USER" }, project), true);

  assert.equal(
    getEffectiveProjectRole({ id: 30, role: "USER" }, project),
    "PARTICIPANT",
  );
  assert.equal(canManageProject({ id: 30, role: "USER" }, project), false);
  assert.equal(canWriteProjectTasks({ id: 30, role: "USER" }, project), true);

  assert.equal(getEffectiveProjectRole({ id: 77, role: "USER" }, project), "NONE");
  assert.equal(canManageProject({ id: 77, role: "USER" }, project), false);
  assert.equal(canWriteProjectTasks({ id: 77, role: "USER" }, project), false);
});

test("task status, priority, and type mappers convert bidirectionally between backend enums and UI labels", () => {
  assert.equal(backendStatusToUi("TODO"), "Cần làm");
  assert.equal(backendStatusToUi("IN_PROGRESS"), "Đang thực hiện");
  assert.equal(backendStatusToUi("IN_REVIEW"), "Chờ nghiệm thu");
  assert.equal(backendStatusToUi("DONE"), "Hoàn thành");

  assert.equal(uiStatusToBackend("Cần làm"), "TODO");
  assert.equal(uiStatusToBackend("Đang thực hiện"), "IN_PROGRESS");
  assert.equal(uiStatusToBackend("Chờ nghiệm thu"), "IN_REVIEW");
  assert.equal(uiStatusToBackend("Hoàn thành"), "DONE");

  assert.equal(backendPriorityToUi("LOWEST"), "Thấp");
  assert.equal(backendPriorityToUi("LOW"), "Thấp");
  assert.equal(backendPriorityToUi("MEDIUM"), "Trung bình");
  assert.equal(backendPriorityToUi("HIGH"), "Cao");
  assert.equal(backendPriorityToUi("HIGHEST"), "Cao");

  assert.equal(backendPriorityLabel("HIGHEST", false), "Rất cao");
  assert.equal(backendPriorityLabel("LOWEST", true), "Lowest");

  assert.equal(uiPriorityToBackend("Rất thấp"), "LOWEST");
  assert.equal(uiPriorityToBackend("Thấp"), "LOW");
  assert.equal(uiPriorityToBackend("Trung bình"), "MEDIUM");
  assert.equal(uiPriorityToBackend("Cao"), "HIGH");
  assert.equal(uiPriorityToBackend("Rất cao"), "HIGHEST");

  assert.equal(normalizeBackendTaskType("STORY"), "STORY");
  assert.equal(normalizeBackendTaskType("BUG"), "BUG");
  assert.equal(normalizeBackendTaskType("EPIC"), "EPIC");
  assert.equal(normalizeBackendTaskType("SUBTASK"), "SUBTASK");
  assert.equal(normalizeBackendTaskType("UNKNOWN"), "TASK");
  assert.equal(backendTypeToLabel("BUG", false), "Sự cố");
  assert.equal(backendTypeToLabel("EPIC", true), "Epic");
});

test("normalizeBackendTask maps backend TaskData shape accurately", () => {
  const normalized = normalizeBackendTask({
    id: 42,
    key: "PRJ-42",
    projectId: 7,
    summary: "Inspect concrete pour",
    description: "Check slump test",
    type: "STORY",
    status: "IN_REVIEW",
    priority: "HIGHEST",
    assigneeId: 12,
    reporterId: 5,
    parentTaskId: 11,
    labels: ["qa", "concrete"],
    dueDate: "2026-12-30T00:00:00.000Z",
    storyPoints: 5,
  });

  assert.equal(normalized.id, 42);
  assert.equal(normalized.key, "PRJ-42");
  assert.equal(normalized.projectId, 7);
  assert.equal(normalized.summary, "Inspect concrete pour");
  assert.equal(normalized.type, "STORY");
  assert.equal(normalized.status, "IN_REVIEW");
  assert.equal(normalized.priority, "HIGHEST");
  assert.equal(normalized.assigneeId, 12);
  assert.equal(normalized.parentTaskId, 11);
  assert.deepEqual(normalized.labels, ["qa", "concrete"]);
  assert.equal(normalized.dueDate, "2026-12-30");
  assert.equal(normalized.storyPoints, 5);
});

test("projectTaskSettings falls back to global defaults, merges partial overrides, saves, and resets", () => {
  const storage = createMemoryStorage({
    cm_app_settings_v1: JSON.stringify({
      tasks: {
        defaultTabView: "table",
        defaultPriority: "Cao",
      },
    }),
  });

  const defaults = getDefaultProjectTaskSettings(storage);
  assert.equal(defaults.defaultView, "table");
  assert.equal(defaults.defaultPriority, "HIGH");
  assert.equal(defaults.visibleStatuses.DONE, true);
  assert.equal(defaults.visibleColumns.storyPoints, true);

  const merged = mergeProjectTaskSettings(
    {
      visibleStatuses: {
        TODO: true,
        IN_PROGRESS: true,
        IN_REVIEW: true,
        DONE: false,
      },
      showQuickAdd: false,
      sortBy: "priority",
    },
    defaults,
  );
  assert.equal(merged.defaultView, "table");
  assert.equal(merged.visibleStatuses.DONE, false);
  assert.equal(merged.showQuickAdd, false);
  assert.equal(merged.sortBy, "priority");

  saveProjectTaskSettings(9, merged, storage);
  assert.ok(storage.getItem(getProjectTaskSettingsStorageKey(9)));

  const loaded = loadProjectTaskSettings(9, storage);
  assert.equal(loaded.visibleStatuses.DONE, false);
  assert.equal(loaded.showQuickAdd, false);
  assert.equal(loaded.sortBy, "priority");

  const reset = resetToDefaults(9, storage);
  assert.equal(storage.getItem(getProjectTaskSettingsStorageKey(9)), null);
  assert.equal(reset.defaultView, "table");
  assert.equal(reset.visibleStatuses.DONE, true);
  assert.equal(reset.showQuickAdd, true);
  assert.equal(reset.sortBy, "newest");
});
