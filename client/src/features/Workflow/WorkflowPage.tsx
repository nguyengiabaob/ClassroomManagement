import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Clock,
  CopyPlus,
  Eye,
  GitBranch,
  PencilRuler,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings,
  XCircle,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { UserBadge } from "@/components/ui/user-badge";
import { WorkflowDesignerPage } from "./WorkflowDesignerPage";
import { WorkflowInstanceDetailSheet } from "./WorkflowInstanceDetailSheet";
import {
  formatDateTimeVi,
  processTaskDecision,
  startWorkflowInstance,
} from "./workflowEngine";
import {
  archiveWorkflowVersion,
  cloneVersionToDraft,
  createWorkflowDefinition,
  getLatestVersion,
  getPublishedVersion,
  loadWorkflowState,
  resetWorkflowState,
  saveWorkflowState,
} from "./workflowService";
import {
  MODULE_OPTIONS,
  WORKFLOW_USERS,
  type InstanceStatus,
  type WorkflowDefinition,
  type WorkflowInstance,
  type WorkflowModule,
  type WorkflowStoreState,
  type WorkflowTask,
} from "./workflowTypes";
import "./workflow.css";

type WorkflowQueueTab = "pending" | "processed" | "tracking" | "cancelled";

function isInstanceOverdue(
  inst: WorkflowInstance,
  tasks: WorkflowTask[],
  nowMs: number,
): boolean {
  return tasks.some((t) => {
    if (t.instanceId !== inst.id) return false;
    const dueMs = new Date(t.dueAt).getTime();
    if (Number.isNaN(dueMs)) return false;
    if (t.status === "Pending") return nowMs > dueMs;
    if (t.decidedAt) return new Date(t.decidedAt).getTime() > dueMs;
    return false;
  });
}

function getInstancesForTab(
  tab: WorkflowQueueTab,
  instances: WorkflowInstance[],
  tasks: WorkflowTask[],
): WorkflowInstance[] {
  const pendingInstIds = new Set(
    tasks.filter((t) => t.status === "Pending").map((t) => t.instanceId),
  );
  switch (tab) {
    case "pending":
      return instances.filter(
        (i) =>
          pendingInstIds.has(i.id) ||
          i.status === "ConfigError" ||
          i.status === "Returned",
      );
    case "processed":
      return instances.filter((i) => i.status === "Completed");
    case "tracking":
      return instances.filter((i) => i.status === "Running");
    case "cancelled":
      return instances.filter((i) => i.status === "Rejected");
  }
}

function getModulePillClass(module: WorkflowModule) {
  switch (module) {
    case "Inventory":
      return "is-mod-inventory";
    case "Document":
      return "is-mod-document";
    case "Project":
      return "is-mod-project";
    case "Finance":
      return "is-mod-finance";
    case "HR":
      return "is-mod-hr";
    case "Work":
      return "is-mod-work";
  }
}

function getInstancePillClass(status: InstanceStatus) {
  switch (status) {
    case "Completed":
      return "is-completed";
    case "Running":
      return "is-running";
    case "ConfigError":
    case "Rejected":
      return "is-error";
    case "Returned":
      return "is-returned";
  }
}

