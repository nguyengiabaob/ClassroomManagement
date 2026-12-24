import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Code2,
  FileText,
  History,
  ListChecks,
  Lock,
  PencilRuler,
  Table2,
  Undo2,
  User,
  Wallet,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { UserBadge } from "@/components/ui/user-badge";
import { WorkflowNodeIcon } from "./WorkflowCanvas";
import { formatDateTimeVi, formatVnd } from "./workflowEngine";
import {
  FIELD_CATALOG,
  WORKFLOW_USERS,
  type InstanceStatus,
  type NodeExecution,
  type WorkflowInstance,
  type WorkflowStoreState,
} from "./workflowTypes";

type DetailTab = "timeline" | "audit" | "payload";

interface WorkflowInstanceDetailSheetProps {
  instance: WorkflowInstance | null;
  store: WorkflowStoreState;
  onClose: () => void;
  onTaskDecision: (
    taskId: string,
    decision: "Approved" | "Rejected" | "Returned",
    note: string,
    actorName: string,
  ) => void;
  onOpenDesigner: (definitionId: string) => void;
}

const MONEY_FIELD_KEYS = new Set([
  "Request.TotalAmount",
  "Finance.PaymentAmount",
  "Project.Budget",
]);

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

function getExecutionStatusMeta(status: NodeExecution["status"]) {
  switch (status) {
    case "Completed":
      return { pill: "is-completed", label: "Hoàn thành", dotClass: "is-completed" };
    case "Waiting":
      return { pill: "is-running", label: "Đang chờ", dotClass: "is-waiting" };
    case "Error":
      return { pill: "is-error", label: "Lỗi cấu hình", dotClass: "is-error" };
    case "Skipped":
      return { pill: "is-archived", label: "Bỏ qua", dotClass: "is-skipped" };
  }
}

function formatPayloadValue(key: string, value: string | number | boolean): string {
  if (typeof value === "boolean") return value ? "Có" : "Không";
  if (typeof value === "number" && MONEY_FIELD_KEYS.has(key)) {
    return formatVnd(value);
  }
  if (key === "Leave.Days") return `${value} ngày`;
  return String(value);
}

function getSummaryAmount(payload: Record<string, string | number | boolean>): string {
  for (const key of MONEY_FIELD_KEYS) {
    const val = payload[key];
    if (typeof val === "number") return formatVnd(val);
  }
  if (typeof payload["Leave.Days"] === "number") {
    return `${payload["Leave.Days"]} ngày`;
  }
  return "—";
}

