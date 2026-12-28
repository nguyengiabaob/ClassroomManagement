export interface ProjectUserOption {
  id: number;
  name: string;
  email: string;
  role: string;
}

export type ProjectEffectiveRole =
  | "ADMIN"
  | "CREATOR"
  | "MANAGER"
  | "PARTICIPANT"
  | "NONE";

export type ProjectFunctionalRole = "PM" | "QS" | "ACCOUNTANT" | "SITE_ENGINEER";

export const PROJECT_FUNCTIONAL_ROLES: ProjectFunctionalRole[] = [
  "PM",
  "QS",
  "ACCOUNTANT",
  "SITE_ENGINEER",
];

export interface ProjectFinancialPermissions {
  projectRole: string;
  canViewContractValue: boolean;
  canViewPnl: boolean;
  canViewQuotations: boolean;
  canEditQuotations: boolean;
  canEditCostConfig: boolean;
  canManageExpenses: boolean;
  canManageMaterialPlans: boolean;
  canPostMaterialTransactions: boolean;
  canManageLaborFinancials: boolean;
  canApproveBelowThreshold: boolean;
  canApproveAboveThreshold: boolean;
  canManageMemberRoles: boolean;
}

export interface PermissionSubjectUser {
  id?: number;
  role?: string;
}

export interface PermissionTargetProject {
  createdBy?: number;
  managerIds?: number[];
  participantIds?: number[];
  memberRoles?: Record<string, ProjectFunctionalRole>;
  financialPermissions?: ProjectFinancialPermissions;
}

/**
 * Safely parses an unknown value into a deduplicated array of positive integer IDs.
 */
export function parseMemberIds(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<number>();
  const result: number[] = [];

  for (const entry of value) {
    const num =
      typeof entry === "number"
        ? entry
        : typeof entry === "string" && entry.trim()
          ? Number(entry.trim())
          : entry && typeof entry === "object" && "id" in entry
            ? Number((entry as { id?: unknown }).id)
            : NaN;

    if (Number.isInteger(num) && num > 0 && !seen.has(num)) {
      seen.add(num);
      result.push(num);
    }
  }

  return result;
}

export function normalizeFunctionalRole(
  value: unknown,
): ProjectFunctionalRole | null {
  switch (String(value ?? "").trim().toUpperCase()) {
    case "PM":
      return "PM";
    case "QS":
      return "QS";
    case "ACCOUNTANT":
      return "ACCOUNTANT";
    case "SITE_ENGINEER":
      return "SITE_ENGINEER";
    default:
      return null;
  }
}

export function normalizeMemberRoles(
  value: unknown,
): Record<string, ProjectFunctionalRole> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const result: Record<string, ProjectFunctionalRole> = {};
  for (const [key, rawRole] of Object.entries(value as Record<string, unknown>)) {
    const cleanKey = key.trim();
    const role = normalizeFunctionalRole(rawRole);
    if (cleanKey && role) {
      result[cleanKey] = role;
    }
  }
  return result;
}

export function normalizeFinancialPermissions(
  value: unknown,
): ProjectFinancialPermissions | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const raw = value as Record<string, unknown>;
  const projectRole =
    typeof raw.projectRole === "string" && raw.projectRole.trim()
      ? raw.projectRole.trim().toUpperCase()
      : "NONE";

  return {
    projectRole,
    canViewContractValue: Boolean(raw.canViewContractValue),
    canViewPnl: Boolean(raw.canViewPnl),
    canViewQuotations: Boolean(raw.canViewQuotations),
    canEditQuotations: Boolean(raw.canEditQuotations),
    canEditCostConfig: Boolean(raw.canEditCostConfig),
    canManageExpenses: Boolean(raw.canManageExpenses),
    canManageMaterialPlans: Boolean(raw.canManageMaterialPlans),
    canPostMaterialTransactions: Boolean(raw.canPostMaterialTransactions),
    canManageLaborFinancials: Boolean(raw.canManageLaborFinancials),
    canApproveBelowThreshold: Boolean(raw.canApproveBelowThreshold),
    canApproveAboveThreshold: Boolean(raw.canApproveAboveThreshold),
    canManageMemberRoles: Boolean(raw.canManageMemberRoles),
  };
}

export function normalizeRoleValue(role?: string | null): string {
  return typeof role === "string" ? role.trim().toUpperCase() : "";
}

export function isSystemAdmin(user?: PermissionSubjectUser | null): boolean {
  return normalizeRoleValue(user?.role) === "ADMIN";
}

export function getEffectiveProjectRole(
  user?: PermissionSubjectUser | null,
  project?: PermissionTargetProject | null,
): ProjectEffectiveRole {
  if (!user) return "NONE";
  if (isSystemAdmin(user)) return "ADMIN";

  const userId =
    typeof user.id === "number" && Number.isInteger(user.id) && user.id > 0
      ? user.id
      : undefined;

  if (!userId || !project) return "NONE";

  if (project.createdBy === userId) return "CREATOR";
  if (parseMemberIds(project.managerIds).includes(userId)) return "MANAGER";
  if (parseMemberIds(project.participantIds).includes(userId)) {
    return "PARTICIPANT";
  }

  return "NONE";
}