export function WorkflowPage() {
  const [store, setStore] = useState<WorkflowStoreState>(() => loadWorkflowState());
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Main page queue tabs & filters (running workflow instances)
  const [activeQueueTab, setActiveQueueTab] = useState<WorkflowQueueTab>("pending");
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [instanceSearch, setInstanceSearch] = useState("");
  const [instanceModuleFilter, setInstanceModuleFilter] = useState<string>("all");
  const [selectedInstanceId, setSelectedInstanceId] = useState<string | null>(null);

  // Settings modal (workflow setting definitions & embedded Designer)
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [designerWorkflowId, setDesignerWorkflowId] = useState<string | null>(null);
  const [settingsSearch, setSettingsSearch] = useState("");
  const [settingsModuleFilter, setSettingsModuleFilter] = useState<string>("all");

  // Create definition dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [newCode, setNewCode] = useState("WF-EXPENSE-CLAIM");
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newModule, setNewModule] = useState<WorkflowModule>("Finance");

  // Start / Simulate workflow instance dialog
  const [simDef, setSimDef] = useState<WorkflowDefinition | null>(null);
  const [simRef, setSimRef] = useState("MR-2026-0499");
  const [simTitle, setSimTitle] = useState("Đề xuất thép & phụ kiện tầng 9");
  const [simAmount, setSimAmount] = useState("45000000");
  const [simProject, setSimProject] = useState("PRJ-SKY");
  const [simRequester, setSimRequester] = useState("12");

  const persist = (next: WorkflowStoreState) => {
    saveWorkflowState(next);
    setStore(next);
    setNowMs(Date.now());
  };

  const publishedDefs = useMemo(
    () => store.definitions.filter((d) => Boolean(getPublishedVersion(d))),
    [store.definitions],
  );

  const queueBuckets = useMemo(() => {
    const buildBucket = (tab: WorkflowQueueTab) => {
      const items = getInstancesForTab(tab, store.instances, store.tasks);
      const overdueCount = items.filter((inst) =>
        isInstanceOverdue(inst, store.tasks, nowMs),
      ).length;
      return { items, overdueCount };
    };
    return {
      pending: buildBucket("pending"),
      processed: buildBucket("processed"),
      tracking: buildBucket("tracking"),
      cancelled: buildBucket("cancelled"),
    };
  }, [store.instances, store.tasks, nowMs]);

  const activeBucket = queueBuckets[activeQueueTab];
  const supportsOverdue = activeQueueTab !== "cancelled";

  const filteredInstances = useMemo(() => {
    const q = instanceSearch.trim().toLowerCase();
    return activeBucket.items.filter((inst) => {
      if (
        supportsOverdue &&
        onlyOverdue &&
        !isInstanceOverdue(inst, store.tasks, nowMs)
      ) {
        return false;
      }
      if (instanceModuleFilter !== "all" && inst.module !== instanceModuleFilter) {
        return false;
      }
      if (!q) return true;
      return (
        inst.code.toLowerCase().includes(q) ||
        inst.businessRef.toLowerCase().includes(q) ||
        inst.businessTitle.toLowerCase().includes(q) ||
        inst.definitionCode.toLowerCase().includes(q) ||
        inst.definitionName.toLowerCase().includes(q) ||
        inst.requesterName.toLowerCase().includes(q)
      );
    });
  }, [
    activeBucket.items,
    supportsOverdue,
    onlyOverdue,
    store.tasks,
    nowMs,
    instanceSearch,
    instanceModuleFilter,
  ]);

  const selectQueueTab = (tab: WorkflowQueueTab) => {
    setActiveQueueTab(tab);
    if (tab === "cancelled") {
      setOnlyOverdue(false);
    }
  };

  const filteredSettingsDefs = useMemo(() => {
    const q = settingsSearch.trim().toLowerCase();
    return store.definitions.filter((d) => {
      if (settingsModuleFilter !== "all" && d.module !== settingsModuleFilter) {
        return false;
      }
      if (!q) return true;
      return (
        d.code.toLowerCase().includes(q) ||
        d.name.toLowerCase().includes(q) ||
        d.module.toLowerCase().includes(q)
      );
    });
  }, [store.definitions, settingsSearch, settingsModuleFilter]);

  const selectedInstance: WorkflowInstance | null =
    store.instances.find((i) => i.id === selectedInstanceId) ?? null;

  const openSimulation = (def: WorkflowDefinition) => {
    setSimDef(def);
    setSimRef(`${def.module.slice(0, 3).toUpperCase()}-2026-0501`);
    setSimTitle(`Thử nghiệm ${def.name}`);
    setSimAmount(def.module === "HR" ? "4" : "45000000");
  };

  const handleCreateDefinition = (e: FormEvent) => {
    e.preventDefault();
    if (!newCode.trim() || !newName.trim()) {
      toast.error("Vui lòng nhập đầy đủ mã và tên quy trình.");
      return;
    }
    const res = createWorkflowDefinition(store, {
      code: newCode,
      name: newName,
      description: newDesc,
      module: newModule,
      ownerName: "Admin",
    });
    persist(res.state);
    setCreateOpen(false);
    setNewName("");
    setNewDesc("");
    setDesignerWorkflowId(res.definition.id);
    setSettingsOpen(true);
    toast.success(`Đã tạo ${res.definition.code} (V1 Draft).`);
  };

  const handleCloneToDraft = (def: WorkflowDefinition) => {
    const source = getPublishedVersion(def) ?? getLatestVersion(def);
    const res = cloneVersionToDraft(store, def.id, source.id);
    if (!res.draftVersion) return;
    persist(res.state);
    setDesignerWorkflowId(def.id);
    setSettingsOpen(true);
    toast.success(`Mở bản nháp V${res.draftVersion.versionNumber} của ${def.code}.`);
  };

  const handleArchivePublished = (def: WorkflowDefinition) => {
    const pub = getPublishedVersion(def);
    if (!pub) return;
    const next = archiveWorkflowVersion(store, def.id, pub.id);
    persist(next);
    toast.success(`Đã lưu trữ ${def.code} V${pub.versionNumber}.`);
  };

  const handleRunSim = (e: FormEvent) => {
    e.preventDefault();
    if (!simDef) return;
    const num = Number(simAmount.replace(/[^\d]/g, "")) || 0;
    const payload: Record<string, string | number | boolean> =
      simDef.module === "Inventory"
        ? {
            "Request.TotalAmount": num,
            "Request.ProjectCode": simProject,
            "Request.Category": "Vật tư thi công",
          }
        : simDef.module === "HR"
          ? { "Leave.Days": num }
          : simDef.module === "Finance"
            ? { "Finance.PaymentAmount": num }
            : { "Project.Budget": num, "Document.SecurityLevel": "Internal" };
    const res = startWorkflowInstance(store, {
      definitionId: simDef.id,
      businessRef: simRef,
      businessTitle: simTitle,
      requesterId: simRequester,
      projectCode: simProject,
      payload,
    });
    if (res.error || !res.instance) {
      toast.error(res.error || "Không thể khởi chạy quy trình.");
      return;
    }
    persist(res.state);
    setSimDef(null);
    if (res.instance.status === "ConfigError") {
      toast.error(`ConfigError: ${res.instance.errorMessage}`);
    } else {
      toast.success(`Đã khởi chạy ${res.instance.code} (khóa V${res.instance.versionNumber}).`);
    }
  };

  const handleTaskDecision = (
    taskId: string,
    decision: "Approved" | "Rejected" | "Returned",
    note: string,
    actorName: string,
  ) => {
    const res = processTaskDecision(store, taskId, decision, note, actorName);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    persist(res.state);
    toast.success(`Đã ghi nhận ${decision}.`);
  };

  const handleOpenDesignerFromDetail = (definitionId: string) => {
    setSelectedInstanceId(null);
    setDesignerWorkflowId(definitionId);
    setSettingsOpen(true);
  };

  const handleResetDemo = () => {
    const seed = resetWorkflowState();
    setStore(seed);
    setNowMs(Date.now());
    setSelectedInstanceId(null);
    toast.success("Đã khôi phục dữ liệu mẫu Workflow.");
  };

  return (
    <div className="wf-root">
      <div className="wf-sheet">
        {/* Header */}
        <header className="wf-header">
          <div className="wf-title-row">
            <span className="wf-title-mark" aria-hidden="true">
              <GitBranch size={17} />
            </span>
            <div>
              <h1 className="wf-title">Workflow Engine &amp; Designer</h1>
              <p className="wf-subtitle">
                Danh sách các quy trình đang chạy theo luồng đã thiết lập trong
                Cài đặt. Nhấn vào từng dòng để xem chi tiết thực thi.
              </p>
            </div>
          </div>
          <div className="wf-actions">
            <button
              type="button"
              className="wf-btn"
              onClick={() => setSettingsOpen(true)}
            >
              <Settings size={14} />
              <span>Cài đặt</span>
              <span className="wf-tab-count">{store.definitions.length}</span>
            </button>
            <button
              type="button"
              className="wf-btn"
              onClick={handleResetDemo}
            >
              <RotateCcw size={14} />
              <span>Dữ liệu mẫu</span>
            </button>
            <button
              type="button"
              disabled={publishedDefs.length === 0}
              title={
                publishedDefs.length === 0
                  ? "Chưa có quy trình Published trong Cài đặt"
                  : "Khởi chạy một hồ sơ theo luồng đã tạo"
              }
              className="wf-btn wf-btn-action"
              onClick={() => publishedDefs[0] && openSimulation(publishedDefs[0])}
            >
              <Play size={14} />
              <span>Khởi chạy quy trình</span>
            </button>
          </div>
        </header>

        {/* Queue Tab Strip */}
        <div
          className="wf-kpi-strip"
          role="tablist"
          aria-label="Phân loại quy trình"
        >
          {(
            [
              {
                id: "pending" as const,
                label: "Cần xử lý",
                icon: ClipboardList,
                showOverdue: true,
              },
              {
                id: "processed" as const,
                label: "Đã xử lý",
                icon: CheckCircle2,
                showOverdue: true,
              },
              {
                id: "tracking" as const,
                label: "Theo dõi",
                icon: Eye,
                showOverdue: true,
              },
              {
                id: "cancelled" as const,
                label: "Hủy",
                icon: XCircle,
                showOverdue: false,
              },
            ]
          ).map(({ id, label, icon: TabIcon, showOverdue }) => {
            const bucket = queueBuckets[id];
            const isActive = activeQueueTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                data-tone={id}
                aria-selected={isActive}
                className={`wf-kpi-cell wf-kpi-tab ${isActive ? "is-active" : ""}`}
                onClick={() => selectQueueTab(id)}
              >
                <span className="wf-kpi-tab-head">
                  <span className="wf-kpi-label">{label}</span>
                  <span className="wf-kpi-tab-icon" aria-hidden="true">
                    <TabIcon size={14} />
                  </span>
                </span>
                <span className="wf-kpi-value">{bucket.items.length}</span>
                {showOverdue ? (
                  <span
                    className={`wf-kpi-overdue ${
                      bucket.overdueCount > 0 ? "has-overdue" : ""
                    }`}
                  >
                    <Clock size={12} />
                    <span>Trễ hạn: {bucket.overdueCount}</span>
                  </span>
                ) : (
                  <span className="wf-kpi-note">Đã từ chối / hủy bỏ</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Main view: Workflow instances filtered by queue tab */}
        <div>
          <div className="wf-toolbar">
            <div className="wf-search-wrap">
              <Search size={15} />
              <Input
                value={instanceSearch}
                onChange={(e) => setInstanceSearch(e.target.value)}
                placeholder="Tìm mã instance, hồ sơ, quy trình, người tạo..."
                className="h-9 pl-9 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {supportsOverdue && (
                <button
                  type="button"
                  aria-pressed={onlyOverdue}
                  className={`wf-btn wf-btn-sm ${
                    onlyOverdue ? "wf-btn-danger" : ""
                  }`}
                  onClick={() => setOnlyOverdue((prev) => !prev)}
                >
                  <Clock size={13} />
                  <span>Trễ hạn</span>
                  <span
                    className={`wf-tab-count ${
                      activeBucket.overdueCount > 0 ? "has-overdue" : ""
                    }`}
                  >
                    {activeBucket.overdueCount}
                  </span>
                </button>
              )}
              <Select
                value={instanceModuleFilter}
                onValueChange={(val) => val && setInstanceModuleFilter(val)}
              >
                <SelectTrigger size="sm" className="w-[175px]">
                  <SelectValue placeholder="Tất cả module" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả module</SelectItem>
                  {MODULE_OPTIONS.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {filteredInstances.length === 0 ? (
            <div className="wf-empty">
              {store.instances.length === 0 ? (
                <div className="flex flex-col items-center gap-3">
                  <span>Chưa có quy trình nào đang chạy.</span>
                  <button
                    type="button"
                    className="wf-btn wf-btn-sm wf-btn-brand"
                    onClick={() =>
                      publishedDefs[0]
                        ? openSimulation(publishedDefs[0])
                        : setSettingsOpen(true)
                    }
                  >
                    {publishedDefs[0] ? (
                      <>
                        <Play size={13} />
                        <span>Khởi chạy quy trình đầu tiên</span>
                      </>
                    ) : (
                      <>
                        <Settings size={13} />
                        <span>Mở Cài đặt để tạo quy trình</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                "Không có quy trình đang chạy nào khớp bộ lọc hiện tại."
              )}
            </div>
          ) : (
            <div className="wf-table-wrap">
              <table className="wf-table">
                <thead>
                  <tr>
                    <th>Instance &amp; Hồ sơ</th>
                    <th>Quy trình (Khóa Version)</th>
                    <th>Module</th>
                    <th>Người tạo / Dự án</th>
                    <th>Trạng thái</th>
                    <th>Cập nhật</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInstances.map((inst) => {
                    const overdue =
                      supportsOverdue &&
                      isInstanceOverdue(inst, store.tasks, nowMs);
                    return (
                      <tr
                        key={inst.id}
                        className="is-clickable"
                        onClick={() => setSelectedInstanceId(inst.id)}
                      >
                        <td>
                          <div className="wf-row-title">{inst.businessTitle}</div>
                          <div className="wf-row-sub">
                            <span className="wf-code">{inst.code}</span> ·{" "}
                            <span className="wf-code">{inst.businessRef}</span>
                          </div>
                          {inst.errorMessage && (
                            <div className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#991b1b]">
                              <AlertCircle size={12} />
                              {inst.errorMessage}
                            </div>
                          )}
                        </td>
                        <td>
                          <div className="text-xs font-semibold text-[#111111]">
                            {inst.definitionCode}
                          </div>
                          <span className="wf-pill is-module mt-1">
                            V{inst.versionNumber}
                          </span>
                        </td>
                        <td>
                          <span className={`wf-pill ${getModulePillClass(inst.module)}`}>
                            {inst.module}
                          </span>
                        </td>
                        <td>
                          {(() => {
                            const reqUser = WORKFLOW_USERS.find(
                              (u) =>
                                u.id === inst.requesterId ||
                                u.name === inst.requesterName,
                            );
                            return (
                              <>
                                <UserBadge
                                  name={inst.requesterName}
                                  role={reqUser?.title}
                                  department={
                                    inst.requesterDepartment ||
                                    reqUser?.department
                                  }
                                  size="sm"
                                />
                                <div className="wf-row-sub mt-0.5 pl-[34px]">
                                  {inst.projectCode || "—"} ·{" "}
                                  {inst.requesterDepartment}
                                </div>
                              </>
                            );
                          })()}
                        </td>
                        <td>
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`wf-pill ${getInstancePillClass(inst.status)}`}
                            >
                              {inst.status}
                            </span>
                            {overdue && (
                              <span className="wf-pill is-error">
                                <Clock size={11} />
                                <span>Trễ hạn</span>
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="wf-num text-xs text-[#64748b]">
                          {formatDateTimeVi(inst.updatedAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Workflow Settings Dialog (List of created workflow settings + Embedded Designer) */}
      <Dialog
        open={settingsOpen}
        onOpenChange={(open) => {
          setSettingsOpen(open);
          if (!open) setDesignerWorkflowId(null);
        }}
      >
        <DialogContent
          className={
            designerWorkflowId
              ? "w-[calc(100vw-2rem)] max-w-[1440px] sm:max-w-[1440px] h-[calc(100dvh-2.5rem)] max-h-[calc(100dvh-2.5rem)]"
              : "w-[calc(100vw-2rem)] max-w-[1440px] sm:max-w-[1440px] max-h-[calc(100dvh-2.5rem)]"
          }
        >
          {designerWorkflowId ? (
            <>
              <DialogTitle className="sr-only">
                Thiết kế quy trình Workflow
              </DialogTitle>
              <WorkflowDesignerPage
                key={designerWorkflowId}
                workflowId={designerWorkflowId}
                store={store}
                onStoreChange={(next) => {
                  setStore(next);
                  setNowMs(Date.now());
                }}
                onBack={() => setDesignerWorkflowId(null)}
                embedded
              />
            </>
          ) : (
            <div className="wf-root is-embedded">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Settings size={17} className="text-[var(--brand-strong)]" />
                  <span>Cài đặt quy trình Workflow</span>
                  <span className="wf-tab-count">{store.definitions.length}</span>
                </DialogTitle>
                <DialogDescription>
                  Danh sách toàn bộ workflow setting đã tạo (Draft, Published,
                  Archived). Chỉnh sửa cấu trúc luồng trên Designer hoặc tạo
                  phiên bản mới tại đây.
                </DialogDescription>
              </DialogHeader>

              <DialogBody className="p-0">
                <div className="wf-toolbar">
                  <div className="wf-search-wrap">
                    <Search size={15} />
                    <Input
                      value={settingsSearch}
                      onChange={(e) => setSettingsSearch(e.target.value)}
                      placeholder="Tìm theo mã hoặc tên workflow setting..."
                      className="h-9 pl-9 text-sm"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      value={settingsModuleFilter}
                      onValueChange={(val) => val && setSettingsModuleFilter(val)}
                    >
                      <SelectTrigger size="sm" className="w-[180px]">
                        <SelectValue placeholder="Tất cả module" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Tất cả module</SelectItem>
                        {MODULE_OPTIONS.map((m) => (
                          <SelectItem key={m.value} value={m.value}>
                            {m.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <button
                      type="button"
                      className="wf-btn wf-btn-sm wf-btn-action"
                      onClick={() => setCreateOpen(true)}
                    >
                      <Plus size={14} />
                      <span>Tạo quy trình mới</span>
                    </button>
                  </div>
                </div>

                {filteredSettingsDefs.length === 0 ? (
                  <div className="wf-empty">
                    Không có workflow setting nào khớp bộ lọc hiện tại.
                  </div>
                ) : (
                  <div className="wf-table-wrap">
                    <table className="wf-table">
                      <thead>
                        <tr>
                          <th>Mã &amp; Tên quy trình</th>
                          <th>Module</th>
                          <th>Phiên bản</th>
                          <th>Đang chạy</th>
                          <th>Cập nhật</th>
                          <th className="text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredSettingsDefs.map((def) => {
                          const published = getPublishedVersion(def);
                          const runningCount = store.instances.filter(
                            (i) => i.definitionId === def.id && i.status === "Running",
                          ).length;
                          return (
                            <tr key={def.id}>
                              <td>
                                <div className="wf-row-title">{def.name}</div>
                                <div className="wf-row-sub">
                                  <span className="wf-code">{def.code}</span>
                                  {def.description ? ` · ${def.description}` : ""}
                                </div>
                              </td>
                              <td>
                                <span className={`wf-pill ${getModulePillClass(def.module)}`}>
                                  {def.module}
                                </span>
                              </td>
                              <td>
                                <div className="flex flex-wrap gap-1">
                                  {[...def.versions]
                                    .sort((a, b) => a.versionNumber - b.versionNumber)
                                    .map((v) => (
                                      <span
                                        key={v.id}
                                        className={`wf-pill ${
                                          v.status === "Published"
                                            ? "is-published"
                                            : v.status === "Draft"
                                              ? "is-draft"
                                              : "is-archived"
                                        }`}
                                      >
                                        V{v.versionNumber} {v.status}
                                      </span>
                                    ))}
                                </div>
                              </td>
                              <td className="wf-num font-semibold">{runningCount}</td>
                              <td className="wf-num text-xs text-[#64748b]">
                                {formatDateTimeVi(def.updatedAt)}
                              </td>
                              <td>
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    className="wf-btn wf-btn-sm wf-btn-brand"
                                    onClick={() => setDesignerWorkflowId(def.id)}
                                  >
                                    <PencilRuler size={13} />
                                    <span>Designer</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!published}
                                    className="wf-btn wf-btn-sm"
                                    title={
                                      published
                                        ? "Chạy thử trên bản Published"
                                        : "Chưa có phiên bản Published"
                                    }
                                    onClick={() => openSimulation(def)}
                                  >
                                    <Play size={12} />
                                    <span>Chạy thử</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="wf-btn wf-btn-sm"
                                    title="Tạo phiên bản Draft mới"
                                    aria-label="Tạo phiên bản Draft mới"
                                    onClick={() => handleCloneToDraft(def)}
                                  >
                                    <CopyPlus size={13} />
                                  </button>
                                  {published && (
                                    <button
                                      type="button"
                                      className="wf-btn wf-btn-sm"
                                      onClick={() => handleArchivePublished(def)}
                                    >
                                      Lưu trữ
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </DialogBody>

              <DialogFooter className="justify-between">
                <span className="text-xs text-[#64748b] wf-num">
                  Hiển thị {filteredSettingsDefs.length} /{" "}
                  {store.definitions.length} workflow setting
                </span>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSettingsOpen(false)}
                >
                  Đóng
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Instance Detail Sheet */}
      <WorkflowInstanceDetailSheet
        key={selectedInstance?.id ?? "closed"}
        instance={selectedInstance}
        store={store}
        onClose={() => setSelectedInstanceId(null)}
        onTaskDecision={handleTaskDecision}
        onOpenDesigner={handleOpenDesignerFromDetail}
      />

      {/* Create Workflow Definition Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Tạo quy trình Workflow mới</DialogTitle>
            <DialogDescription>
              Khởi tạo định nghĩa với phiên bản <strong>V1 (Draft)</strong> gồm 3
              node mẫu Start → Approval → End để tiếp tục chỉnh trên Designer.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateDefinition}>
            <DialogBody className="grid gap-3">
              <div className="wfd-field">
                <label className="wfd-label" htmlFor="new-wf-code">
                  Mã quy trình
                </label>
                <Input
                  id="new-wf-code"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  placeholder="WF-MATERIAL-REQUEST"
                  required
                />
              </div>
              <div className="wfd-field">
                <label className="wfd-label" htmlFor="new-wf-name">
                  Tên quy trình
                </label>
                <Input
                  id="new-wf-name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ví dụ: Quy trình duyệt tạm ứng công trường"
                  required
                />
              </div>
              <div className="wfd-field">
                <label className="wfd-label">Module nghiệp vụ</label>
                <Select
                  value={newModule}
                  onValueChange={(val) => val && setNewModule(val as WorkflowModule)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MODULE_OPTIONS.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="wfd-field">
                <label className="wfd-label" htmlFor="new-wf-desc">
                  Mô tả ngắn
                </label>
                <Textarea
                  id="new-wf-desc"
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Mục đích và phạm vi áp dụng..."
                />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                className="bg-[var(--action)] font-semibold text-white hover:bg-[var(--action-hover)]"
              >
                <Plus size={14} className="mr-1" />
                Tạo &amp; mở Designer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Run / Start Workflow Instance Dialog */}
      <Dialog open={Boolean(simDef)} onOpenChange={(open) => !open && setSimDef(null)}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Khởi chạy quy trình ({simDef?.code})</DialogTitle>
            <DialogDescription>
              Chọn quy trình đã phát hành và nhập thông tin hồ sơ để chạy theo
              luồng. Nhập mã dự án <code>PRJ-UNKNOWN</code> để kiểm tra lỗi cấu
              hình.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRunSim}>
            <DialogBody className="grid gap-3">
              <div className="wfd-field">
                <label className="wfd-label">Quy trình áp dụng (Published)</label>
                <Select
                  value={simDef?.id ?? ""}
                  onValueChange={(val) => {
                    const next = publishedDefs.find((d) => d.id === val);
                    if (next) openSimulation(next);
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {publishedDefs.map((d) => {
                      const pub = getPublishedVersion(d);
                      return (
                        <SelectItem key={d.id} value={d.id}>
                          {d.code} — {d.name}
                          {pub ? ` (V${pub.versionNumber})` : ""}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
              <div className="wfd-field">
                <label className="wfd-label" htmlFor="hub-sim-ref">
                  Mã chứng từ
                </label>
                <Input
                  id="hub-sim-ref"
                  value={simRef}
                  onChange={(e) => setSimRef(e.target.value)}
                  required
                />
              </div>
              <div className="wfd-field">
                <label className="wfd-label" htmlFor="hub-sim-title">
                  Nội dung
                </label>
                <Input
                  id="hub-sim-title"
                  value={simTitle}
                  onChange={(e) => setSimTitle(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="wfd-field">
                  <label className="wfd-label" htmlFor="hub-sim-amount">
                    {simDef?.module === "HR" ? "Số ngày nghỉ" : "Giá trị (VND)"}
                  </label>
                  <Input
                    id="hub-sim-amount"
                    value={simAmount}
                    onChange={(e) => setSimAmount(e.target.value)}
                  />
                </div>
                <div className="wfd-field">
                  <label className="wfd-label" htmlFor="hub-sim-project">
                    Mã dự án
                  </label>
                  <Input
                    id="hub-sim-project"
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
                onClick={() => setSimDef(null)}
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

export default WorkflowPage;
