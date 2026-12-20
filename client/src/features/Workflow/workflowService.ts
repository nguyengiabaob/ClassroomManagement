import { createSeedWorkflowState } from "./workflowSeed";
import type {
  WorkflowDefinition,
  WorkflowModule,
  WorkflowStoreState,
  WorkflowVersion,
} from "./workflowTypes";

const STORAGE_KEY = "ldn_eoffice_workflow_store_v1";

export function loadWorkflowState(): WorkflowStoreState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedWorkflowState();
    const parsed = JSON.parse(raw) as WorkflowStoreState;
    if (!Array.isArray(parsed.definitions) || parsed.definitions.length === 0) {
      return createSeedWorkflowState();
    }
    return parsed;
  } catch {
    return createSeedWorkflowState();
  }
}

export function saveWorkflowState(state: WorkflowStoreState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in demo storage
  }
}

export function resetWorkflowState(): WorkflowStoreState {
  const seed = createSeedWorkflowState();
  saveWorkflowState(seed);
  return seed;
}

export function getLatestVersion(def: WorkflowDefinition): WorkflowVersion {
  return [...def.versions].sort((a, b) => b.versionNumber - a.versionNumber)[0];
}

export function getPublishedVersion(
  def: WorkflowDefinition,
): WorkflowVersion | undefined {
  return def.versions.find((v) => v.status === "Published");
}

export function createWorkflowDefinition(
  state: WorkflowStoreState,
  input: {
    code: string;
    name: string;
    description: string;
    module: WorkflowModule;
    ownerName: string;
  },
): { state: WorkflowStoreState; definition: WorkflowDefinition } {
  const now = new Date().toISOString();
  const defId = `wf-def-${Date.now()}`;
  const verId = `wf-ver-${Date.now()}`;
  const startId = `n-${Date.now()}-start`;
  const apprId = `n-${Date.now()}-appr`;
  const endId = `n-${Date.now()}-end`;

  const definition: WorkflowDefinition = {
    id: defId,
    code: input.code.trim().toUpperCase().replace(/\s+/g, "-"),
    name: input.name.trim(),
    description: input.description.trim(),
    module: input.module,
    ownerName: input.ownerName.trim() || "Admin",
    createdBy: input.ownerName.trim() || "Admin",
    createdAt: now,
    updatedAt: now,
    versions: [
      {
        id: verId,
        definitionId: defId,
        versionNumber: 1,
        status: "Draft",
        changeNote: "Khởi tạo phiên bản V1 (Draft).",
        createdBy: input.ownerName.trim() || "Admin",
        createdAt: now,
        nodes: [
          { id: startId, code: "START", type: "Start", title: "Bắt đầu", x: 64, y: 176 },
          {
            id: apprId,
            code: "APPR_1",
            type: "Approval",
            title: "Phê duyệt bước 1",
            x: 320,
            y: 160,
            slaHours: 24,
            overdueAction: "Remind",
            completionAction: "Advance",
            assignment: {
              sourceType: "DepartmentHead",
              value: "",
              failIfUnresolved: true,
            },
          },
          {
            id: endId,
            code: "END_OK",
            type: "End",
            title: "Kết thúc",
            endOutcome: "Approved",
            x: 624,
            y: 176,
          },
        ],
        transitions: [
          {
            id: `tr-${Date.now()}-1`,
            fromNodeId: startId,
            toNodeId: apprId,
            label: "",
            branchType: "default",
          },
          {
            id: `tr-${Date.now()}-2`,
            fromNodeId: apprId,
            toNodeId: endId,
            label: "Đã duyệt",
            branchType: "default",
          },
        ],
      },
    ],
  };

  return {
    definition,
    state: { ...state, definitions: [definition, ...state.definitions] },
  };
}

