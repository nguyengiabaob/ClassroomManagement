import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Plus,
  ShieldAlert,
  Trash2,
} from "lucide-react";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { buildConditionJsonPreview } from "./workflowEngine";
import {
  APPROVER_SOURCE_OPTIONS,
  NODE_CATALOG_MAP,
  OPERATOR_OPTIONS,
  PROJECT_ROLE_OPTIONS,
  SYSTEM_ROLE_OPTIONS,
  WORKFLOW_USERS,
  getAllowedFieldsForModule,
  type ApproverSourceType,
  type ConditionCombinator,
  type ConditionOperator,
  type DelayUnit,
  type TransitionBranchType,
  type ValidationIssue,
  type WorkflowDefinition,
  type WorkflowModule,
  type WorkflowNode,
  type WorkflowTransition,
  type WorkflowVersion,
} from "./workflowTypes";

interface WorkflowPropertiesPanelProps {
  definition: WorkflowDefinition;
  version: WorkflowVersion;
  allDefinitions: WorkflowDefinition[];
  selectedNode: WorkflowNode | null;
  selectedEdge: WorkflowTransition | null;
  issues: ValidationIssue[];
  readOnly: boolean;
  onUpdateNode: (nodeId: string, updater: (node: WorkflowNode) => WorkflowNode) => void;
  onDeleteNode: (nodeId: string) => void;
  onUpdateEdge: (
    edgeId: string,
    patch: Partial<Pick<WorkflowTransition, "label" | "branchType" | "toNodeId">>,
  ) => void;
  onDeleteEdge: (edgeId: string) => void;
  onUpdateChangeNote: (note: string) => void;
  onFocusIssue: (issue: ValidationIssue) => void;
}