export function WorkflowInstanceDetailSheet({
  instance,
  store,
  onClose,
  onTaskDecision,
  onOpenDesigner,
}: WorkflowInstanceDetailSheetProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>("timeline");
  const [decisionNote, setDecisionNote] = useState("");
  const [showRawJson, setShowRawJson] = useState(false);

  const pendingTask = useMemo(() => {
    if (!instance) return undefined;
    return store.tasks.find(
      (t) => t.instanceId === instance.id && t.status === "Pending",
    );
  }, [instance, store.tasks]);

  const instanceApprovals = useMemo(() => {
    if (!instance) return [];
    return store.approvals.filter((a) => a.instanceId === instance.id);
  }, [instance, store.approvals]);

  const auditEntries = useMemo(() => {
    if (!instance) return [];
    const fromHistories = store.histories
      .filter((h) => h.instanceId === instance.id)
      .map((h) => ({
        id: `hist-${h.id}`,
        timestamp: h.timestamp,
        title: h.event,
        actor: h.actor,
        detail: h.detail,
        tone: h.tone,
        source: "Audit",
      }));
    const fromApprovals = instanceApprovals.map((a) => ({
      id: `appr-${a.id}`,
      timestamp: a.decidedAt,
      title: `${a.decision}: ${a.nodeTitle}`,
      actor: a.actorName,
      detail: a.note || "Không có ghi chú.",
      tone:
        a.decision === "Approved"
          ? ("positive" as const)
          : a.decision === "Rejected"
            ? ("negative" as const)
            : ("warning" as const),
      source: "Approval",
    }));
    return [...fromHistories, ...fromApprovals].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
  }, [instance, store.histories, instanceApprovals]);

  const payloadEntries = useMemo(() => {
    if (!instance) return [];
    const fieldMap = new Map(FIELD_CATALOG.map((f) => [f.key, f.label]));
    return Object.entries(instance.payload).map(([key, value]) => ({
      key,
      label: fieldMap.get(key) ?? key,
      displayValue: formatPayloadValue(key, value),
    }));
  }, [instance]);

  const currentExecution = instance
    ? instance.executions.find((e) => e.status === "Waiting" || e.status === "Error") ??
      instance.executions[instance.executions.length - 1]
    : undefined;

  const completedCount = instance
    ? instance.executions.filter((e) => e.status === "Completed").length
    : 0;

  const handleDecision = (decision: "Approved" | "Rejected" | "Returned") => {
    if (!pendingTask) return;
    onTaskDecision(
      pendingTask.id,
      decision,
      decisionNote.trim(),
      pendingTask.assigneeName,
    );
    setDecisionNote("");
  };

  return (
    <Dialog open={Boolean(instance)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-[calc(100vw-2rem)] max-w-[880px] sm:max-w-[880px] max-h-[calc(100dvh-2.5rem)]">
        {instance && (
          <div className="wf-root is-embedded">
            {/* Header */}
            <div
              className="wfi-header"
              data-status={instance.status}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="wf-pill is-module">
                    <span className="wf-code">{instance.code}</span>
                  </span>
                  <span className="wf-pill is-module">
                    <Lock size={11} />
                    <span>
                      {instance.definitionCode} · V{instance.versionNumber}
                    </span>
                  </span>
                  <span className="wf-pill is-module">{instance.module}</span>
                </div>
                <span className={`wf-pill ${getInstancePillClass(instance.status)}`}>
                  {instance.status}
                </span>
              </div>

              <DialogTitle className="mt-2.5 text-[18px] leading-[1.3] font-bold tracking-[-0.015em] text-[#111111]">
                {instance.businessTitle}
              </DialogTitle>
              <DialogDescription className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[#475569]">
                <span className="wf-code">{instance.businessRef}</span>
                <span>·</span>
                <UserBadge
                  name={instance.requesterName}
                  role={
                    WORKFLOW_USERS.find(
                      (u) =>
                        u.id === instance.requesterId ||
                        u.name === instance.requesterName,
                    )?.title
                  }
                  department={instance.requesterDepartment}
                  size="xs"
                  nameClassName="text-[12.5px] text-[#334155]"
                />
                {instance.projectCode && (
                  <>
                    <span>·</span>
                    <span>Dự án {instance.projectCode}</span>
                  </>
                )}
              </DialogDescription>
            </div>

            {/* Summary Strip */}
            <div className="wfi-summary-strip">
              <div
                className="wfi-summary-cell"
                data-tone={
                  instance.status === "Completed"
                    ? "done"
                    : instance.status === "ConfigError" ||
                        instance.status === "Rejected"
                      ? "error"
                      : "step"
                }
              >
                <div className="wfi-summary-head">
                  <span className="wfi-summary-label">Bước hiện tại</span>
                  <span className="wfi-summary-icon" aria-hidden="true">
                    {instance.status === "Completed" ? (
                      <CheckCircle2 size={13} />
                    ) : instance.status === "ConfigError" ||
                        instance.status === "Rejected" ? (
                      <AlertCircle size={13} />
                    ) : (
                      <ListChecks size={13} />
                    )}
                  </span>
                </div>
                <span className="wfi-summary-value">
                  {instance.status === "Completed"
                    ? "Đã hoàn tất"
                    : currentExecution?.nodeTitle ?? "—"}
                </span>
                <div className="wfi-summary-progress-wrap">
                  <div className="wfi-summary-track" aria-hidden="true">
                    <span
                      style={{
                        width: `${
                          instance.executions.length > 0
                            ? Math.round(
                                (completedCount / instance.executions.length) *
                                  100,
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                  <span className="wfi-summary-note wf-num">
                    {completedCount}/{instance.executions.length} bước đã qua
                  </span>
                </div>
              </div>

              <div className="wfi-summary-cell" data-tone="owner">
                <div className="wfi-summary-head">
                  <span className="wfi-summary-label">Người giữ bước</span>
                  <span className="wfi-summary-icon" aria-hidden="true">
                    <User size={13} />
                  </span>
                </div>
                <div className="wfi-summary-value">
                  {pendingTask ? (
                    <UserBadge
                      name={pendingTask.assigneeName}
                      role={pendingTask.assigneeRoleLabel}
                      department={
                        WORKFLOW_USERS.find(
                          (u) =>
                            u.id === pendingTask.assigneeId ||
                            u.name === pendingTask.assigneeName,
                        )?.department
                      }
                      size="xs"
                      nameClassName="text-[13px] font-bold text-[#111111]"
                    />
                  ) : (
                    "—"
                  )}
                </div>
                <span className="wfi-summary-note">
                  {pendingTask
                    ? pendingTask.assigneeRoleLabel
                    : "Không chờ duyệt"}
                </span>
              </div>

              <div className="wfi-summary-cell" data-tone="value">
                <div className="wfi-summary-head">
                  <span className="wfi-summary-label">Giá trị hồ sơ</span>
                  <span className="wfi-summary-icon" aria-hidden="true">
                    <Wallet size={13} />
                  </span>
                </div>
                <span className="wfi-summary-value wf-num">
                  {getSummaryAmount(instance.payload)}
                </span>
                <span className="wfi-summary-note">
                  {instance.definitionName}
                </span>
              </div>

              <div className="wfi-summary-cell" data-tone="time">
                <div className="wfi-summary-head">
                  <span className="wfi-summary-label">Cập nhật gần nhất</span>
                  <span className="wfi-summary-icon" aria-hidden="true">
                    <Clock size={13} />
                  </span>
                </div>
                <span className="wfi-summary-value wf-num text-[13px]">
                  {formatDateTimeVi(instance.updatedAt)}
                </span>
                <span className="wfi-summary-note wf-num">
                  Tạo: {formatDateTimeVi(instance.startedAt)}
                </span>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="wfi-body">
              {/* Config Error Banner */}
              {instance.errorMessage && (
                <div className="wfi-alert-error">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">
                      Lỗi cấu hình — Đã dừng an toàn
                    </div>
                    <div className="mt-0.5">{instance.errorMessage}</div>
                  </div>
                  <button
                    type="button"
                    className="wf-btn wf-btn-sm shrink-0"
                    onClick={() => onOpenDesigner(instance.definitionId)}
                  >
                    <PencilRuler size={13} />
                    <span>Mở Designer</span>
                  </button>
                </div>
              )}

              {/* Active Pending Task Action Card */}
              {pendingTask && (
                <div className="wfi-action-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13px] font-bold text-[#111111]">
                          Chờ xử lý: {pendingTask.nodeTitle}
                        </span>
                        <span className="wf-pill is-pending">
                          <span className="wf-code">{pendingTask.code}</span>
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-[#475569]">
                        <span>Giao cho</span>
                        <UserBadge
                          name={pendingTask.assigneeName}
                          role={pendingTask.assigneeRoleLabel}
                          department={
                            WORKFLOW_USERS.find(
                              (u) =>
                                u.id === pendingTask.assigneeId ||
                                u.name === pendingTask.assigneeName,
                            )?.department
                          }
                          size="xs"
                          nameClassName="text-[12px] font-bold text-[#111111]"
                        />
                        {pendingTask.delegatedFromName
                          ? `· ủy quyền từ ${pendingTask.delegatedFromName}`
                          : ""}{" "}
                        · Hạn:{" "}
                        <span className="wf-num">
                          {formatDateTimeVi(pendingTask.dueAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <Textarea
                    rows={2}
                    value={decisionNote}
                    onChange={(e) => setDecisionNote(e.target.value)}
                    placeholder="Nhập ý kiến phê duyệt, lý do từ chối hoặc yêu cầu bổ sung..."
                    className="bg-white text-[13px]"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        className="wf-btn wf-btn-sm wf-btn-danger"
                        onClick={() => handleDecision("Rejected")}
                      >
                        <XCircle size={13} />
                        <span>Từ chối</span>
                      </button>
                      <button
                        type="button"
                        className="wf-btn wf-btn-sm"
                        onClick={() => handleDecision("Returned")}
                      >
                        <Undo2 size={13} />
                        <span>Trả lại</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      className="wf-btn wf-btn-sm wf-btn-action"
                      onClick={() => handleDecision("Approved")}
                    >
                      <CheckCircle2 size={13} />
                      <span>Phê duyệt</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Tabs */}
              <div className="wfi-tabs" role="tablist" aria-label="Chi tiết hồ sơ">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "timeline"}
                  className={`wf-tab ${activeTab === "timeline" ? "is-active" : ""}`}
                  onClick={() => setActiveTab("timeline")}
                >
                  <ListChecks size={14} />
                  <span>Tiến trình luồng</span>
                  <span className="wf-tab-count">{instance.executions.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "audit"}
                  className={`wf-tab ${activeTab === "audit" ? "is-active" : ""}`}
                  onClick={() => setActiveTab("audit")}
                >
                  <History size={14} />
                  <span>Lịch sử &amp; Audit</span>
                  <span className="wf-tab-count">{auditEntries.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "payload"}
                  className={`wf-tab ${activeTab === "payload" ? "is-active" : ""}`}
                  onClick={() => setActiveTab("payload")}
                >
                  <FileText size={14} />
                  <span>Payload hồ sơ</span>
                  <span className="wf-tab-count">{payloadEntries.length}</span>
                </button>
              </div>

              {/* Tab Content */}
              <div className="wfi-tab-panel">
                {activeTab === "timeline" && (
                  <div className="wfi-timeline">
                    {instance.executions.length === 0 ? (
                      <div className="wf-empty">Chưa có bước thực thi nào.</div>
                    ) : (
                      instance.executions.map((ex, idx) => {
                        const meta = getExecutionStatusMeta(ex.status);
                        const isLast = idx === instance.executions.length - 1;
                        const matchingApproval = instanceApprovals.find(
                          (a) => a.nodeTitle === ex.nodeTitle,
                        );
                        return (
                          <div key={ex.id} className="wfi-step">
                            <div className="wfi-step-rail">
                              <span className={`wfi-step-dot ${meta.dotClass}`}>
                                {ex.status === "Completed" ? (
                                  <CheckCircle2 size={14} />
                                ) : ex.status === "Waiting" ? (
                                  <Clock size={14} />
                                ) : ex.status === "Error" ? (
                                  <AlertCircle size={14} />
                                ) : (
                                  <Undo2 size={13} />
                                )}
                              </span>
                              {!isLast && (
                                <span
                                  className={`wfi-step-line ${
                                    ex.status === "Completed" ? "is-completed" : ""
                                  }`}
                                />
                              )}
                            </div>

                            <div className={`wfi-step-card ${meta.dotClass}`}>
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-[13.5px] font-semibold text-[#111111]">
                                      {ex.nodeTitle}
                                    </span>
                                    <span className="wf-pill is-module">
                                      <WorkflowNodeIcon type={ex.nodeType} size={11} />
                                      <span>{ex.nodeType}</span>
                                    </span>
                                  </div>
                                  <div className="mt-0.5 text-[11.5px] text-[#64748b]">
                                    <span className="wf-code">{ex.nodeCode}</span>
                                    <span> · Bắt đầu: </span>
                                    <span className="wf-num">
                                      {formatDateTimeVi(ex.startedAt)}
                                    </span>
                                    {ex.finishedAt &&
                                      ex.finishedAt !== ex.startedAt && (
                                        <>
                                          <span> → </span>
                                          <span className="wf-num">
                                            {formatDateTimeVi(ex.finishedAt)}
                                          </span>
                                        </>
                                      )}
                                  </div>
                                </div>
                                <span className={`wf-pill ${meta.pill}`}>
                                  {meta.label}
                                </span>
                              </div>

                              <div className="mt-2 text-[12.5px] leading-[1.45] text-[#334155]">
                                {ex.detail}
                              </div>

                              {matchingApproval?.note && (
                                <div className="wfi-step-quote flex flex-wrap items-center gap-1.5">
                                  <UserBadge
                                    name={matchingApproval.actorName}
                                    role={
                                      WORKFLOW_USERS.find(
                                        (u) =>
                                          u.name === matchingApproval.actorName,
                                      )?.title
                                    }
                                    department={
                                      WORKFLOW_USERS.find(
                                        (u) =>
                                          u.name === matchingApproval.actorName,
                                      )?.department
                                    }
                                    size="xs"
                                    nameClassName="text-[12px] font-semibold text-[#111111]"
                                  />
                                  <span>{matchingApproval.note}</span>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {activeTab === "audit" && (
                  <div className="space-y-2">
                    {auditEntries.length === 0 ? (
                      <div className="wf-empty">
                        Chưa có bản ghi Audit hoặc quyết định phê duyệt nào.
                      </div>
                    ) : (
                      auditEntries.map((entry) => (
                        <div key={entry.id} className="wfi-audit-item">
                          <span
                            className={`wfi-audit-dot is-${entry.tone}`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[13px] font-semibold text-[#111111]">
                                {entry.title}
                              </span>
                              <span className="wf-num text-[11.5px] text-[#64748b]">
                                {formatDateTimeVi(entry.timestamp)}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[12.5px] text-[#475569]">
                              <strong>{entry.actor}</strong> · {entry.detail}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {activeTab === "payload" && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] text-[#64748b]">
                        Dữ liệu nghiệp vụ dùng để rẽ nhánh và xác định người duyệt.
                      </span>
                      <button
                        type="button"
                        className="wf-btn wf-btn-sm"
                        onClick={() => setShowRawJson((prev) => !prev)}
                      >
                        {showRawJson ? (
                          <>
                            <Table2 size={13} />
                            <span>Xem bảng</span>
                          </>
                        ) : (
                          <>
                            <Code2 size={13} />
                            <span>Xem JSON</span>
                          </>
                        )}
                      </button>
                    </div>

                    {showRawJson ? (
                      <pre className="wfd-json-preview">
                        <code>{JSON.stringify(instance.payload, null, 2)}</code>
                      </pre>
                    ) : payloadEntries.length === 0 ? (
                      <div className="wf-empty">Payload trống.</div>
                    ) : (
                      <div className="wfi-payload-table-wrap">
                        <table className="wfi-payload-table">
                          <thead>
                            <tr>
                              <th>Trường dữ liệu</th>
                              <th className="text-right">Giá trị</th>
                            </tr>
                          </thead>
                          <tbody>
                            {payloadEntries.map((item) => (
                              <tr key={item.key}>
                                <td>
                                  <div className="text-[13px] font-medium text-[#111111]">
                                    {item.label}
                                  </div>
                                  {item.label !== item.key && (
                                    <div className="wf-code text-[11px] text-[#64748b]">
                                      {item.key}
                                    </div>
                                  )}
                                </td>
                                <td className="wf-num text-right text-[13px] font-semibold text-[#111111]">
                                  {item.displayValue}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="wfi-footer">
              <div className="text-[12px] text-[#64748b] wf-num">
                {instance.completedAt
                  ? `Hoàn tất: ${formatDateTimeVi(instance.completedAt)}`
                  : `Khởi tạo: ${formatDateTimeVi(instance.startedAt)}`}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="wf-btn wf-btn-sm"
                  onClick={() => onOpenDesigner(instance.definitionId)}
                >
                  <PencilRuler size={13} />
                  <span>Xem luồng thiết kế</span>
                </button>
                <Button type="button" variant="outline" size="sm" onClick={onClose}>
                  Đóng
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
