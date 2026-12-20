export type WorkflowModule =
  | "Inventory"
  | "Document"
  | "Project"
  | "Finance"
  | "HR"
  | "Work";

export type WorkflowLifecycleStatus =
  | "Draft"
  | "Validating"
  | "Published"
  | "Archived";

export type WorkflowNodeType =
  | "Start"
  | "Approval"
  | "Condition"
  | "Notification"
  | "End"
  | "Parallel"
  | "Delay"
  | "SubWorkflow";

export type NodePriority = "P0" | "P1" | "P2";

export type ApproverSourceType =
  | "SpecificUser"
  | "SystemRole"
  | "ProjectRole"
  | "DepartmentHead"
  | "RequestOwnerManager"
  | "BusinessField";

export type ConditionOperator =
  | "Equals"
  | "NotEquals"
  | "GreaterThan"
  | "LessThan"
  | "GreaterThanOrEqual"
  | "LessThanOrEqual"
  | "Contains"
  | "StartsWith"
  | "IsEmpty"
  | "IsNotEmpty";

export type ConditionCombinator = "AND" | "OR";

export type CompletionAction =
  | "Advance"
  | "Complete"
  | "Reject"
  | "ReturnToRequester";

export type DelayUnit = "minutes" | "hours" | "days" | "untilDate";

export type TransitionBranchType = "default" | "true" | "false" | "parallel";

export type InstanceStatus =
  | "Running"
  | "Completed"
  | "Rejected"
  | "Returned"
  | "ConfigError";

export type TaskStatus = "Pending" | "Approved" | "Rejected" | "Returned" | "Delegated";

export interface WorkflowFieldDef {
  key: string;
  label: string;
  module: WorkflowModule;
  type: "number" | "string" | "boolean";
  example: string;
  isApproverField?: boolean;
}

export interface NodeCatalogEntry {
  type: WorkflowNodeType;
  label: string;
  shortDesc: string;
  priority: NodePriority;
  accentColor: string;
  softBg: string;
  borderColor: string;
}

export interface ConditionRule {
  id: string;
  field: string;
  operator: ConditionOperator;
  value: string;
  negate?: boolean;
}

export interface ConditionGroup {
  combinator: ConditionCombinator;
  negate?: boolean;
  rules: ConditionRule[];
}

export interface NodeAssignment {
  sourceType: ApproverSourceType;
  value: string;
  failIfUnresolved: true;
}

export interface NotificationConfig {
  title: string;
  message: string;
  recipientType: "Requester" | "Approver" | "SystemRole" | "SpecificUser";
  recipientValue?: string;
}

export interface DelayConfig {
  mode: DelayUnit;
  amount: number;
  untilIso?: string;
}

export interface SubWorkflowConfig {
  targetDefinitionId: string;
}

export interface WorkflowNode {
  id: string;
  code: string;
  type: WorkflowNodeType;
  title: string;
  description?: string;
  x: number;
  y: number;
  slaHours?: number;
  overdueAction?: "Remind" | "Escalate" | "FlagOverdue";
  completionAction?: CompletionAction;
  endOutcome?: "Approved" | "Rejected" | "Returned";
  assignment?: NodeAssignment;
  condition?: ConditionGroup;
  notification?: NotificationConfig;
  delay?: DelayConfig;
  subWorkflow?: SubWorkflowConfig;
}

export interface WorkflowTransition {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  label: string;
  branchType: TransitionBranchType;
}

export interface WorkflowVersion {
  id: string;
  definitionId: string;
  versionNumber: number;
  status: WorkflowLifecycleStatus;
  changeNote: string;
  createdBy: string;
  createdAt: string;
  publishedAt?: string;
  publishedBy?: string;
  archivedAt?: string;
  nodes: WorkflowNode[];
  transitions: WorkflowTransition[];
}

export interface WorkflowDefinition {
  id: string;
  code: string;
  name: string;
  description: string;
  module: WorkflowModule;
  ownerName: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  versions: WorkflowVersion[];
}

export interface NodeExecution {
  id: string;
  nodeId: string;
  nodeCode: string;
  nodeTitle: string;
  nodeType: WorkflowNodeType;
  status: "Completed" | "Waiting" | "Error" | "Skipped";
  startedAt: string;
  finishedAt?: string;
  detail: string;
}