export function WorkflowPropertiesPanel({
  definition,
  version,
  allDefinitions,
  selectedNode,
  selectedEdge,
  issues,
  readOnly,
  onUpdateNode,
  onDeleteNode,
  onUpdateEdge,
  onDeleteEdge,
  onUpdateChangeNote,
  onFocusIssue,
}: WorkflowPropertiesPanelProps) {
  const allowedFields = getAllowedFieldsForModule(definition.module as WorkflowModule);
  const approverFields = allowedFields.filter((f) => f.isApproverField);
  const publishedSubWorkflows = allDefinitions.filter(
    (d) =>
      d.id !== definition.id &&
      d.versions.some((v) => v.status === "Published"),
  );

  if (selectedEdge) {
    return (
      <aside className="wfd-props" aria-label="Cấu hình đường nối">
        <div>
          <h3 className="wfd-panel-heading">Cấu hình đường chuyển tiếp</h3>
          <p className="mt-1 text-xs text-[#64748b]">
            Kết nối từ{" "}
            <strong>
              {version.nodes.find((n) => n.id === selectedEdge.fromNodeId)?.title ?? "—"}
            </strong>
          </p>
        </div>

        <div className="wfd-field">
          <label className="wfd-label" htmlFor="edge-label">
            Nhãn hiển thị trên sơ đồ
          </label>
          <Input
            id="edge-label"
            disabled={readOnly}
            value={selectedEdge.label}
            placeholder="Ví dụ: TRUE (>= 100tr), Đạt, Trả lại..."
            onChange={(e) => onUpdateEdge(selectedEdge.id, { label: e.target.value })}
          />
        </div>

        <div className="wfd-field">
          <label className="wfd-label">Loại nhánh</label>
          <Select
            disabled={readOnly}
            value={selectedEdge.branchType}
            onValueChange={(val) =>
              val &&
              onUpdateEdge(selectedEdge.id, {
                branchType: val as TransitionBranchType,
              })
            }
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">Default (Tuần tự)</SelectItem>
              <SelectItem value="true">TRUE (Đạt điều kiện)</SelectItem>
              <SelectItem value="false">FALSE (Không đạt)</SelectItem>
              <SelectItem value="parallel">Parallel (Nhánh song song)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="wfd-field">
          <label className="wfd-label">Node đích</label>
          <Select
            disabled={readOnly}
            value={selectedEdge.toNodeId}
            onValueChange={(val) =>
              val && onUpdateEdge(selectedEdge.id, { toNodeId: val })
            }
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {version.nodes
                .filter((n) => n.id !== selectedEdge.fromNodeId && n.type !== "Start")
                .map((n) => (
                  <SelectItem key={n.id} value={n.id}>
                    {n.title} ({n.code})
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>

        {!readOnly && (
          <button
            type="button"
            className="wf-btn wf-btn-danger mt-auto"
            onClick={() => onDeleteEdge(selectedEdge.id)}
          >
            <Trash2 size={14} />
            Xóa đường nối
          </button>
        )}
      </aside>
    );
  }

  if (selectedNode) {
    const meta = NODE_CATALOG_MAP[selectedNode.type];
    const cond = selectedNode.condition ?? { combinator: "AND" as const, rules: [] };

    return (
      <aside className="wfd-props" aria-label="Cấu hình node">
        <div>
          <span
            className="wf-pill mb-1.5"
            style={{
              backgroundColor: meta.softBg,
              borderColor: meta.borderColor,
              color: meta.accentColor,
            }}
          >
            {meta.label} · {selectedNode.code}
          </span>
          <h3 className="wfd-panel-heading">Cấu hình bước</h3>
        </div>

        <div className="wfd-field">
          <label className="wfd-label" htmlFor="node-title">
            Tên bước
          </label>
          <Input
            id="node-title"
            disabled={readOnly}
            value={selectedNode.title}
            onChange={(e) =>
              onUpdateNode(selectedNode.id, (n) => ({ ...n, title: e.target.value }))
            }
          />
        </div>

        <div className="wfd-field">
          <label className="wfd-label" htmlFor="node-desc">
            Mô tả / hướng dẫn
          </label>
          <Textarea
            id="node-desc"
            rows={2}
            disabled={readOnly}
            value={selectedNode.description ?? ""}
            onChange={(e) =>
              onUpdateNode(selectedNode.id, (n) => ({
                ...n,
                description: e.target.value,
              }))
            }
          />
        </div>

        {selectedNode.type === "Approval" && (
          <div className="wfd-prop-section">
            <h4 className="wfd-panel-heading">Người duyệt (NodeAssignments)</h4>

            <div className="wfd-field">
              <label className="wfd-label">Nguồn xác định người xử lý</label>
              <Select
                disabled={readOnly}
                value={selectedNode.assignment?.sourceType ?? "SystemRole"}
                onValueChange={(val) => {
                  if (!val) return;
                  const sourceType = val as ApproverSourceType;
                  const defaultVal =
                    sourceType === "SpecificUser"
                      ? WORKFLOW_USERS[0].id
                      : sourceType === "SystemRole"
                        ? SYSTEM_ROLE_OPTIONS[0]
                        : sourceType === "ProjectRole"
                          ? PROJECT_ROLE_OPTIONS[0]
                          : sourceType === "BusinessField"
                            ? approverFields[0]?.key ?? ""
                            : "";
                  onUpdateNode(selectedNode.id, (n) => ({
                    ...n,
                    assignment: {
                      sourceType,
                      value: defaultVal,
                      failIfUnresolved: true,
                    },
                  }));
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {APPROVER_SOURCE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedNode.assignment?.sourceType === "SpecificUser" && (
              <div className="wfd-field">
                <label className="wfd-label">Chọn nhân sự</label>
                <Select
                  disabled={readOnly}
                  value={selectedNode.assignment.value}
                  onValueChange={(val) =>
                    val &&
                    onUpdateNode(selectedNode.id, (n) => ({
                      ...n,
                      assignment: { ...n.assignment!, value: val },
                    }))
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WORKFLOW_USERS.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.name} · {u.title} (Id={u.id})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {selectedNode.assignment?.sourceType === "SystemRole" && (
              <div className="wfd-field">
                <label className="wfd-label">Vai trò hệ thống</label>
                <Select
                  disabled={readOnly}
                  value={selectedNode.assignment.value}
                  onValueChange={(val) =>
                    val &&
                    onUpdateNode(selectedNode.id, (n) => ({
                      ...n,
                      assignment: { ...n.assignment!, value: val },
                    }))
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SYSTEM_ROLE_OPTIONS.map((role) => (
                      <SelectItem key={role} value={role}>
                        {role}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {selectedNode.assignment?.sourceType === "ProjectRole" && (
              <div className="wfd-field">
                <label className="wfd-label">Vai trò trong dự án</label>
                <Select
                  disabled={readOnly}
                  value={selectedNode.assignment.value}
                  onValueChange={(val) =>
                    val &&
                    onUpdateNode(selectedNode.id, (n) => ({
                      ...n,
                      assignment: { ...n.assignment!, value: val },
                    }))
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROJECT_ROLE_OPTIONS.map((role) => (
                      <SelectItem key={role} value={role}>
                        {role}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {selectedNode.assignment?.sourceType === "BusinessField" && (
              <div className="wfd-field">
                <label className="wfd-label">Trường dữ liệu chỉ định</label>
                {approverFields.length > 0 ? (
                  <Select
                    disabled={readOnly}
                    value={selectedNode.assignment.value}
                    onValueChange={(val) =>
                      val &&
                      onUpdateNode(selectedNode.id, (n) => ({
                        ...n,
                        assignment: { ...n.assignment!, value: val },
                      }))
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {approverFields.map((f) => (
                        <SelectItem key={f.key} value={f.key}>
                          {f.key}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <p className="text-xs text-[#92400e]">
                    Module {definition.module} chưa đăng ký trường người duyệt chỉ định.
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div className="wfd-field">
                <label className="wfd-label" htmlFor="node-sla">
                  Thời hạn SLA (giờ)
                </label>
                <Input
                  id="node-sla"
                  type="number"
                  min={1}
                  disabled={readOnly}
                  value={selectedNode.slaHours ?? 24}
                  onChange={(e) =>
                    onUpdateNode(selectedNode.id, (n) => ({
                      ...n,
                      slaHours: Number(e.target.value) || 0,
                    }))
                  }
                />
              </div>
              <div className="wfd-field">
                <label className="wfd-label">Khi quá hạn</label>
                <Select
                  disabled={readOnly}
                  value={selectedNode.overdueAction ?? "Remind"}
                  onValueChange={(val) =>
                    val &&
                    onUpdateNode(selectedNode.id, (n) => ({
                      ...n,
                      overdueAction: val as WorkflowNode["overdueAction"],
                    }))
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Remind">Nhắc nhở</SelectItem>
                    <SelectItem value="Escalate">Báo cấp trên</SelectItem>
                    <SelectItem value="FlagOverdue">Đánh dấu quá hạn</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-[#e6ce9e] bg-[#fcf9f2] p-2.5 text-[11.5px] text-[#855f1b]">
              <ShieldAlert size={14} className="mt-0.5 shrink-0" />
              <span>
                Nếu backend không resolve được người duyệt, instance sẽ dừng với lỗi{" "}
                <strong>ConfigError</strong> (không tự động bỏ qua).
              </span>
            </div>
          </div>
        )}

        {selectedNode.type === "Condition" && (
          <div className="wfd-prop-section">
            <div className="flex items-center justify-between gap-2">
              <h4 className="wfd-panel-heading">Condition Builder</h4>
              <div className="flex items-center gap-1.5">
                <Select
                  disabled={readOnly}
                  value={cond.combinator}
                  onValueChange={(val) =>
                    val &&
                    onUpdateNode(selectedNode.id, (n) => ({
                      ...n,
                      condition: { ...cond, combinator: val as ConditionCombinator },
                    }))
                  }
                >
                  <SelectTrigger size="sm" className="w-[74px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="AND">AND</SelectItem>
                    <SelectItem value="OR">OR</SelectItem>
                  </SelectContent>
                </Select>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`wf-btn wf-btn-sm ${cond.negate ? "wf-btn-brand" : ""}`}
                  onClick={() =>
                    onUpdateNode(selectedNode.id, (n) => ({
                      ...n,
                      condition: { ...cond, negate: !cond.negate },
                    }))
                  }
                >
                  NOT
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {cond.rules.map((rule) => {
                const opMeta = OPERATOR_OPTIONS.find((o) => o.value === rule.operator);
                return (
                  <div key={rule.id} className="wfd-rule-card">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#64748b]">
                        Trường allow-list ({definition.module})
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={readOnly}
                          className={`wf-btn wf-btn-sm h-6 px-1.5 text-[10.5px] ${
                            rule.negate ? "wf-btn-brand" : ""
                          }`}
                          onClick={() =>
                            onUpdateNode(selectedNode.id, (n) => ({
                              ...n,
                              condition: {
                                ...cond,
                                rules: cond.rules.map((r) =>
                                  r.id === rule.id ? { ...r, negate: !r.negate } : r,
                                ),
                              },
                            }))
                          }
                        >
                          NOT
                        </button>
                        {!readOnly && (
                          <button
                            type="button"
                            className="wf-btn wf-btn-sm wf-btn-danger h-6 w-6 p-0"
                            aria-label="Xóa điều kiện"
                            onClick={() =>
                              onUpdateNode(selectedNode.id, (n) => ({
                                ...n,
                                condition: {
                                  ...cond,
                                  rules: cond.rules.filter((r) => r.id !== rule.id),
                                },
                              }))
                            }
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    </div>

                    <Select
                      disabled={readOnly}
                      value={rule.field}
                      onValueChange={(val) =>
                        val &&
                        onUpdateNode(selectedNode.id, (n) => ({
                          ...n,
                          condition: {
                            ...cond,
                            rules: cond.rules.map((r) =>
                              r.id === rule.id ? { ...r, field: val } : r,
                            ),
                          },
                        }))
                      }
                    >
                      <SelectTrigger size="sm" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {allowedFields.map((f) => (
                          <SelectItem key={f.key} value={f.key}>
                            {f.key}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Select
                      disabled={readOnly}
                      value={rule.operator}
                      onValueChange={(val) =>
                        val &&
                        onUpdateNode(selectedNode.id, (n) => ({
                          ...n,
                          condition: {
                            ...cond,
                            rules: cond.rules.map((r) =>
                              r.id === rule.id
                                ? { ...r, operator: val as ConditionOperator }
                                : r,
                            ),
                          },
                        }))
                      }
                    >
                      <SelectTrigger size="sm" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {OPERATOR_OPTIONS.map((op) => (
                          <SelectItem key={op.value} value={op.value}>
                            {op.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    {opMeta?.needsValue !== false && (
                      <Input
                        disabled={readOnly}
                        className="h-8 text-xs"
                        placeholder="Giá trị so sánh..."
                        value={rule.value}
                        onChange={(e) =>
                          onUpdateNode(selectedNode.id, (n) => ({
                            ...n,
                            condition: {
                              ...cond,
                              rules: cond.rules.map((r) =>
                                r.id === rule.id ? { ...r, value: e.target.value } : r,
                              ),
                            },
                          }))
                        }
                      />
                    )}
                  </div>
                );
              })}

              {!readOnly && (
                <button
                  type="button"
                  className="wf-btn wf-btn-sm wf-btn-action"
                  onClick={() =>
                    onUpdateNode(selectedNode.id, (n) => ({
                      ...n,
                      condition: {
                        ...cond,
                        rules: [
                          ...cond.rules,
                          {
                            id: `r-${Date.now()}`,
                            field: allowedFields[0]?.key ?? "Requester.Department",
                            operator: "GreaterThanOrEqual",
                            value: "",
                          },
                        ],
                      },
                    }))
                  }
                >
                  <Plus size={13} />
                  Thêm quy tắc
                </button>
              )}
            </div>

            <div className="wfd-field">
              <span className="wfd-label">JSON rule preview</span>
              <pre className="wfd-json-preview">
                <code>{buildConditionJsonPreview(cond)}</code>
              </pre>
            </div>
          </div>
        )}

        {selectedNode.type === "Notification" && (
          <div className="wfd-prop-section">
            <h4 className="wfd-panel-heading">Nội dung thông báo</h4>
            <div className="wfd-field">
              <label className="wfd-label" htmlFor="notify-title">
                Tiêu đề
              </label>
              <Input
                id="notify-title"
                disabled={readOnly}
                value={selectedNode.notification?.title ?? ""}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, (n) => ({
                    ...n,
                    notification: {
                      title: e.target.value,
                      message: n.notification?.message ?? "",
                      recipientType: n.notification?.recipientType ?? "Requester",
                    },
                  }))
                }
              />
            </div>
            <div className="wfd-field">
              <label className="wfd-label" htmlFor="notify-msg">
                Nội dung
              </label>
              <Textarea
                id="notify-msg"
                rows={3}
                disabled={readOnly}
                value={selectedNode.notification?.message ?? ""}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, (n) => ({
                    ...n,
                    notification: {
                      title: n.notification?.title ?? "",
                      message: e.target.value,
                      recipientType: n.notification?.recipientType ?? "Requester",
                    },
                  }))
                }
              />
            </div>
          </div>
        )}

        {selectedNode.type === "Delay" && (
          <div className="wfd-prop-section">
            <h4 className="wfd-panel-heading">Thời gian chờ (Delay)</h4>
            <div className="grid grid-cols-2 gap-2">
              <div className="wfd-field">
                <label className="wfd-label" htmlFor="delay-val">
                  Giá trị
                </label>
                <Input
                  id="delay-val"
                  type="number"
                  min={1}
                  disabled={readOnly}
                  value={selectedNode.delay?.amount ?? 2}
                  onChange={(e) =>
                    onUpdateNode(selectedNode.id, (n) => ({
                      ...n,
                      delay: {
                        mode: n.delay?.mode ?? "hours",
                        amount: Number(e.target.value) || 0,
                      },
                    }))
                  }
                />
              </div>
              <div className="wfd-field">
                <label className="wfd-label">Đơn vị</label>
                <Select
                  disabled={readOnly}
                  value={selectedNode.delay?.mode ?? "hours"}
                  onValueChange={(val) =>
                    val &&
                    onUpdateNode(selectedNode.id, (n) => ({
                      ...n,
                      delay: {
                        mode: val as DelayUnit,
                        amount: n.delay?.amount ?? 2,
                      },
                    }))
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="minutes">Phút</SelectItem>
                    <SelectItem value="hours">Giờ</SelectItem>
                    <SelectItem value="days">Ngày</SelectItem>
                    <SelectItem value="untilDate">Ngày cụ thể</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        )}

        {selectedNode.type === "SubWorkflow" && (
          <div className="wfd-prop-section">
            <h4 className="wfd-panel-heading">Quy trình con (Published)</h4>
            <Select
              disabled={readOnly}
              value={selectedNode.subWorkflow?.targetDefinitionId ?? ""}
              onValueChange={(val) =>
                val &&
                onUpdateNode(selectedNode.id, (n) => ({
                  ...n,
                  subWorkflow: { targetDefinitionId: val },
                }))
              }
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Chọn quy trình con..." />
              </SelectTrigger>
              <SelectContent>
                {publishedSubWorkflows.map((wf) => (
                  <SelectItem key={wf.id} value={wf.id}>
                    {wf.code} · {wf.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {selectedNode.type === "End" && (
          <div className="wfd-prop-section">
            <h4 className="wfd-panel-heading">Trạng thái kết thúc</h4>
            <Select
              disabled={readOnly}
              value={selectedNode.endOutcome ?? "Approved"}
              onValueChange={(val) =>
                val &&
                onUpdateNode(selectedNode.id, (n) => ({
                  ...n,
                  endOutcome: val as WorkflowNode["endOutcome"],
                }))
              }
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Approved">Completed (Đã duyệt)</SelectItem>
                <SelectItem value="Rejected">Rejected (Từ chối)</SelectItem>
                <SelectItem value="Returned">Returned (Trả lại)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}

        {!readOnly && selectedNode.type !== "Start" && (
          <button
            type="button"
            className="wf-btn wf-btn-danger mt-auto"
            onClick={() => onDeleteNode(selectedNode.id)}
          >
            <Trash2 size={14} />
            Xóa node này
          </button>
        )}
      </aside>
    );
  }

  return (
    <aside className="wfd-props" aria-label="Thông tin phiên bản & kiểm tra">
      <div>
        <h3 className="wfd-panel-heading">Thông tin phiên bản</h3>
        <p className="mt-1 text-xs text-[#64748b]">
          Chọn một node hoặc đường nối trên canvas để chỉnh sửa cấu hình.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg border border-[#e6e4de] bg-[#fcfcfb] p-2.5">
          <div className="text-[#64748b]">Mã quy trình</div>
          <div className="wf-code mt-0.5 font-semibold">{definition.code}</div>
        </div>
        <div className="rounded-lg border border-[#e6e4de] bg-[#fcfcfb] p-2.5">
          <div className="text-[#64748b]">Module</div>
          <div className="mt-0.5 font-semibold text-[#111111]">{definition.module}</div>
        </div>
        <div className="rounded-lg border border-[#e6e4de] bg-[#fcfcfb] p-2.5">
          <div className="text-[#64748b]">Số node</div>
          <div className="wf-num mt-0.5 font-semibold text-[#111111]">
            {version.nodes.length}
          </div>
        </div>
        <div className="rounded-lg border border-[#e6e4de] bg-[#fcfcfb] p-2.5">
          <div className="text-[#64748b]">Đường nối</div>
          <div className="wf-num mt-0.5 font-semibold text-[#111111]">
            {version.transitions.length}
          </div>
        </div>
      </div>

      <div className="wfd-field">
        <label className="wfd-label" htmlFor="wf-change-note">
          Ghi chú thay đổi phiên bản V{version.versionNumber}
        </label>
        <Textarea
          id="wf-change-note"
          rows={3}
          disabled={readOnly}
          value={version.changeNote}
          onChange={(e) => onUpdateChangeNote(e.target.value)}
        />
      </div>

      <div className="wfd-prop-section">
        <h4 className="wfd-panel-heading">Kết quả Validation ({issues.length})</h4>
        {issues.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-[#b7ebd1] bg-[#e8f7ee] p-3 text-xs font-medium text-[#0f5c34]">
            <CheckCircle2 size={15} />
            Cấu hình hợp lệ — sẵn sàng phát hành.
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {issues.map((issue) => (
              <button
                key={issue.id}
                type="button"
                className={`wfd-issue-item ${issue.severity === "warning" ? "is-warning" : ""}`}
                onClick={() => onFocusIssue(issue)}
              >
                {issue.severity === "error" ? (
                  <AlertCircle size={14} className="mt-0.5 shrink-0" />
                ) : (
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                )}
                <span>{issue.message}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
