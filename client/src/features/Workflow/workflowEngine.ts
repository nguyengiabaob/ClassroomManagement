import {
  WORKFLOW_USERS,
  getAllowedFieldsForModule,
  type ConditionGroup,
  type ConditionRule,
  type DirectoryUser,
  type NodeAssignment,
  type ValidationIssue,
  type WorkflowDefinition,
  type WorkflowInstance,
  type WorkflowModule,
  type WorkflowNode,
  type WorkflowStoreState,
  type WorkflowTask,
  type WorkflowVersion,
} from "./workflowTypes";

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export function formatVnd(value?: number): string {
  if (typeof value !== "number" || Number.isNaN(value)) return "—";
  return `${value.toLocaleString("vi-VN")} ₫`;
}

export function formatDateTimeVi(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function evaluateRule(
  rule: ConditionRule,
  payload: Record<string, string | number | boolean>,
): boolean {
  const rawActual = payload[rule.field];
  const actualStr =
    rawActual === undefined || rawActual === null ? "" : String(rawActual).trim();
  const expectedStr = String(rule.value ?? "").trim();

  let result = false;
  switch (rule.operator) {
    case "IsEmpty":
      result = actualStr.length === 0;
      break;
    case "IsNotEmpty":
      result = actualStr.length > 0;
      break;
    case "Equals":
      result =
        actualStr.toLowerCase() === expectedStr.toLowerCase() ||
        (actualStr !== "" &&
          expectedStr !== "" &&
          Number(actualStr) === Number(expectedStr));
      break;
    case "NotEquals":
      result = !(
        actualStr.toLowerCase() === expectedStr.toLowerCase() ||
        (actualStr !== "" &&
          expectedStr !== "" &&
          Number(actualStr) === Number(expectedStr))
      );
      break;
    case "GreaterThan":
      result = Number(rawActual) > Number(expectedStr);
      break;
    case "LessThan":
      result = Number(rawActual) < Number(expectedStr);
      break;
    case "GreaterThanOrEqual":
      result = Number(rawActual) >= Number(expectedStr);
      break;
    case "LessThanOrEqual":
      result = Number(rawActual) <= Number(expectedStr);
      break;
    case "Contains":
      result = actualStr.toLowerCase().includes(expectedStr.toLowerCase());
      break;
    case "StartsWith":
      result = actualStr.toLowerCase().startsWith(expectedStr.toLowerCase());
      break;
  }

  return rule.negate ? !result : result;
}

export function evaluateConditionGroup(
  group: ConditionGroup | undefined,
  payload: Record<string, string | number | boolean>,
): boolean {
  if (!group || group.rules.length === 0) return false;
  const results = group.rules.map((r) => evaluateRule(r, payload));
  const combined =
    group.combinator === "OR"
      ? results.some(Boolean)
      : results.every(Boolean);
  return group.negate ? !combined : combined;
}

export function buildConditionJsonPreview(group?: ConditionGroup): string {
  if (!group || group.rules.length === 0) return "{}";
  if (group.rules.length === 1 && !group.negate && !group.rules[0].negate) {
    const r = group.rules[0];
    const numeric = Number(r.value);
    const val =
      r.operator === "IsEmpty" || r.operator === "IsNotEmpty"
        ? undefined
        : r.value !== "" && !Number.isNaN(numeric) && !Number.isNaN(parseFloat(r.value))
          ? numeric
          : r.value === "true"
            ? true
            : r.value === "false"
              ? false
              : r.value;
    return JSON.stringify(
      val === undefined
        ? { field: r.field, operator: r.operator }
        : { field: r.field, operator: r.operator, value: val },
      null,
      2,
    );
  }
  return JSON.stringify(
    {
      combinator: group.combinator,
      ...(group.negate ? { not: true } : {}),
      rules: group.rules.map((r) => ({
        field: r.field,
        operator: r.operator,
        ...(r.operator === "IsEmpty" || r.operator === "IsNotEmpty"
          ? {}
          : { value: r.value }),
        ...(r.negate ? { not: true } : {}),
      })),
    },
    null,
    2,
  );
}

export function resolveApprover(
  assignment: NodeAssignment | undefined,
  context: {
    requesterId: string;
    projectCode?: string;
    payload: Record<string, string | number | boolean>;
  },
  users: DirectoryUser[] = WORKFLOW_USERS,
): { ok: boolean; user?: DirectoryUser; roleLabel?: string; error?: string } {
  if (!assignment) {
    return { ok: false, error: "Chưa cấu hình người duyệt (NodeAssignments trống)." };
  }

  const requester = users.find((u) => u.id === context.requesterId);

  switch (assignment.sourceType) {
    case "SpecificUser": {
      const target = users.find((u) => u.id === assignment.value);
      if (!target) {
        return {
          ok: false,
          error: `Không tìm thấy người dùng cụ thể (UserId = ${assignment.value || "trống"}).`,
        };
      }
      return { ok: true, user: target, roleLabel: `UserId = ${target.id}` };
    }
    case "SystemRole": {
      const target = users.find((u) => u.systemRoles.includes(assignment.value));
      if (!target) {
        return {
          ok: false,
          error: `Không có tài khoản giữ System Role "${assignment.value}".`,
        };
      }
      return { ok: true, user: target, roleLabel: assignment.value };
    }
    case "ProjectRole": {
      if (!context.projectCode) {
        return {
          ok: false,
          error: `Hồ sơ thiếu Mã dự án để xác định Project Role "${assignment.value}".`,
        };
      }
      const target = users.find(
        (u) => u.projectRoles[context.projectCode!] === assignment.value,
      );
      if (!target) {
        return {
          ok: false,
          error: `Không tìm thấy "${assignment.value}" trong dự án ${context.projectCode}.`,
        };
      }
      return {
        ok: true,
        user: target,
        roleLabel: `${assignment.value} (${context.projectCode})`,
      };
    }
    case "DepartmentHead": {
      if (!requester) {
        return { ok: false, error: "Không xác định được người tạo hồ sơ." };
      }
      const head = users.find(
        (u) =>
          u.department === requester.department &&
          u.systemRoles.includes("Department Head"),
      ) ?? users.find((u) => u.id === requester.managerId);
      if (!head) {
        return {
          ok: false,
          error: `Không tìm thấy Trưởng phòng cho bộ phận "${requester.department}".`,
        };
      }
      return { ok: true, user: head, roleLabel: `Trưởng phòng ${requester.department}` };
    }
    case "RequestOwnerManager": {
      if (!requester?.managerId) {
        return {
          ok: false,
          error: `Người đề xuất (${requester?.name || context.requesterId}) chưa có Quản lý trực tiếp.`,
        };
      }
      const mgr = users.find((u) => u.id === requester.managerId);
      if (!mgr) {
        return { ok: false, error: `Không tìm thấy quản lý trực tiếp (Id=${requester.managerId}).` };
      }
      return { ok: true, user: mgr, roleLabel: "Quản lý trực tiếp" };
    }
    case "BusinessField": {
      const rawId = String(context.payload[assignment.value] ?? "").trim();
      if (!rawId) {
        return {
          ok: false,
          error: `Trường dữ liệu "${assignment.value}" trống, không thể resolve người duyệt.`,
        };
      }
      const target = users.find((u) => u.id === rawId);
      if (!target) {
        return {
          ok: false,
          error: `Giá trị ${assignment.value} = "${rawId}" không khớp nhân sự nào.`,
        };
      }
      return { ok: true, user: target, roleLabel: `Từ trường ${assignment.value}` };
    }
  }
}

export function validateWorkflowVersion(
  version: WorkflowVersion,
  module: WorkflowModule,
  allDefinitions: WorkflowDefinition[],
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const allowedFields = new Set(
    getAllowedFieldsForModule(module).map((f) => f.key),
  );
  const startNodes = version.nodes.filter((n) => n.type === "Start");
  const endNodes = version.nodes.filter((n) => n.type === "End");

  if (startNodes.length === 0) {
    issues.push({
      id: "no-start",
      severity: "error",
      message: "Quy trình phải có ít nhất 1 node Start.",
    });
  } else if (startNodes.length > 1) {
    issues.push({
      id: "multi-start",
      severity: "error",
      nodeId: startNodes[1].id,
      message: `Chỉ được có đúng 1 node Start (hiện có ${startNodes.length}).`,
    });
  }

  if (endNodes.length === 0) {
    issues.push({
      id: "no-end",
      severity: "error",
      message: "Quy trình phải có ít nhất 1 node End.",
    });
  }

  const nodeMap = new Map(version.nodes.map((n) => [n.id, n]));
  const outgoing = new Map<string, typeof version.transitions>();
  const incoming = new Map<string, typeof version.transitions>();
  for (const n of version.nodes) {
    outgoing.set(n.id, []);
    incoming.set(n.id, []);
  }
  for (const t of version.transitions) {
    if (!nodeMap.has(t.fromNodeId) || !nodeMap.has(t.toNodeId)) {
      issues.push({
        id: `dangling-${t.id}`,
        severity: "error",
        edgeId: t.id,
        message: `Đường chuyển tiếp "${t.label || t.id}" trỏ đến node không tồn tại.`,
      });
      continue;
    }
    outgoing.get(t.fromNodeId)!.push(t);
    incoming.get(t.toNodeId)!.push(t);
  }

  // BFS reachability from Start
  if (startNodes.length === 1) {
    const visited = new Set<string>([startNodes[0].id]);
    const queue = [startNodes[0].id];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const edge of outgoing.get(curr) ?? []) {
        if (!visited.has(edge.toNodeId)) {
          visited.add(edge.toNodeId);
          queue.push(edge.toNodeId);
        }
      }
    }
    for (const n of version.nodes) {
      if (!visited.has(n.id)) {
        issues.push({
          id: `unreach-${n.id}`,
          severity: "warning",
          nodeId: n.id,
          message: `Node "${n.title}" không thể đi tới từ Start.`,
        });
      }
    }
  }

  for (const n of version.nodes) {
    const outs = outgoing.get(n.id) ?? [];
    if (n.type !== "End" && outs.length === 0) {
      issues.push({
        id: `dead-end-${n.id}`,
        severity: "error",
        nodeId: n.id,
        message: `Node "${n.title}" chưa có đường chuyển tiếp ra bước tiếp theo.`,
      });
    }
    if (n.type === "Approval") {
      if (!n.assignment) {
        issues.push({
          id: `assign-${n.id}`,
          severity: "error",
          nodeId: n.id,
          message: `Bước duyệt "${n.title}" chưa cấu hình người xử lý.`,
        });
      } else if (
        (n.assignment.sourceType === "SpecificUser" ||
          n.assignment.sourceType === "SystemRole" ||
          n.assignment.sourceType === "ProjectRole" ||
          n.assignment.sourceType === "BusinessField") &&
        !n.assignment.value.trim()
      ) {
        issues.push({
          id: `assign-val-${n.id}`,
          severity: "error",
          nodeId: n.id,
          message: `Bước duyệt "${n.title}" thiếu giá trị cho ${n.assignment.sourceType}.`,
        });
      }
      if (!n.slaHours || n.slaHours <= 0) {
        issues.push({
          id: `sla-${n.id}`,
          severity: "warning",
          nodeId: n.id,
          message: `Bước duyệt "${n.title}" chưa đặt SLA xử lý.`,
        });
      }
    }
    if (n.type === "Condition") {
      const rules = n.condition?.rules ?? [];
      if (rules.length === 0) {
        issues.push({
          id: `cond-empty-${n.id}`,
          severity: "error",
          nodeId: n.id,
          message: `Condition "${n.title}" chưa có quy tắc điều kiện nào.`,
        });
      }
      for (const r of rules) {
        if (!allowedFields.has(r.field)) {
          issues.push({
            id: `cond-field-${n.id}-${r.id}`,
            severity: "error",
            nodeId: n.id,
            message: `Trường "${r.field}" không nằm trong allow-list của module ${module}.`,
          });
        }
        if (
          r.operator !== "IsEmpty" &&
          r.operator !== "IsNotEmpty" &&
          !String(r.value ?? "").trim()
        ) {
          issues.push({
            id: `cond-val-${n.id}-${r.id}`,
            severity: "error",
            nodeId: n.id,
            message: `Điều kiện "${r.field} ${r.operator}" thiếu giá trị so sánh.`,
          });
        }
      }
      const hasTrue = outs.some((o) => o.branchType === "true");
      const hasFalse = outs.some((o) => o.branchType === "false");
      if (!hasTrue || !hasFalse) {
        issues.push({
          id: `cond-branch-${n.id}`,
          severity: "error",
          nodeId: n.id,
          message: `Condition "${n.title}" cần đủ cả nhánh TRUE (Đạt) và FALSE (Không đạt).`,
        });
      }
    }
    if (n.type === "Delay" && (!n.delay || (n.delay.mode !== "untilDate" && n.delay.amount <= 0))) {
      issues.push({
        id: `delay-${n.id}`,
        severity: "error",
        nodeId: n.id,
        message: `Delay "${n.title}" cần thời gian chờ lớn hơn 0.`,
      });
    }
    if (n.type === "SubWorkflow") {
      const targetId = n.subWorkflow?.targetDefinitionId;
      const targetDef = allDefinitions.find((d) => d.id === targetId);
      if (!targetDef || targetId === version.definitionId) {
        issues.push({
          id: `subwf-${n.id}`,
          severity: "error",
          nodeId: n.id,
          message: `Sub-workflow "${n.title}" phải chọn một quy trình con hợp lệ khác.`,
        });
      } else if (!targetDef.versions.some((v) => v.status === "Published")) {
        issues.push({
          id: `subwf-pub-${n.id}`,
          severity: "error",
          nodeId: n.id,
          message: `Quy trình con "${targetDef.name}" chưa có phiên bản Published.`,
        });
      }
    }
  }

  return issues;
}