export interface WorkflowTask {
  id: string;
  code: string;
  instanceId: string;
  definitionCode: string;
  definitionName: string;
  versionNumber: number;
  nodeId: string;
  nodeTitle: string;
  assigneeId: string;
  assigneeName: string;
  assigneeRoleLabel: string;
  delegatedFromName?: string;
  businessRef: string;
  businessTitle: string;
  totalAmount?: number;
  status: TaskStatus;
  dueAt: string;
  createdAt: string;
  decidedAt?: string;
  decisionNote?: string;
}

export interface WorkflowApproval {
  id: string;
  taskId: string;
  instanceId: string;
  nodeTitle: string;
  actorName: string;
  decision: "Approved" | "Rejected" | "Returned";
  note: string;
  decidedAt: string;
}

export interface WorkflowHistoryEntry {
  id: string;
  instanceId: string;
  timestamp: string;
  actor: string;
  event: string;
  detail: string;
  tone: "neutral" | "positive" | "warning" | "negative";
}

export interface WorkflowDelegation {
  id: string;
  fromUserId: string;
  fromUserName: string;
  toUserId: string;
  toUserName: string;
  module: WorkflowModule | "All";
  startDate: string;
  endDate: string;
  active: boolean;
}

export interface WorkflowOutboxEvent {
  id: string;
  eventType:
    | "WorkflowStarted"
    | "TaskAssigned"
    | "TaskApproved"
    | "TaskRejected"
    | "NotificationSent"
    | "ConfigErrorRaised"
    | "WorkflowCompleted";
  instanceId: string;
  payloadSummary: string;
  status: "Pending" | "Published";
  createdAt: string;
}

export interface WorkflowInstance {
  id: string;
  code: string;
  definitionId: string;
  definitionCode: string;
  definitionName: string;
  module: WorkflowModule;
  versionId: string;
  versionNumber: number;
  businessRef: string;
  businessTitle: string;
  requesterId: string;
  requesterName: string;
  requesterDepartment: string;
  projectCode?: string;
  payload: Record<string, string | number | boolean>;
  status: InstanceStatus;
  currentNodeId?: string;
  errorMessage?: string;
  startedAt: string;
  updatedAt: string;
  completedAt?: string;
  executions: NodeExecution[];
}

export interface WorkflowStoreState {
  definitions: WorkflowDefinition[];
  instances: WorkflowInstance[];
  tasks: WorkflowTask[];
  approvals: WorkflowApproval[];
  histories: WorkflowHistoryEntry[];
  delegations: WorkflowDelegation[];
  outboxEvents: WorkflowOutboxEvent[];
}

export interface ValidationIssue {
  id: string;
  severity: "error" | "warning";
  nodeId?: string;
  edgeId?: string;
  message: string;
}

export const MODULE_OPTIONS: { value: WorkflowModule; label: string }[] = [
  { value: "Inventory", label: "Inventory · Vật tư" },
  { value: "Document", label: "Document · Hồ sơ & Bản vẽ" },
  { value: "Project", label: "Project · Dự án" },
  { value: "Finance", label: "Finance · Tài chính" },
  { value: "HR", label: "HR · Nhân sự" },
  { value: "Work", label: "Work · Công việc" },
];