export function cloneVersionToDraft(
  state: WorkflowStoreState,
  definitionId: string,
  sourceVersionId: string,
  createdBy = "Admin",
): { state: WorkflowStoreState; draftVersion?: WorkflowVersion } {
  const def = state.definitions.find((d) => d.id === definitionId);
  if (!def) return { state };
  const source = def.versions.find((v) => v.id === sourceVersionId);
  if (!source) return { state };

  const existingDraft = def.versions.find((v) => v.status === "Draft");
  if (existingDraft) return { state, draftVersion: existingDraft };

  const nextNum =
    Math.max(...def.versions.map((v) => v.versionNumber), 0) + 1;
  const now = new Date().toISOString();
  const idMap = new Map<string, string>();
  const clonedNodes = source.nodes.map((n, idx) => {
    const newId = `n-v${nextNum}-${Date.now()}-${idx}`;
    idMap.set(n.id, newId);
    return structuredClone({ ...n, id: newId });
  });
  const clonedTransitions = source.transitions.map((t, idx) => ({
    ...t,
    id: `tr-v${nextNum}-${Date.now()}-${idx}`,
    fromNodeId: idMap.get(t.fromNodeId) ?? t.fromNodeId,
    toNodeId: idMap.get(t.toNodeId) ?? t.toNodeId,
  }));

  const draftVersion: WorkflowVersion = {
    id: `wf-ver-${Date.now()}`,
    definitionId,
    versionNumber: nextNum,
    status: "Draft",
    changeNote: `Tạo bản nháp V${nextNum} từ V${source.versionNumber}.`,
    createdBy,
    createdAt: now,
    nodes: clonedNodes,
    transitions: clonedTransitions,
  };

  return {
    draftVersion,
    state: {
      ...state,
      definitions: state.definitions.map((d) =>
        d.id === definitionId
          ? {
              ...d,
              updatedAt: now,
              versions: [...d.versions, draftVersion],
            }
          : d,
      ),
    },
  };
}

export function saveDraftVersionData(
  state: WorkflowStoreState,
  definitionId: string,
  versionId: string,
  patch: Pick<WorkflowVersion, "nodes" | "transitions" | "changeNote">,
): WorkflowStoreState {
  const now = new Date().toISOString();
  return {
    ...state,
    definitions: state.definitions.map((d) =>
      d.id !== definitionId
        ? d
        : {
            ...d,
            updatedAt: now,
            versions: d.versions.map((v) =>
              v.id === versionId && v.status === "Draft"
                ? {
                    ...v,
                    nodes: patch.nodes,
                    transitions: patch.transitions,
                    changeNote: patch.changeNote,
                  }
                : v,
            ),
          },
    ),
  };
}

export function publishWorkflowVersion(
  state: WorkflowStoreState,
  definitionId: string,
  versionId: string,
  publishedBy = "Phạm Thu Hà",
): WorkflowStoreState {
  const now = new Date().toISOString();
  return {
    ...state,
    definitions: state.definitions.map((d) =>
      d.id !== definitionId
        ? d
        : {
            ...d,
            updatedAt: now,
            versions: d.versions.map((v) => {
              if (v.id === versionId) {
                return {
                  ...v,
                  status: "Published" as const,
                  publishedAt: now,
                  publishedBy,
                };
              }
              if (v.status === "Published") {
                return {
                  ...v,
                  status: "Archived" as const,
                  archivedAt: now,
                };
              }
              return v;
            }),
          },
    ),
  };
}

export function archiveWorkflowVersion(
  state: WorkflowStoreState,
  definitionId: string,
  versionId: string,
): WorkflowStoreState {
  const now = new Date().toISOString();
  return {
    ...state,
    definitions: state.definitions.map((d) =>
      d.id !== definitionId
        ? d
        : {
            ...d,
            updatedAt: now,
            versions: d.versions.map((v) =>
              v.id === versionId
                ? { ...v, status: "Archived" as const, archivedAt: now }
                : v,
            ),
          },
    ),
  };
}