export function canManageProject(
  user?: PermissionSubjectUser | null,
  project?: PermissionTargetProject | null,
): boolean {
  const role = getEffectiveProjectRole(user, project);
  return role === "ADMIN" || role === "CREATOR" || role === "MANAGER";
}

export function canWriteProjectTasks(
  user?: PermissionSubjectUser | null,
  project?: PermissionTargetProject | null,
): boolean {
  const role = getEffectiveProjectRole(user, project);
  return (
    role === "ADMIN" ||
    role === "CREATOR" ||
    role === "MANAGER" ||
    role === "PARTICIPANT"
  );
}

/**
 * Resolves granular Phase 5A financial permissions from `project.financialPermissions`,
 * with a backward-safe fallback derived from effective role / memberRoles when absent.
 */
export function resolveProjectFinancialPermissions(
  user?: PermissionSubjectUser | null,
  project?: PermissionTargetProject | null,
): ProjectFinancialPermissions {
  if (project?.financialPermissions) {
    return project.financialPermissions;
  }

  const effectiveRole = getEffectiveProjectRole(user, project);
  if (effectiveRole === "ADMIN") {
    return {
      projectRole: "ADMIN",
      canViewContractValue: true,
      canViewPnl: true,
      canViewQuotations: true,
      canEditQuotations: true,
      canEditCostConfig: true,
      canManageExpenses: true,
      canManageMaterialPlans: true,
      canPostMaterialTransactions: true,
      canManageLaborFinancials: true,
      canApproveBelowThreshold: true,
      canApproveAboveThreshold: true,
      canManageMemberRoles: true,
    };
  }

  const userId =
    typeof user?.id === "number" && Number.isInteger(user.id) && user.id > 0
      ? user.id
      : undefined;
  const assignedFuncRole =
    userId && project?.memberRoles
      ? normalizeFunctionalRole(project.memberRoles[String(userId)])
      : null;

  const resolvedRole: ProjectFunctionalRole | "NONE" =
    assignedFuncRole ??
    (effectiveRole === "CREATOR" || effectiveRole === "MANAGER"
      ? "PM"
      : effectiveRole === "PARTICIPANT"
        ? "SITE_ENGINEER"
        : "NONE");

  if (resolvedRole === "PM") {
    return {
      projectRole: "PM",
      canViewContractValue: true,
      canViewPnl: true,
      canViewQuotations: true,
      canEditQuotations: true,
      canEditCostConfig: false,
      canManageExpenses: true,
      canManageMaterialPlans: true,
      canPostMaterialTransactions: true,
      canManageLaborFinancials: true,
      canApproveBelowThreshold: true,
      canApproveAboveThreshold: false,
      canManageMemberRoles: true,
    };
  }

  if (resolvedRole === "QS") {
    return {
      projectRole: "QS",
      canViewContractValue: true,
      canViewPnl: true,
      canViewQuotations: true,
      canEditQuotations: true,
      canEditCostConfig: false,
      canManageExpenses: false,
      canManageMaterialPlans: true,
      canPostMaterialTransactions: false,
      canManageLaborFinancials: false,
      canApproveBelowThreshold: false,
      canApproveAboveThreshold: false,
      canManageMemberRoles: false,
    };
  }

  if (resolvedRole === "ACCOUNTANT") {
    return {
      projectRole: "ACCOUNTANT",
      canViewContractValue: true,
      canViewPnl: true,
      canViewQuotations: true,
      canEditQuotations: false,
      canEditCostConfig: false,
      canManageExpenses: true,
      canManageMaterialPlans: false,
      canPostMaterialTransactions: true,
      canManageLaborFinancials: true,
      canApproveBelowThreshold: false,
      canApproveAboveThreshold: false,
      canManageMemberRoles: false,
    };
  }

  return {
    projectRole: resolvedRole,
    canViewContractValue: false,
    canViewPnl: false,
    canViewQuotations: false,
    canEditQuotations: false,
    canEditCostConfig: false,
    canManageExpenses: false,
    canManageMaterialPlans: false,
    canPostMaterialTransactions: false,
    canManageLaborFinancials: false,
    canApproveBelowThreshold: false,
    canApproveAboveThreshold: false,
    canManageMemberRoles: false,
  };
}

export function getFunctionalRoleLabel(
  role: ProjectFunctionalRole,
  isEn = false,
): string {
  switch (role) {
    case "PM":
      return isEn ? "PM (Project Manager)" : "PM (Quản lý dự án)";
    case "QS":
      return isEn ? "QS (Quantity Surveyor)" : "QS (Kỹ sư dự toán)";
    case "ACCOUNTANT":
      return isEn ? "Accountant" : "Kế toán công trình";
    case "SITE_ENGINEER":
    default:
      return isEn ? "Site Engineer" : "Kỹ sư hiện trường";
  }
}
