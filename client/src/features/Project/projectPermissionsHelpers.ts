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

export interface PermissionSubjectUser {
  id?: number;
  role?: string;
}

export interface PermissionTargetProject {
  createdBy?: number;
  managerIds?: number[];
  participantIds?: number[];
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
