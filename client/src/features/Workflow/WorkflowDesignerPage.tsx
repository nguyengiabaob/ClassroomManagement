import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CopyPlus,
  Lock,
  Play,
  Rocket,
  Save,
  ShieldCheck,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { WorkflowCanvas, WorkflowNodeIcon } from "./WorkflowCanvas";
import {
  startWorkflowInstance,
  validateWorkflowVersion,
} from "./workflowEngine";
import { WorkflowPropertiesPanel } from "./WorkflowPropertiesPanel";
import {
  cloneVersionToDraft,
  getLatestVersion,
  loadWorkflowState,
  publishWorkflowVersion,
  saveDraftVersionData,
  saveWorkflowState,
} from "./workflowService";
import {
  NODE_CATALOG,
  WORKFLOW_USERS,
  type NodePriority,
  type ValidationIssue,
  type WorkflowNode,
  type WorkflowNodeType,
  type WorkflowStoreState,
  type WorkflowTransition,
  type WorkflowVersion,
} from "./workflowTypes";
import "./workflow.css";

function createDefaultNode(
  type: WorkflowNodeType,
  existingNodes: WorkflowNode[],
  x: number,
  y: number,
  moduleFieldsDefault: string,
): WorkflowNode {
  const count = existingNodes.filter((n) => n.type === type).length + 1;
  const id = `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const prefix =
    type === "SubWorkflow" ? "SUBWF" : type.toUpperCase().slice(0, 6);
  const code = `${prefix}_${count}`;

  const base: WorkflowNode = {
    id,
    code,
    type,
    title:
      type === "Start"
        ? "Bắt đầu"
        : type === "Approval"
          ? `Bước duyệt ${count}`
          : type === "Condition"
            ? `Điều kiện ${count}`
            : type === "Notification"
              ? `Thông báo ${count}`
              : type === "Delay"
                ? `Chờ ${count}`
                : type === "Parallel"
                  ? `Song song ${count}`
                  : type === "SubWorkflow"
                    ? `Quy trình con ${count}`
                    : "Kết thúc",
    x,
    y,
  };

  if (type === "Approval") {
    base.slaHours = 24;
    base.overdueAction = "Remind";
    base.completionAction = "Advance";
    base.assignment = {
      sourceType: "SystemRole",
      value: "Inventory Manager",
      failIfUnresolved: true,
    };
  } else if (type === "Condition") {
    base.condition = {
      combinator: "AND",
      rules: [
        {
          id: `r-${Date.now()}`,
          field: moduleFieldsDefault,
          operator: "GreaterThanOrEqual",
          value: "10000000",
        },
      ],
    };
  } else if (type === "Notification") {
    base.notification = {
      title: "Thông báo cập nhật quy trình",
      message: "Hồ sơ đã chuyển sang bước tiếp theo.",
      recipientType: "Requester",
    };
  } else if (type === "Delay") {
    base.delay = { mode: "hours", amount: 2 };
  } else if (type === "End") {
    base.endOutcome = "Approved";
  }

  return base;
}

export interface WorkflowDesignerPageProps {
  workflowId?: string;
  onBack?: () => void;
  store?: WorkflowStoreState;
  onStoreChange?: (next: WorkflowStoreState) => void;
  embedded?: boolean;
}

export function WorkflowDesignerPage({
  workflowId: workflowIdProp,
  onBack,
  store: controlledStore,
  onStoreChange,
  embedded = false,
}: WorkflowDesignerPageProps = {}) {
  const { workflowId: routeWorkflowId } = useParams();
  const navigate = useNavigate();
  const workflowId = workflowIdProp ?? routeWorkflowId;

  const [internalStore, setInternalStore] = useState<WorkflowStoreState>(() =>
    loadWorkflowState(),
  );
  const store = controlledStore ?? internalStore;
  const definition = store.definitions.find((d) => d.id === workflowId);

  const [selectedVersionId, setSelectedVersionId] = useState<string>(() => {
    if (!definition) return "";
    return (
      definition.versions.find((v) => v.status === "Draft")?.id ??
      getLatestVersion(definition).id
    );
  });

  const activeVersion: WorkflowVersion | undefined = useMemo(() => {
    if (!definition) return undefined;
    return (
      definition.versions.find((v) => v.id === selectedVersionId) ??
      getLatestVersion(definition)
    );
  }, [definition, selectedVersionId]);

  const [draftNodes, setDraftNodes] = useState<WorkflowNode[] | null>(null);
  const [draftEdges, setDraftEdges] = useState<WorkflowTransition[] | null>(null);
  const [draftNote, setDraftNote] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [connectingFromId, setConnectingFromId] = useState<string | null>(null);
  const [mobilePanel, setMobilePanel] = useState<"library" | "canvas" | "props">("canvas");
  const [showIssues, setShowIssues] = useState(false);

  // Simulator dialog
  const [simOpen, setSimOpen] = useState(false);
  const [simRef, setSimRef] = useState("MR-TEST-001");
  const [simTitle, setSimTitle] = useState("Đề xuất thép thử nghiệm");
  const [simAmount, setSimAmount] = useState("120000000");
  const [simProject, setSimProject] = useState("PRJ-SKY");
  const [simRequester, setSimRequester] = useState("12");

  const nodes = draftNodes ?? activeVersion?.nodes ?? [];
  const transitions = draftEdges ?? activeVersion?.transitions ?? [];
  const changeNote = draftNote ?? activeVersion?.changeNote ?? "";
  const isDirty = draftNodes !== null || draftEdges !== null || draftNote !== null;
  const readOnly = activeVersion?.status !== "Draft";

  const workingVersion: WorkflowVersion | null = useMemo(
    () =>
      activeVersion
        ? {
            ...activeVersion,
            nodes: draftNodes ?? activeVersion.nodes,
            transitions: draftEdges ?? activeVersion.transitions,
            changeNote: draftNote ?? activeVersion.changeNote,
          }
        : null,
    [activeVersion, draftNodes, draftEdges, draftNote],
  );

  const issues = useMemo(() => {
    if (!workingVersion || !definition) return [];
    return validateWorkflowVersion(workingVersion, definition.module, store.definitions);
  }, [workingVersion, definition, store.definitions]);

  const errorCount = issues.filter((i) => i.severity === "error").length;

  const persist = (next: WorkflowStoreState) => {
    saveWorkflowState(next);
    if (onStoreChange) {
      onStoreChange(next);
    } else {
      setInternalStore(next);
    }
  };

  const switchVersion = (verId: string) => {
    setSelectedVersionId(verId);
    setDraftNodes(null);
    setDraftEdges(null);
    setDraftNote(null);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setConnectingFromId(null);
  };

  if (!definition || !activeVersion || !workingVersion) {
    return (
      <div className={`wf-root ${embedded ? "is-embedded" : ""}`}>
        <div className="wf-sheet p-10 text-center">
          <h2 className="text-lg font-bold text-[#111111]">
            Không tìm thấy quy trình Workflow
          </h2>
          <p className="mt-2 text-sm text-[#64748b]">
            Mã quy trình không tồn tại hoặc đã bị gỡ khỏi kho dữ liệu cục bộ.
          </p>
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="wf-btn wf-btn-action mt-5"
            >
              <ArrowLeft size={15} />
              Quay lại danh sách cài đặt
            </button>
          ) : (
            <Link to="/workflows" className="wf-btn wf-btn-action mt-5">
              <ArrowLeft size={15} />
              Quay lại danh sách quy trình
            </Link>
          )}
        </div>
      </div>
    );
  }

  const defaultField =
    definition.module === "Inventory"
      ? "Request.TotalAmount"
      : definition.module === "HR"
        ? "Leave.Days"
        : definition.module === "Finance"
          ? "Finance.PaymentAmount"
          : definition.module === "Project"
            ? "Project.Budget"
            : definition.module === "Document"
              ? "Document.SecurityLevel"
              : "Task.EstimatedHours";

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedEdge = transitions.find((e) => e.id === selectedEdgeId) ?? null;

  const handleAddNode = (type: WorkflowNodeType, x?: number, y?: number) => {
    if (readOnly) {
      toast.info("Bản Published/Archived đang khóa. Hãy tạo Version mới để chỉnh sửa.");
      return;
    }
    if (type === "Start" && nodes.some((n) => n.type === "Start")) {
      toast.warning("Mỗi quy trình chỉ được có đúng 1 node Start.");
      return;
    }
    const nx = x ?? 160 + (nodes.length % 4) * 224;
    const ny = y ?? 96 + Math.floor(nodes.length / 4) * 128;
    const nextNode = createDefaultNode(type, nodes, nx, ny, defaultField);
    setDraftNodes([...nodes, nextNode]);
    setSelectedNodeId(nextNode.id);
    setSelectedEdgeId(null);
    setMobilePanel("canvas");
  };

  const handleMoveNode = (nodeId: string, x: number, y: number) => {
    if (readOnly) return;
    setDraftNodes((prev) =>
      (prev ?? activeVersion.nodes).map((n) =>
        n.id === nodeId ? { ...n, x, y } : n,
      ),
    );
  };

  const handleUpdateNode = (
    nodeId: string,
    updater: (node: WorkflowNode) => WorkflowNode,
  ) => {
    if (readOnly) return;
    setDraftNodes((prev) =>
      (prev ?? activeVersion.nodes).map((n) => (n.id === nodeId ? updater(n) : n)),
    );
  };

  const handleDeleteNode = (nodeId: string) => {
    if (readOnly) return;
    setDraftNodes(nodes.filter((n) => n.id !== nodeId));
    setDraftEdges(
      transitions.filter((e) => e.fromNodeId !== nodeId && e.toNodeId !== nodeId),
    );
    setSelectedNodeId(null);
  };

  const handleCompleteConnect = (toNodeId: string) => {
    if (!connectingFromId || readOnly) return;
    const source = nodes.find((n) => n.id === connectingFromId);
    const target = nodes.find((n) => n.id === toNodeId);
    if (!source || !target || source.id === target.id) {
      setConnectingFromId(null);
      return;
    }
    if (target.type === "Start") {
      toast.warning("Không thể nối đường chuyển tiếp ngược vào node Start.");
      setConnectingFromId(null);
      return;
    }
    const exists = transitions.some(
      (e) => e.fromNodeId === source.id && e.toNodeId === target.id,
    );
    if (exists) {
      toast.info("Đường nối này đã tồn tại.");
      setConnectingFromId(null);
      return;
    }
    const existingFromSource = transitions.filter((e) => e.fromNodeId === source.id);
    const branchType =
      source.type === "Condition"
        ? existingFromSource.some((e) => e.branchType === "true")
          ? "false"
          : "true"
        : source.type === "Parallel"
          ? "parallel"
          : "default";
    const edge: WorkflowTransition = {
      id: `tr-${Date.now()}`,
      fromNodeId: source.id,
      toNodeId: target.id,
      label:
        branchType === "true"
          ? "TRUE"
          : branchType === "false"
            ? "FALSE"
            : "",
      branchType,
    };
    setDraftEdges([...transitions, edge]);
    setConnectingFromId(null);
    setSelectedNodeId(null);
    setSelectedEdgeId(edge.id);
  };

  const handleUpdateEdge = (
    edgeId: string,
    patch: Partial<Pick<WorkflowTransition, "label" | "branchType" | "toNodeId">>,
  ) => {
    if (readOnly) return;
    setDraftEdges((prev) =>
      (prev ?? activeVersion.transitions).map((e) =>
        e.id === edgeId ? { ...e, ...patch } : e,
      ),
    );
  };

  const handleDeleteEdge = (edgeId: string) => {
    if (readOnly) return;
    setDraftEdges(transitions.filter((e) => e.id !== edgeId));
    setSelectedEdgeId(null);
  };

  const handleSaveDraft = () => {
    if (readOnly) return;
    const next = saveDraftVersionData(store, definition.id, activeVersion.id, {
      nodes,
      transitions,
      changeNote,
    });
    persist(next);
    setDraftNodes(null);
    setDraftEdges(null);
    setDraftNote(null);
    toast.success(`Đã lưu bản nháp V${activeVersion.versionNumber}.`);
  };

  const handleValidate = () => {
    setShowIssues(true);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setMobilePanel("props");
    if (errorCount > 0) {
      toast.error(`Phát hiện ${errorCount} lỗi cấu hình cần xử lý trước khi Publish.`);
    } else if (issues.length > 0) {
      toast.warning(`Hợp lệ, có ${issues.length} cảnh báo cần lưu ý.`);
    } else {
      toast.success("Validation thành công! Sơ đồ sẵn sàng phát hành.");
    }
  };

  const handlePublish = () => {
    if (readOnly) return;
    if (errorCount > 0) {
      setShowIssues(true);
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      setMobilePanel("props");
      toast.error(`Chưa thể phát hành: còn ${errorCount} lỗi Validation.`);
      return;
    }
    const saved = saveDraftVersionData(store, definition.id, activeVersion.id, {
      nodes,
      transitions,
      changeNote,
    });
    const published = publishWorkflowVersion(saved, definition.id, activeVersion.id);
    persist(published);
    setDraftNodes(null);
    setDraftEdges(null);
    setDraftNote(null);
    toast.success(
      `Đã phát hành V${activeVersion.versionNumber}. Các instance cũ vẫn chạy đúng phiên bản đã khóa.`,
    );
  };

  const handleCloneDraft = () => {
    const res = cloneVersionToDraft(store, definition.id, activeVersion.id);
    if (!res.draftVersion) return;
    persist(res.state);
    switchVersion(res.draftVersion.id);
    toast.success(`Đang mở bản nháp V${res.draftVersion.versionNumber}.`);
  };

  const handleFocusIssue = (issue: ValidationIssue) => {
    if (issue.nodeId) {
      setSelectedNodeId(issue.nodeId);
      setSelectedEdgeId(null);
      setMobilePanel("props");
    } else if (issue.edgeId) {
      setSelectedEdgeId(issue.edgeId);
      setSelectedNodeId(null);
      setMobilePanel("props");
    }
  };

  const handleRunSimulation = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(simAmount.replace(/[^\d]/g, "")) || 0;
    const payload: Record<string, string | number | boolean> =
      definition.module === "Inventory"
        ? {
            "Request.TotalAmount": numericAmount,
            "Request.ProjectCode": simProject,
            "Request.Category": "Thép xây dựng",
          }
        : definition.module === "HR"
          ? { "Leave.Days": numericAmount }
          : definition.module === "Finance"
            ? { "Finance.PaymentAmount": numericAmount }
            : { "Project.Budget": numericAmount, "Document.SecurityLevel": "Internal" };

    const res = startWorkflowInstance(store, {
      definitionId: definition.id,
      businessRef: simRef,
      businessTitle: simTitle,
      requesterId: simRequester,
      projectCode: simProject,
      payload,
    });
    if (res.error || !res.instance) {
      toast.error(res.error || "Không thể khởi chạy.");
      return;
    }
    persist(res.state);
    setSimOpen(false);
    if (res.instance.status === "ConfigError") {
      toast.error(`Instance ${res.instance.code} báo ConfigError: ${res.instance.errorMessage}`);
    } else {
      toast.success(`Đã chạy thử ${res.instance.code} (khóa V${res.instance.versionNumber}).`);
    }
    if (!embedded) {
      navigate("/workflows");
    }
  };

  const statusPillClass =
    activeVersion.status === "Published"
      ? "is-published"
      : activeVersion.status === "Archived"
        ? "is-archived"
        : activeVersion.status === "Validating"
          ? "is-validating"
          : "is-draft";

  const hasPublished = definition.versions.some((v) => v.status === "Published");
  const priorities: NodePriority[] = ["P0", "P1", "P2"];

  return (
    <div className={`wf-root ${embedded ? "is-embedded" : ""}`}>
      <div className={`wfd-shell ${embedded ? "is-embedded" : ""}`}>
        {/* Top Toolbar */}
        <header className="wfd-topbar">
          <div className="wfd-topbar-left">
            {onBack ? (
              <button
                type="button"
                className="wf-btn wf-btn-sm"
                onClick={onBack}
              >
                <ArrowLeft size={14} />
                <span>Danh sách cài đặt</span>
              </button>
            ) : (
              <Link to="/workflows" className="wf-btn wf-btn-sm">
                <ArrowLeft size={14} />
                Danh sách
              </Link>
            )}
            <div className="min-w-0">
              {embedded ? (
                <h2 className="wfd-topbar-title">{definition.name}</h2>
              ) : (
                <h1 className="wfd-topbar-title">{definition.name}</h1>
              )}
              <div className="wfd-topbar-meta">
                <span className="wf-code">{definition.code}</span>
                <span className="wf-pill is-module">{definition.module}</span>
                <span className={`wf-pill ${statusPillClass}`}>
                  V{activeVersion.versionNumber} · {activeVersion.status}
                </span>
                {isDirty && (
                  <span className="text-xs font-semibold text-[#b45309]">
                    • Chưa lưu
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="wf-actions">
            <Select
              value={activeVersion.id}
              onValueChange={(val) => val && switchVersion(val)}
            >
              <SelectTrigger size="sm" className="w-[152px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[...definition.versions]
                  .sort((a, b) => b.versionNumber - a.versionNumber)
                  .map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      V{v.versionNumber} · {v.status}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>

            <button
              type="button"
              className="wf-btn wf-btn-sm"
              onClick={handleValidate}
            >
              {errorCount > 0 ? (
                <AlertCircle size={14} className="text-[#dc2626]" />
              ) : (
                <CheckCircle2 size={14} className="text-[#1e7b4f]" />
              )}
              <span>Kiểm tra ({showIssues ? issues.length : errorCount})</span>
            </button>

            <button
              type="button"
              disabled={!hasPublished}
              title={
                hasPublished
                  ? "Chạy thử trên phiên bản Published"
                  : "Cần ít nhất 1 phiên bản Published"
              }
              className="wf-btn wf-btn-sm"
              onClick={() => setSimOpen(true)}
            >
              <Play size={13} />
              <span>Chạy thử</span>
            </button>

            {readOnly ? (
              <button
                type="button"
                className="wf-btn wf-btn-sm wf-btn-action"
                onClick={handleCloneDraft}
              >
                <CopyPlus size={14} />
                <span>Tạo Version mới (Draft)</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="wf-btn wf-btn-sm wf-btn-action"
                  onClick={handleSaveDraft}
                >
                  <Save size={14} />
                  <span>Lưu nháp</span>
                </button>
                <button
                  type="button"
                  className="wf-btn wf-btn-sm wf-btn-action"
                  onClick={handlePublish}
                >
                  <Rocket size={14} />
                  <span>Phát hành</span>
                </button>
              </>
            )}
          </div>
        </header>

        {readOnly && (
          <div className="wfd-lock-banner">
            <span className="inline-flex items-center gap-2">
              <Lock size={14} />
              Phiên bản <strong>V{activeVersion.versionNumber} ({activeVersion.status})</strong>{" "}
              là bất biến để bảo vệ các instance đang chạy. Muốn thay đổi, hãy tạo bản Draft mới.
            </span>
          </div>
        )}

        {/* Mobile/Tablet Panel Switcher */}
        <div className="wfd-mobile-tabs" role="tablist">
          {(
            [
              ["library", "Thành phần"],
              ["canvas", "Sơ đồ"],
              ["props", `Cấu hình${errorCount ? ` (${errorCount})` : ""}`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mobilePanel === id}
              className={`wf-tab ${mobilePanel === id ? "is-active" : ""}`}
              onClick={() => setMobilePanel(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 3-Panel Studio */}
        <div className="wfd-body" data-panel={mobilePanel}>
          {/* A. Node Library */}
          <aside className="wfd-library" aria-label="Thư viện Node">
            <div>
              <h3 className="wfd-panel-heading">Node Library</h3>
              <p className="mt-1 text-[11.5px] text-[#64748b]">
                Kéo vào canvas hoặc nhấn để thêm.
              </p>
            </div>

            {priorities.map((priority) => (
              <div key={priority}>
                <div className="wfd-group-label">
                  <span>
                    {priority === "P0"
                      ? "Cốt lõi"
                      : priority === "P1"
                        ? "Mở rộng"
                        : "Nâng cao"}
                  </span>
                  <span className="wf-pill is-module h-4 px-1.5 text-[10px]">
                    {priority}
                  </span>
                </div>
                <div className="wfd-node-list">
                  {NODE_CATALOG.filter((n) => n.priority === priority).map((item) => (
                    <button
                      key={item.type}
                      type="button"
                      disabled={readOnly}
                      draggable={!readOnly}
                      onDragStart={(e) => {
                        e.dataTransfer.setData("application/x-wf-node-type", item.type);
                        e.dataTransfer.effectAllowed = "copy";
                      }}
                      onClick={() => handleAddNode(item.type)}
                      className="wfd-palette-item"
                    >
                      <span
                        className="wfd-palette-icon"
                        style={{
                          backgroundColor: item.softBg,
                          borderColor: item.borderColor,
                          color: item.accentColor,
                        }}
                      >
                        <WorkflowNodeIcon type={item.type} size={14} />
                      </span>
                      <span className="min-w-0">
                        <span className="wfd-palette-name">{item.label}</span>
                        <span className="wfd-palette-desc">{item.shortDesc}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}

            <div className="wfd-security-note">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#111111]">
                <ShieldCheck size={14} className="text-[#1e7b4f]" />
                Giới hạn an toàn
              </div>
              Không hỗ trợ node gửi Email tùy ý, gọi HTTP API, SQL hay thực thi
              JavaScript do Admin nhập ở phiên bản đầu.
            </div>
          </aside>

          {/* B. Interactive Workflow Canvas */}
          <WorkflowCanvas
            nodes={nodes}
            transitions={transitions}
            selectedNodeId={selectedNodeId}
            selectedEdgeId={selectedEdgeId}
            connectingFromId={connectingFromId}
            readOnly={readOnly}
            issues={issues}
            onSelectNode={(id) => {
              setSelectedNodeId(id);
              if (id) {
                setSelectedEdgeId(null);
                setMobilePanel("props");
              }
            }}
            onSelectEdge={(id) => {
              setSelectedEdgeId(id);
              if (id) {
                setSelectedNodeId(null);
                setMobilePanel("props");
              }
            }}
            onMoveNode={handleMoveNode}
            onDropNewNode={handleAddNode}
            onStartConnect={(id) => setConnectingFromId(id)}
            onCompleteConnect={handleCompleteConnect}
            onCancelConnect={() => setConnectingFromId(null)}
          />

          {/* C. Properties Panel */}
          <WorkflowPropertiesPanel
            definition={definition}
            version={workingVersion}
            allDefinitions={store.definitions}
            selectedNode={selectedNode}
            selectedEdge={selectedEdge}
            issues={issues}
            readOnly={readOnly}
            onUpdateNode={handleUpdateNode}
            onDeleteNode={handleDeleteNode}
            onUpdateEdge={handleUpdateEdge}
            onDeleteEdge={handleDeleteEdge}
            onUpdateChangeNote={(note) => setDraftNote(note)}
            onFocusIssue={handleFocusIssue}
          />
        </div>
      </div>

      {/* Simulate Instance Dialog */}
      <Dialog open={simOpen} onOpenChange={setSimOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Chạy thử quy trình ({definition.code})</DialogTitle>
            <DialogDescription>
              Runtime luôn chạy trên phiên bản Published và khóa VersionId cho
              instance mới. Thử đổi mã dự án sang <code>PRJ-UNKNOWN</code> để kiểm
              tra cảnh báo <strong>ConfigError</strong>.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRunSimulation}>
            <DialogBody className="grid gap-3">
              <div className="wfd-field">
                <label className="wfd-label" htmlFor="sim-ref">
                  Mã hồ sơ nghiệp vụ
                </label>
                <Input
                  id="sim-ref"
                  value={simRef}
                  onChange={(e) => setSimRef(e.target.value)}
                  required
                />
              </div>
              <div className="wfd-field">
                <label className="wfd-label" htmlFor="sim-title">
                  Tiêu đề đề xuất
                </label>
                <Input
                  id="sim-title"
                  value={simTitle}
                  onChange={(e) => setSimTitle(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="wfd-field">
                  <label className="wfd-label" htmlFor="sim-amount">
                    {definition.module === "HR" ? "Số ngày nghỉ" : "Giá trị (VND)"}
                  </label>
                  <Input
                    id="sim-amount"
                    value={simAmount}
                    onChange={(e) => setSimAmount(e.target.value)}
                  />
                </div>
                <div className="wfd-field">
                  <label className="wfd-label" htmlFor="sim-project">
                    Mã dự án
                  </label>
                  <Input
                    id="sim-project"
                    value={simProject}
                    onChange={(e) => setSimProject(e.target.value)}
                  />
                </div>
              </div>
              <div className="wfd-field">
                <label className="wfd-label">Người đề xuất</label>
                <Select
                  value={simRequester}
                  onValueChange={(val) => val && setSimRequester(val)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WORKFLOW_USERS.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.name} · {u.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSimOpen(false)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                className="bg-[var(--action)] font-semibold text-white hover:bg-[var(--action-hover)]"
              >
                <Play size={14} className="mr-1.5" />
                Khởi chạy
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default WorkflowDesignerPage;