export const NODE_CATALOG: NodeCatalogEntry[] = [
  {
    type: "Start",
    label: "Start",
    shortDesc: "Điểm bắt đầu quy trình",
    priority: "P0",
    accentColor: "#1e7b4f",
    softBg: "#e8f7ee",
    borderColor: "#a7dfc0",
  },
  {
    type: "Approval",
    label: "Approval",
    shortDesc: "Bước phê duyệt có SLA",
    priority: "P0",
    accentColor: "#1d4ed8",
    softBg: "#eff6ff",
    borderColor: "#bfdbfe",
  },
  {
    type: "Condition",
    label: "Condition",
    shortDesc: "Rẽ nhánh theo điều kiện",
    priority: "P0",
    accentColor: "#92400e",
    softBg: "#fffbeb",
    borderColor: "#fde68a",
  },
  {
    type: "Notification",
    label: "Notification",
    shortDesc: "Gửi thông báo nội bộ",
    priority: "P0",
    accentColor: "#0f766e",
    softBg: "#f0fdfa",
    borderColor: "#99f6e4",
  },
  {
    type: "End",
    label: "End",
    shortDesc: "Kết thúc quy trình",
    priority: "P0",
    accentColor: "#475569",
    softBg: "#f1f5f9",
    borderColor: "#cbd5e1",
  },
  {
    type: "Parallel",
    label: "Parallel",
    shortDesc: "Chạy nhiều nhánh song song",
    priority: "P1",
    accentColor: "#0369a1",
    softBg: "#f0f9ff",
    borderColor: "#bae6fd",
  },
  {
    type: "Delay",
    label: "Delay",
    shortDesc: "Chờ đến mốc thời gian",
    priority: "P1",
    accentColor: "#855f1b",
    softBg: "#fcf9f2",
    borderColor: "#e6ce9e",
  },
  {
    type: "SubWorkflow",
    label: "Sub-workflow",
    shortDesc: "Gọi quy trình con Published",
    priority: "P2",
    accentColor: "#334155",
    softBg: "#f8fafc",
    borderColor: "#cbd5e1",
  },
];

export const NODE_CATALOG_MAP = Object.fromEntries(
  NODE_CATALOG.map((item) => [item.type, item]),
) as Record<WorkflowNodeType, NodeCatalogEntry>;

export const OPERATOR_OPTIONS: {
  value: ConditionOperator;
  label: string;
  needsValue: boolean;
}[] = [
  { value: "Equals", label: "Equals (=)", needsValue: true },
  { value: "NotEquals", label: "Not Equals (!=)", needsValue: true },
  { value: "GreaterThan", label: "Greater Than (>)", needsValue: true },
  { value: "LessThan", label: "Less Than (<)", needsValue: true },
  {
    value: "GreaterThanOrEqual",
    label: "Greater Than Or Equal (>=)",
    needsValue: true,
  },
  {
    value: "LessThanOrEqual",
    label: "Less Than Or Equal (<=)",
    needsValue: true,
  },
  { value: "Contains", label: "Contains", needsValue: true },
  { value: "StartsWith", label: "Starts With", needsValue: true },
  { value: "IsEmpty", label: "Is Empty", needsValue: false },
  { value: "IsNotEmpty", label: "Is Not Empty", needsValue: false },
];

export const APPROVER_SOURCE_OPTIONS: {
  value: ApproverSourceType;
  label: string;
  desc: string;
}[] = [
  {
    value: "SpecificUser",
    label: "Specific User",
    desc: "Người dùng cụ thể trong hệ thống",
  },
  {
    value: "SystemRole",
    label: "System Role",
    desc: "Vai trò toàn hệ thống",
  },
  {
    value: "ProjectRole",
    label: "Project Role",
    desc: "Vai trò trong dự án hiện tại",
  },
  {
    value: "DepartmentHead",
    label: "Department Head",
    desc: "Trưởng phòng của người tạo",
  },
  {
    value: "RequestOwnerManager",
    label: "Request Owner Manager",
    desc: "Quản lý trực tiếp người đề xuất",
  },
  {
    value: "BusinessField",
    label: "Business Field",
    desc: "Người chỉ định từ dữ liệu hồ sơ",
  },
];

export interface DirectoryUser {
  id: string;
  name: string;
  title: string;
  department: string;
  managerId?: string;
  systemRoles: string[];
  projectRoles: Record<string, string>;
}