function advanceInstance(
  state: WorkflowStoreState,
  instance: WorkflowInstance,
  version: WorkflowVersion,
  startNodeId: string,
  actor: string,
): WorkflowStoreState {
  const nodeMap = new Map<string, WorkflowNode>(
    version.nodes.map((n) => [n.id, n]),
  );
  const nextState = { ...state };
  let currId: string | undefined = startNodeId;
  let guard = 0;

  while (currId && guard < 24) {
    guard += 1;
    const node = nodeMap.get(currId);
    if (!node) {
      instance.status = "ConfigError";
      instance.errorMessage = `Không tìm thấy node ${currId} trong V${version.versionNumber}.`;
      break;
    }

    const now = new Date().toISOString();
    const outgoing = version.transitions.filter((t) => t.fromNodeId === node.id);

    if (node.type === "Start") {
      instance.executions.push({
        id: makeId("exec"),
        nodeId: node.id,
        nodeCode: node.code,
        nodeTitle: node.title,
        nodeType: node.type,
        status: "Completed",
        startedAt: now,
        finishedAt: now,
        detail: `Khởi chạy trên V${version.versionNumber}`,
      });
      currId = outgoing[0]?.toNodeId;
      continue;
    }

    if (node.type === "Condition") {
      const matched = evaluateConditionGroup(node.condition, instance.payload);
      instance.executions.push({
        id: makeId("exec"),
        nodeId: node.id,
        nodeCode: node.code,
        nodeTitle: node.title,
        nodeType: node.type,
        status: "Completed",
        startedAt: now,
        finishedAt: now,
        detail: `Đánh giá điều kiện → ${matched ? "TRUE" : "FALSE"}`,
      });
      nextState.histories = [
        {
          id: makeId("hist"),
          instanceId: instance.id,
          timestamp: now,
          actor: "Workflow Engine",
          event: `Điều kiện: ${node.title}`,
          detail: `Kết quả ${matched ? "TRUE" : "FALSE"} (khóa V${version.versionNumber})`,
          tone: "neutral",
        },
        ...nextState.histories,
      ];
      const nextEdge =
        outgoing.find((e) => e.branchType === (matched ? "true" : "false")) ??
        outgoing[0];
      currId = nextEdge?.toNodeId;
      continue;
    }

    if (node.type === "Notification") {
      instance.executions.push({
        id: makeId("exec"),
        nodeId: node.id,
        nodeCode: node.code,
        nodeTitle: node.title,
        nodeType: node.type,
        status: "Completed",
        startedAt: now,
        finishedAt: now,
        detail: node.notification?.title || "Đã phát thông báo nội bộ",
      });
      nextState.outboxEvents = [
        {
          id: makeId("evt"),
          eventType: "NotificationSent",
          instanceId: instance.id,
          payloadSummary: `${node.notification?.title || node.title} · ${instance.businessRef}`,
          status: "Published",
          createdAt: now,
        },
        ...nextState.outboxEvents,
      ];
      currId = outgoing[0]?.toNodeId;
      continue;
    }

    if (node.type === "Delay" || node.type === "Parallel" || node.type === "SubWorkflow") {
      instance.executions.push({
        id: makeId("exec"),
        nodeId: node.id,
        nodeCode: node.code,
        nodeTitle: node.title,
        nodeType: node.type,
        status: "Completed",
        startedAt: now,
        finishedAt: now,
        detail:
          node.type === "Delay"
            ? `Mô phỏng chờ ${node.delay?.amount ?? 1} ${node.delay?.mode ?? "hours"}`
            : node.type === "Parallel"
              ? `Điều phối ${outgoing.length} nhánh song song`
              : "Hoàn tất quy trình con (mô phỏng)",
      });
      currId = outgoing[0]?.toNodeId;
      continue;
    }

    if (node.type === "Approval") {
      const resolved = resolveApprover(node.assignment, {
        requesterId: instance.requesterId,
        projectCode: instance.projectCode,
        payload: instance.payload,
      });

      if (!resolved.ok || !resolved.user) {
        const errMsg = resolved.error ?? "Không xác định được người duyệt.";
        instance.status = "ConfigError";
        instance.currentNodeId = node.id;
        instance.errorMessage = errMsg;
        instance.executions.push({
          id: makeId("exec"),
          nodeId: node.id,
          nodeCode: node.code,
          nodeTitle: node.title,
          nodeType: node.type,
          status: "Error",
          startedAt: now,
          detail: errMsg,
        });
        nextState.histories = [
          {
            id: makeId("hist"),
            instanceId: instance.id,
            timestamp: now,
            actor: "Workflow Engine",
            event: "Lỗi cấu hình người duyệt",
            detail: `${node.title}: ${errMsg} — Không tự động bỏ qua bước.`,
            tone: "negative",
          },
          ...nextState.histories,
        ];
        nextState.outboxEvents = [
          {
            id: makeId("evt"),
            eventType: "ConfigErrorRaised",
            instanceId: instance.id,
            payloadSummary: `${instance.code} lỗi tại "${node.title}"`,
            status: "Pending",
            createdAt: now,
          },
          ...nextState.outboxEvents,
        ];
        return nextState;
      }

      // Check active delegation
      const delegation = nextState.delegations.find(
        (d) =>
          d.active &&
          d.fromUserId === resolved.user.id &&
          (d.module === "All" || d.module === instance.module),
      );
      const assigneeId = delegation ? delegation.toUserId : resolved.user.id;
      const assigneeName = delegation ? delegation.toUserName : resolved.user.name;
      const dueDate = new Date(Date.now() + (node.slaHours ?? 24) * 3600_000).toISOString();

      const task: WorkflowTask = {
        id: makeId("task"),
        code: `WT-${String(nextState.tasks.length + 101)}`,
        instanceId: instance.id,
        definitionCode: instance.definitionCode,
        definitionName: instance.definitionName,
        versionNumber: instance.versionNumber,
        nodeId: node.id,
        nodeTitle: node.title,
        assigneeId,
        assigneeName,
        assigneeRoleLabel: resolved.roleLabel,
        delegatedFromName: delegation ? resolved.user.name : undefined,
        businessRef: instance.businessRef,
        businessTitle: instance.businessTitle,
        totalAmount:
          typeof instance.payload["Request.TotalAmount"] === "number"
            ? (instance.payload["Request.TotalAmount"] as number)
            : undefined,
        status: "Pending",
        dueAt: dueDate,
        createdAt: now,
      };
      nextState.tasks = [task, ...nextState.tasks];
      instance.currentNodeId = node.id;
      instance.status = "Running";
      instance.executions.push({
        id: makeId("exec"),
        nodeId: node.id,
        nodeCode: node.code,
        nodeTitle: node.title,
        nodeType: node.type,
        status: "Waiting",
        startedAt: now,
        detail: delegation
          ? `Giao cho ${assigneeName} (ủy quyền từ ${resolved.user.name})`
          : `Giao cho ${assigneeName} (${resolved.roleLabel})`,
      });
      nextState.histories = [
        {
          id: makeId("hist"),
          instanceId: instance.id,
          timestamp: now,
          actor,
          event: `Tạo task ${task.code}`,
          detail: `${node.title} → ${assigneeName}${delegation ? ` (ủy quyền từ ${resolved.user.name})` : ""}`,
          tone: "neutral",
        },
        ...nextState.histories,
      ];
      nextState.outboxEvents = [
        {
          id: makeId("evt"),
          eventType: "TaskAssigned",
          instanceId: instance.id,
          payloadSummary: `${task.code} → ${assigneeName}`,
          status: "Published",
          createdAt: now,
        },
        ...nextState.outboxEvents,
      ];
      return nextState;
    }

    if (node.type === "End") {
      const outcome = node.endOutcome ?? "Approved";
      instance.status =
        outcome === "Rejected"
          ? "Rejected"
          : outcome === "Returned"
            ? "Returned"
            : "Completed";
      instance.currentNodeId = node.id;
      instance.completedAt = now;
      instance.executions.push({
        id: makeId("exec"),
        nodeId: node.id,
        nodeCode: node.code,
        nodeTitle: node.title,
        nodeType: node.type,
        status: "Completed",
        startedAt: now,
        finishedAt: now,
        detail: `Kết thúc (${instance.status})`,
      });
      nextState.histories = [
        {
          id: makeId("hist"),
          instanceId: instance.id,
          timestamp: now,
          actor: "Workflow Engine",
          event: `Hoàn tất quy trình (${instance.status})`,
          detail: `${instance.businessRef} đã chạy hết luồng V${version.versionNumber}.`,
          tone: instance.status === "Completed" ? "positive" : "warning",
        },
        ...nextState.histories,
      ];
      nextState.outboxEvents = [
        {
          id: makeId("evt"),
          eventType: "WorkflowCompleted",
          instanceId: instance.id,
          payloadSummary: `${instance.code} → ${instance.status}`,
          status: "Published",
          createdAt: now,
        },
        ...nextState.outboxEvents,
      ];
      return nextState;
    }

    currId = outgoing[0]?.toNodeId;
  }

  return nextState;
}

