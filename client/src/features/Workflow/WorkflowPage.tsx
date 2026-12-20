import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  CopyPlus,
  GitBranch,
  PencilRuler,
  Play,
  Plus,
  RotateCcw,
  Search,
  Undo2,
  XCircle,
} from "lucide-react";
import React, { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import {
  formatDateTimeVi,
  formatVnd,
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

type MainTab = "definitions" | "tasks" | "monitor";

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
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get("tab") as MainTab | null;
  const activeTab: MainTab =
    rawTab === "tasks" || rawTab === "monitor"
      ? rawTab
      : "definitions";

  const [store, setStore] = useState<WorkflowStoreState>(() => loadWorkflowState());
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState<string>("all");
  const [monitorStatus, setMonitorStatus] = useState<string>("all");
  const [taskUserFilter, setTaskUserFilter] = useState<string>("all");

  // Modals / Drawers
  const [createOpen, setCreateOpen] = useState(false);
  const [newCode, setNewCode] = useState("WF-EXPENSE-CLAIM");
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newModule, setNewModule] = useState<WorkflowModule>("Finance");

  const [simDef, setSimDef] = useState<WorkflowDefinition | null>(null);
  const [simRef, setSimRef] = useState("MR-2026-0499");
  const [simTitle, setSimTitle] = useState("Đề xuất thép & phụ kiện tầng 9");
  const [simAmount, setSimAmount] = useState("45000000");
  const [simProject, setSimProject] = useState("PRJ-SKY");
  const [simRequester, setSimRequester] = useState("12");

  const [decisionTask, setDecisionTask] = useState<WorkflowTask | null>(null);
  const [decisionNote, setDecisionNote] = useState("");
  const [selectedInstanceId, setSelectedInstanceId] = useState<string | null>(null);

  const persist = (next: WorkflowStoreState) => {
    saveWorkflowState(next);
    setStore(next);
  };

  const setTab = (tab: MainTab) => {
    setSearchParams(tab === "definitions" ? {} : { tab });
  };

  const pendingTasks = store.tasks.filter((t) => t.status === "Pending");
  const errorInstances = store.instances.filter((i) => i.status === "ConfigError");
  const publishedDefs = store.definitions.filter((d) => Boolean(getPublishedVersion(d)));
  const runningInstances = store.instances.filter((i) => i.status === "Running");

  const filteredDefinitions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return store.definitions.filter((d) => {
      if (moduleFilter !== "all" && d.module !== moduleFilter) return false;
      if (!q) return true;
      return (
        d.code.toLowerCase().includes(q) ||
        d.name.toLowerCase().includes(q) ||
        d.module.toLowerCase().includes(q)
      );
    });
  }, [store.definitions, search, moduleFilter]);

  const filteredTasks = useMemo(() => {
    return store.tasks.filter((t) => {
      if (taskUserFilter !== "all" && t.assigneeId !== taskUserFilter) return false;
      return true;
    });
  }, [store.tasks, taskUserFilter]);

  const filteredInstances = useMemo(() => {
    return store.instances.filter((i) => {
      if (monitorStatus !== "all" && i.status !== monitorStatus) return false;
      return true;
    });
  }, [store.instances, monitorStatus]);

  const selectedInstance: WorkflowInstance | null =
    store.instances.find((i) => i.id === selectedInstanceId) ?? null;

  const handleCreateDefinition = (e: React.FormEvent) => {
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
    toast.success(`Đã tạo ${res.definition.code} (V1 Draft).`);
    navigate(`/workflows/${res.definition.id}`);
  };

  const handleCloneToDraft = (def: WorkflowDefinition) => {
    const source = getPublishedVersion(def) ?? getLatestVersion(def);
    const res = cloneVersionToDraft(store, def.id, source.id);
    if (!res.draftVersion) return;
    persist(res.state);
    toast.success(`Mở bản nháp V${res.draftVersion.versionNumber} của ${def.code}.`);
    navigate(`/workflows/${def.id}`);
  };

  const handleArchivePublished = (def: WorkflowDefinition) => {
    const pub = getPublishedVersion(def);
    if (!pub) return;
    const next = archiveWorkflowVersion(store, def.id, pub.id);
    persist(next);
    toast.success(`Đã lưu trữ ${def.code} V${pub.versionNumber}.`);
  };

  const handleRunSim = (e: React.FormEvent) => {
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
      toast.success(`Đã tạo ${res.instance.code} (khóa V${res.instance.versionNumber}).`);
    }
    setTab("monitor");
  };

  const handleTaskDecision = (decision: "Approved" | "Rejected" | "Returned") => {
    if (!decisionTask) return;
    const res = processTaskDecision(
      store,
      decisionTask.id,
      decision,
      decisionNote.trim(),
      decisionTask.assigneeName,
    );
    if (res.error) {
      toast.error(res.error);
      return;
    }
    persist(res.state);
    setDecisionTask(null);
    setDecisionNote("");
    toast.success(`Đã ghi nhận ${decision} cho ${decisionTask.code}.`);
  };

  const handleToggleDelegation = (delId: string) => {
    const next: WorkflowStoreState = {
      ...store,
      delegations: store.delegations.map((d) =>
        d.id === delId ? { ...d, active: !d.active } : d,
      ),
    };
    persist(next);
    toast.success("Đã cập nhật trạng thái ủy quyền xử lý.");
  };

  const handleResetDemo = () => {
    const seed = resetWorkflowState();
    setStore(seed);
    toast.success("Đã khôi phục dữ liệu mẫu Workflow.");
  };

  return (
    <div className="wf-root">
      <div className="wf-sheet">
        {/* Header */}
        <header className="wf-header">
          <div>
            <h1 className="wf-title">Workflow Engine &amp; Designer</h1>
            <p className="wf-subtitle">
              Quản trị quy trình E-Office theo phiên bản bất biến — Designer định
              nghĩa, Engine thực thi và khóa phiên bản theo từng Instance.
            </p>
          </div>
          <div className="wf-actions">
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
              className="wf-btn wf-btn-action"
              onClick={() => setCreateOpen(true)}
            >
              <Plus size={15} />
              <span>Tạo quy trình mới</span>
            </button>
          </div>
        </header>

        {/* KPI Summary Strip */}
        <div className="wf-kpi-strip">
          <div className="wf-kpi-cell">
            <span className="wf-kpi-label">Tổng quy trình</span>
            <span className="wf-kpi-value">{store.definitions.length}</span>
            <span className="wf-kpi-note">
              {publishedDefs.length} quy trình đang phát hành
            </span>
          </div>
          <div className="wf-kpi-cell">
            <span className="wf-kpi-label">Chờ phê duyệt</span>
            <span className="wf-kpi-value">{pendingTasks.length}</span>
            <span className="wf-kpi-note">Trong hàng đợi My Tasks</span>
          </div>
          <div className="wf-kpi-cell">
            <span className="wf-kpi-label">Instance đang chạy</span>
            <span className="wf-kpi-value">{runningInstances.length}</span>
            <span className="wf-kpi-note">Khóa đúng VersionId khi khởi tạo</span>
          </div>
          <div className="wf-kpi-cell">
            <span className="wf-kpi-label">Lỗi cấu hình</span>
            <span
              className="wf-kpi-value"
              style={{ color: errorInstances.length > 0 ? "#b91c1c" : undefined }}
            >
              {errorInstances.length}
            </span>
            <span className="wf-kpi-note">Không tự bỏ qua bước lỗi</span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="wf-tabs" role="tablist" aria-label="Phân hệ Workflow">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "definitions"}
            className={`wf-tab ${activeTab === "definitions" ? "is-active" : ""}`}
            onClick={() => setTab("definitions")}
          >
            <GitBranch size={15} />
            <span>Quy trình</span>
            <span className="wf-tab-count">{store.definitions.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "tasks"}
            className={`wf-tab ${activeTab === "tasks" ? "is-active" : ""}`}
            onClick={() => setTab("tasks")}
          >
            <ClipboardCheck size={15} />
            <span>Công việc của tôi</span>
            <span className="wf-tab-count">{pendingTasks.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "monitor"}
            className={`wf-tab ${activeTab === "monitor" ? "is-active" : ""}`}
            onClick={() => setTab("monitor")}
          >
            <Activity size={15} />
            <span>Giám sát Instance</span>
            <span className="wf-tab-count">{store.instances.length}</span>
          </button>
        </nav>

        {/* TAB 1: DEFINITIONS */}
        {activeTab === "definitions" && (
          <div>
            <div className="wf-toolbar">
              <div className="wf-search-wrap">
                <Search size={15} />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm theo mã hoặc tên quy trình..."
                  className="h-9 pl-9 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={moduleFilter}
                  onValueChange={(val) => val && setModuleFilter(val)}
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
              </div>
            </div>

            {filteredDefinitions.length === 0 ? (
              <div className="wf-empty">
                Không có quy trình nào khớp bộ lọc hiện tại.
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
                    {filteredDefinitions.map((def) => {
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
                            <span className="wf-pill is-module">{def.module}</span>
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
                                onClick={() => navigate(`/workflows/${def.id}`)}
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
                                onClick={() => {
                                  setSimDef(def);
                                  setSimRef(`${def.module.slice(0, 3).toUpperCase()}-2026-0501`);
                                  setSimTitle(`Thử nghiệm ${def.name}`);
                                  setSimAmount(def.module === "HR" ? "4" : "45000000");
                                }}
                              >
                                <Play size={12} />
                                <span>Chạy thử</span>
                              </button>
                              <button
                                type="button"
                                className="wf-btn wf-btn-sm"
                                title="Tạo phiên bản Draft mới"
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
          </div>
        )}

        {/* TAB 2: MY TASKS */}
        {activeTab === "tasks" && (
          <div>
            <div className="wf-toolbar">
              <div className="text-xs text-[#475569]">
                Mỗi task được backend resolve từ dữ liệu thực tế tại thời điểm tạo
                và khóa đúng phiên bản quy trình.
              </div>
              <Select
                value={taskUserFilter}
                onValueChange={(val) => val && setTaskUserFilter(val)}
              >
                <SelectTrigger size="sm" className="w-[210px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả người duyệt</SelectItem>
                  {WORKFLOW_USERS.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name} ({u.title})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="wf-table-wrap">
              <table className="wf-table">
                <thead>
                  <tr>
                    <th>Mã Task &amp; Hồ sơ</th>
                    <th>Quy trình</th>
                    <th>Bước duyệt</th>
                    <th>Người xử lý</th>
                    <th>Giá trị</th>
                    <th>Trạng thái</th>
                    <th className="text-right">Quyết định</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTasks.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="wf-empty">
                        Không có task nào trong hàng đợi này.
                      </td>
                    </tr>
                  ) : (
                    filteredTasks.map((task) => (
                      <tr key={task.id}>
                        <td>
                          <div className="wf-row-title">{task.businessTitle}</div>
                          <div className="wf-row-sub">
                            <span className="wf-code">{task.code}</span> ·{" "}
                            <span className="wf-code">{task.businessRef}</span>
                          </div>
                        </td>
                        <td>
                          <div className="text-xs font-semibold text-[#111111]">
                            {task.definitionCode}
                          </div>
                          <span className="wf-pill is-module mt-1">
                            V{task.versionNumber} (Locked)
                          </span>
                        </td>
                        <td>{task.nodeTitle}</td>
                        <td>
                          <div className="font-medium text-[#111111]">
                            {task.assigneeName}
                          </div>
                          <div className="wf-row-sub">
                            {task.assigneeRoleLabel}
                            {task.delegatedFromName
                              ? ` · ủy quyền từ ${task.delegatedFromName}`
                              : ""}
                          </div>
                        </td>
                        <td className="wf-num">
                          {formatVnd(task.totalAmount)}
                        </td>
                        <td>
                          <span
                            className={`wf-pill ${
                              task.status === "Pending"
                                ? "is-pending"
                                : task.status === "Approved"
                                  ? "is-approved"
                                  : task.status === "Rejected"
                                    ? "is-rejected"
                                    : "is-returned"
                            }`}
                          >
                            {task.status}
                          </span>
                        </td>
                        <td className="text-right">
                          {task.status === "Pending" ? (
                            <button
                              type="button"
                              className="wf-btn wf-btn-sm wf-btn-action"
                              onClick={() => {
                                setDecisionTask(task);
                                setDecisionNote("");
                              }}
                            >
                              Xử lý
                            </button>
                          ) : (
                            <span className="text-xs text-[#64748b]">
                              {formatDateTimeVi(task.decidedAt)}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Delegations Strip */}
            <div className="border-t border-[#e6e4de] bg-[#fcfcfb] px-6 py-4">
              <div className="mb-2 text-xs font-bold text-[#111111]">
                Ủy quyền phê duyệt (Workflow.Delegations)
              </div>
              {store.delegations.map((d) => (
                <div
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e6e4de] bg-white px-3.5 py-2.5 text-xs"
                >
                  <span>
                    <strong>{d.fromUserName}</strong> →{" "}
                    <strong>{d.toUserName}</strong> · Module{" "}
                    <span className="wf-pill is-module">{d.module}</span> ·{" "}
                    <span className="wf-num text-[#64748b]">
                      {d.startDate} → {d.endDate}
                    </span>
                  </span>
                  <button
                    type="button"
                    className={`wf-btn wf-btn-sm ${d.active ? "wf-btn-brand" : ""}`}
                    onClick={() => handleToggleDelegation(d.id)}
                  >
                    {d.active ? "Đang bật" : "Đang tắt"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: MONITOR */}
        {activeTab === "monitor" && (
          <div>
            <div className="wf-toolbar">
              <div className="flex flex-wrap items-center gap-1.5">
                {["all", "Running", "Completed", "ConfigError", "Rejected", "Returned"].map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      className={`wf-btn wf-btn-sm ${monitorStatus === st ? "wf-btn-brand" : ""}`}
                      onClick={() => setMonitorStatus(st)}
                    >
                      {st === "all" ? "Tất cả" : st}
                    </button>
                  ),
                )}
              </div>
            </div>

            <div className="wf-table-wrap">
              <table className="wf-table">
                <thead>
                  <tr>
                    <th>Instance &amp; Hồ sơ</th>
                    <th>Quy trình (Khóa Version)</th>
                    <th>Người tạo / Dự án</th>
                    <th>Trạng thái</th>
                    <th>Cập nhật</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInstances.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="wf-empty">
                        Không có instance nào khớp bộ lọc.
                      </td>
                    </tr>
                  ) : (
                    filteredInstances.map((inst) => (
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
                          <div className="text-xs font-semibold">{inst.definitionCode}</div>
                          <span className="wf-pill is-module mt-1">
                            V{inst.versionNumber}
                          </span>
                        </td>
                        <td>
                          <div className="text-sm">{inst.requesterName}</div>
                          <div className="wf-row-sub">
                            {inst.projectCode || "—"} · {inst.requesterDepartment}
                          </div>
                        </td>
                        <td>
                          <span className={`wf-pill ${getInstancePillClass(inst.status)}`}>
                            {inst.status}
                          </span>
                        </td>
                        <td className="wf-num text-xs text-[#64748b]">
                          {formatDateTimeVi(inst.updatedAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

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

      {/* Run Simulation Dialog */}
      <Dialog open={Boolean(simDef)} onOpenChange={(open) => !open && setSimDef(null)}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Chạy thử {simDef?.code}</DialogTitle>
            <DialogDescription>
              Thử nghiệm ngưỡng tiền (<code>&lt; 10tr</code>,{" "}
              <code>10tr–100tr</code>, <code>&gt;= 100tr</code>) hoặc nhập mã dự án{" "}
              <code>PRJ-UNKNOWN</code> để xem xử lý lỗi cấu hình.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRunSim}>
            <DialogBody className="grid gap-3">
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

      {/* Task Approval / Reject / Return Dialog */}
      <Dialog
        open={Boolean(decisionTask)}
        onOpenChange={(open) => !open && setDecisionTask(null)}
      >
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Xử lý phê duyệt ({decisionTask?.code})</DialogTitle>
            <DialogDescription>
              {decisionTask?.businessTitle} · Bước:{" "}
              <strong>{decisionTask?.nodeTitle}</strong> (V
              {decisionTask?.versionNumber})
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            <div className="rounded-lg border border-[#e6e4de] bg-[#fcfcfb] p-3 text-xs text-[#475569]">
              <div>
                Người xử lý: <strong>{decisionTask?.assigneeName}</strong> (
                {decisionTask?.assigneeRoleLabel})
              </div>
              {decisionTask?.totalAmount !== undefined && (
                <div className="wf-num mt-1">
                  Giá trị: <strong>{formatVnd(decisionTask.totalAmount)}</strong>
                </div>
              )}
            </div>
            <div className="wfd-field">
              <label className="wfd-label" htmlFor="decision-note">
                Ý kiến phê duyệt
              </label>
              <Textarea
                id="decision-note"
                rows={3}
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder="Nhập ghi chú xử lý..."
              />
            </div>
          </DialogBody>
          <DialogFooter className="flex-wrap justify-between gap-2">
            <div className="flex gap-1.5">
              <button
                type="button"
                className="wf-btn wf-btn-danger"
                onClick={() => handleTaskDecision("Rejected")}
              >
                <XCircle size={14} />
                Từ chối
              </button>
              <button
                type="button"
                className="wf-btn"
                onClick={() => handleTaskDecision("Returned")}
              >
                <Undo2 size={14} />
                Trả lại
              </button>
            </div>
            <button
              type="button"
              className="wf-btn wf-btn-action"
              onClick={() => handleTaskDecision("Approved")}
            >
              <CheckCircle2 size={14} />
              Phê duyệt
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Instance Detail Sheet */}
      <Sheet
        open={Boolean(selectedInstance)}
        onOpenChange={(open) => !open && setSelectedInstanceId(null)}
      >
        <SheetContent className="w-full sm:max-w-[520px] overflow-y-auto">
          {selectedInstance && (
            <>
              <SheetHeader className="border-b border-[#f0efeb] pb-4">
                <SheetTitle>{selectedInstance.businessTitle}</SheetTitle>
                <SheetDescription className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="wf-code">{selectedInstance.code}</span>
                  <span className="wf-pill is-module">
                    {selectedInstance.definitionCode} · V{selectedInstance.versionNumber}
                  </span>
                  <span
                    className={`wf-pill ${getInstancePillClass(selectedInstance.status)}`}
                  >
                    {selectedInstance.status}
                  </span>
                </SheetDescription>
              </SheetHeader>

              <div className="space-y-5 p-4 text-sm">
                {selectedInstance.errorMessage && (
                  <div className="flex items-start gap-2 rounded-lg border border-[#f5c2be] bg-[#ffedea] p-3 text-xs text-[#991b1b]">
                    <AlertCircle size={15} className="mt-0.5 shrink-0" />
                    <div>
                      <strong>Lỗi cấu hình — Đã dừng an toàn:</strong>{" "}
                      {selectedInstance.errorMessage}
                    </div>
                  </div>
                )}

                <section>
                  <h4 className="mb-2 text-xs font-bold text-[#111111]">
                    Lịch sử thực thi node (Workflow.NodeExecutions)
                  </h4>
                  <div className="space-y-2">
                    {selectedInstance.executions.map((ex) => (
                      <div
                        key={ex.id}
                        className="rounded-lg border border-[#e6e4de] bg-white p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#111111]">
                            {ex.nodeTitle}{" "}
                            <code className="wf-code">({ex.nodeType})</code>
                          </span>
                          <span
                            className={`wf-pill ${
                              ex.status === "Completed"
                                ? "is-completed"
                                : ex.status === "Error"
                                  ? "is-error"
                                  : "is-running"
                            }`}
                          >
                            {ex.status}
                          </span>
                        </div>
                        <div className="mt-1 text-[#475569]">{ex.detail}</div>
                      </div>
                    ))}
                  </div>
                </section>

                <section>
                  <h4 className="mb-2 text-xs font-bold text-[#111111]">
                    Audit History (Workflow.Histories)
                  </h4>
                  <div className="space-y-1.5">
                    {store.histories
                      .filter((h) => h.instanceId === selectedInstance.id)
                      .map((h) => (
                        <div
                          key={h.id}
                          className="rounded-lg border border-[#f0efeb] bg-[#fcfcfb] px-3 py-2 text-xs"
                        >
                          <div className="flex justify-between gap-2 font-semibold text-[#111111]">
                            <span>{h.event}</span>
                            <span className="wf-num font-normal text-[#64748b]">
                              {formatDateTimeVi(h.timestamp)}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[#475569]">
                            {h.actor}: {h.detail}
                          </div>
                        </div>
                      ))}
                  </div>
                </section>

                <section>
                  <h4 className="mb-2 text-xs font-bold text-[#111111]">
                    Payload nghiệp vụ
                  </h4>
                  <pre className="wfd-json-preview">
                    <code>{JSON.stringify(selectedInstance.payload, null, 2)}</code>
                  </pre>
                </section>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

export default WorkflowPage;