export const WORKFLOW_USERS: DirectoryUser[] = [
  {
    id: "12",
    name: "Nguyễn Minh Nam",
    title: "Kỹ sư hiện trường",
    department: "Thi công",
    managerId: "15",
    systemRoles: ["Site Engineer"],
    projectRoles: { "PRJ-SKY": "Site Engineer", "PRJ-RIV": "Site Lead" },
  },
  {
    id: "15",
    name: "Lê Quang Hiếu",
    title: "Trưởng công trường",
    department: "Thi công",
    managerId: "21",
    systemRoles: ["Inventory Manager", "Site Lead"],
    projectRoles: { "PRJ-SKY": "Site Lead", "PRJ-RIV": "Project Manager" },
  },
  {
    id: "21",
    name: "Trần Anh Tú",
    title: "Giám đốc dự án",
    department: "Quản lý dự án",
    managerId: "30",
    systemRoles: ["Project Director", "Department Head"],
    projectRoles: { "PRJ-SKY": "Project Manager", "PRJ-RIV": "Project Director" },
  },
  {
    id: "30",
    name: "Phạm Thu Hà",
    title: "Giám đốc công ty",
    department: "Ban điều hành",
    systemRoles: ["Company Director", "Admin"],
    projectRoles: {},
  },
  {
    id: "24",
    name: "Đặng Quốc Khánh",
    title: "Trưởng phòng HCNS",
    department: "Nhân sự",
    managerId: "30",
    systemRoles: ["HR Manager", "Department Head"],
    projectRoles: {},
  },
  {
    id: "27",
    name: "Vũ Hoàng Long",
    title: "Kế toán trưởng",
    department: "Tài chính",
    managerId: "30",
    systemRoles: ["Finance Manager", "Department Head"],
    projectRoles: {},
  },
];

export const SYSTEM_ROLE_OPTIONS = [
  "Inventory Manager",
  "Project Director",
  "Company Director",
  "Finance Manager",
  "HR Manager",
  "Department Head",
  "Admin",
];

export const PROJECT_ROLE_OPTIONS = [
  "Site Lead",
  "Project Manager",
  "Quantity Surveyor",
  "Project Director",
];

export const FIELD_CATALOG: WorkflowFieldDef[] = [
  {
    key: "Request.TotalAmount",
    label: "Tổng giá trị đề xuất (VND)",
    module: "Inventory",
    type: "number",
    example: "100000000",
  },
  {
    key: "Request.Category",
    label: "Nhóm vật tư",
    module: "Inventory",
    type: "string",
    example: "Thép xây dựng",
  },
  {
    key: "Request.Urgent",
    label: "Yêu cầu khẩn cấp",
    module: "Inventory",
    type: "boolean",
    example: "true",
  },
  {
    key: "Request.ProjectCode",
    label: "Mã dự án",
    module: "Inventory",
    type: "string",
    example: "PRJ-SKY",
  },
  {
    key: "Request.DesignatedApproverId",
    label: "Người duyệt chỉ định (UserId)",
    module: "Inventory",
    type: "string",
    example: "21",
    isApproverField: true,
  },
  {
    key: "Document.SecurityLevel",
    label: "Mức độ bảo mật tài liệu",
    module: "Document",
    type: "string",
    example: "Internal",
  },
  {
    key: "Document.Type",
    label: "Loại hồ sơ",
    module: "Document",
    type: "string",
    example: "Bản vẽ hoàn công",
  },
  {
    key: "Document.OwnerReviewerId",
    label: "Người thẩm định chỉ định",
    module: "Document",
    type: "string",
    example: "21",
    isApproverField: true,
  },
  {
    key: "Finance.PaymentAmount",
    label: "Giá trị thanh toán (VND)",
    module: "Finance",
    type: "number",
    example: "50000000",
  },
  {
    key: "Finance.CostCenter",
    label: "Trung tâm chi phí",
    module: "Finance",
    type: "string",
    example: "CC-CONSTRUCTION",
  },
  {
    key: "Leave.Days",
    label: "Số ngày nghỉ",
    module: "HR",
    type: "number",
    example: "3",
  },
  {
    key: "Leave.Type",
    label: "Loại nghỉ phép",
    module: "HR",
    type: "string",
    example: "Nghỉ phép năm",
  },
  {
    key: "Task.Priority",
    label: "Mức ưu tiên công việc",
    module: "Work",
    type: "string",
    example: "Cao",
  },
  {
    key: "Task.EstimatedHours",
    label: "Giờ dự kiến",
    module: "Work",
    type: "number",
    example: "40",
  },
  {
    key: "Project.Budget",
    label: "Ngân sách dự án (VND)",
    module: "Project",
    type: "number",
    example: "500000000",
  },
  {
    key: "Requester.Department",
    label: "Phòng ban người tạo",
    module: "Work",
    type: "string",
    example: "Thi công",
  },
];

export function getAllowedFieldsForModule(module: WorkflowModule): WorkflowFieldDef[] {
  return FIELD_CATALOG.filter(
    (f) => f.module === module || f.key === "Requester.Department",
  );
}