export function startWorkflowInstance(
  state: WorkflowStoreState,
  input: {
    definitionId: string;
    businessRef: string;
    businessTitle: string;
    requesterId: string;
    projectCode?: string;
    payload: Record<string, string | number | boolean>;
  },
): { state: WorkflowStoreState; instance?: WorkflowInstance; error?: string } {
  const def = state.definitions.find((d) => d.id === input.definitionId);
  if (!def) return { state, error: "Không tìm thấy định nghĩa quy trình." };
  const published = def.versions.find((v) => v.status === "Published");
  if (!published) {
    return { state, error: "Quy trình chưa có phiên bản Published để chạy." };
  }
  const startNode = published.nodes.find((n) => n.type === "Start");
  if (!startNode) {
    return { state, error: "Phiên bản Published thiếu node Start." };
  }
  const requester = WORKFLOW_USERS.find((u) => u.id === input.requesterId) ?? WORKFLOW_USERS[0];
  const now = new Date().toISOString();
  const instance: WorkflowInstance = {
    id: makeId("inst"),
    code: `INST-2026-${String(state.instances.length + 101).padStart(4, "0")}`,
    definitionId: def.id,
    definitionCode: def.code,
    definitionName: def.name,
    module: def.module,
    versionId: published.id,
    versionNumber: published.versionNumber,
    businessRef: input.businessRef.trim() || `REF-${Date.now().toString().slice(-5)}`,
    businessTitle: input.businessTitle.trim() || def.name,
    requesterId: requester.id,
    requesterName: requester.name,
    requesterDepartment: requester.department,
    projectCode: input.projectCode,
    payload: {
      ...input.payload,
      "Requester.Department": requester.department,
    },
    status: "Running",
    startedAt: now,
    updatedAt: now,
    executions: [],
  };

  let nextState: WorkflowStoreState = {
    ...state,
    instances: [instance, ...state.instances],
    histories: [
      {
        id: makeId("hist"),
        instanceId: instance.id,
        timestamp: now,
        actor: requester.name,
        event: `Khởi tạo ${instance.code}`,
        detail: `Áp dụng ${def.code} V${published.versionNumber} cho ${instance.businessRef}`,
        tone: "neutral",
      },
      ...state.histories,
    ],
    outboxEvents: [
      {
        id: makeId("evt"),
        eventType: "WorkflowStarted",
        instanceId: instance.id,
        payloadSummary: `${instance.code} (${def.code} V${published.versionNumber})`,
        status: "Published",
        createdAt: now,
      },
      ...state.outboxEvents,
    ],
  };

  nextState = advanceInstance(
    nextState,
    instance,
    published,
    startNode.id,
    requester.name,
  );
  nextState.instances = nextState.instances.map((i) =>
    i.id === instance.id ? { ...instance, updatedAt: new Date().toISOString() } : i,
  );
  return { state: nextState, instance };
}

export function processTaskDecision(
  state: WorkflowStoreState,
  taskId: string,
  decision: "Approved" | "Rejected" | "Returned",
  note: string,
  actorName: string,
): { state: WorkflowStoreState; error?: string } {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task || task.status !== "Pending") {
    return { state, error: "Task không tồn tại hoặc đã được xử lý." };
  }
  const origInst = state.instances.find((i) => i.id === task.instanceId);
  if (!origInst) return { state, error: "Không tìm thấy Workflow Instance." };

  const def = state.definitions.find((d) => d.id === origInst.definitionId);
  const lockedVersion = def?.versions.find((v) => v.id === origInst.versionId);
  if (!lockedVersion) {
    return { state, error: `Không tìm thấy phiên bản khóa V${origInst.versionNumber}.` };
  }

  const now = new Date().toISOString();
  const instance: WorkflowInstance = {
    ...origInst,
    executions: origInst.executions.map((e) =>
      e.nodeId === task.nodeId && e.status === "Waiting"
        ? {
            ...e,
            status: "Completed",
            finishedAt: now,
            detail: `${actorName}: ${decision}${note ? ` — ${note}` : ""}`,
          }
        : e,
    ),
    updatedAt: now,
  };

  let nextState: WorkflowStoreState = {
    ...state,
    tasks: state.tasks.map((t) =>
      t.id === taskId
        ? { ...t, status: decision, decidedAt: now, decisionNote: note }
        : t,
    ),
    approvals: [
      {
        id: makeId("appr"),
        taskId: task.id,
        instanceId: instance.id,
        nodeTitle: task.nodeTitle,
        actorName,
        decision,
        note: note || "—",
        decidedAt: now,
      },
      ...state.approvals,
    ],
    histories: [
      {
        id: makeId("hist"),
        instanceId: instance.id,
        timestamp: now,
        actor: actorName,
        event: `${decision}: ${task.nodeTitle}`,
        detail: `${task.code} · V${lockedVersion.versionNumber}${note ? ` — ${note}` : ""}`,
        tone:
          decision === "Approved"
            ? "positive"
            : decision === "Rejected"
              ? "negative"
              : "warning",
      },
      ...state.histories,
    ],
    outboxEvents: [
      {
        id: makeId("evt"),
        eventType: decision === "Approved" ? "TaskApproved" : "TaskRejected",
        instanceId: instance.id,
        payloadSummary: `${task.code} ${decision} by ${actorName}`,
        status: "Published",
        createdAt: now,
      },
      ...state.outboxEvents,
    ],
    instances: state.instances.map((i) => (i.id === instance.id ? instance : i)),
  };

  if (decision === "Approved") {
    const outgoing = lockedVersion.transitions.filter(
      (t) => t.fromNodeId === task.nodeId,
    );
    const nextEdge = outgoing.find((e) => e.branchType === "default") ?? outgoing[0];
    if (!nextEdge) {
      instance.status = "Completed";
      instance.completedAt = now;
    } else {
      nextState = advanceInstance(
        nextState,
        instance,
        lockedVersion,
        nextEdge.toNodeId,
        actorName,
      );
    }
  } else if (decision === "Rejected") {
    instance.status = "Rejected";
    instance.completedAt = now;
  } else {
    instance.status = "Returned";
    instance.completedAt = now;
  }

  nextState.instances = nextState.instances.map((i) =>
    i.id === instance.id ? instance : i,
  );
  return { state: nextState };
}

