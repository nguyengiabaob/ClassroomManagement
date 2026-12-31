import { isAxiosError } from "axios";
import { AxiosClient } from "@/shared/axios.client";
import type { NewProjectValues } from "./AddProjectModal";
import {
  normalizeFinancialPermissions,
  normalizeMemberRoles,
  parseMemberIds,
  type ProjectFinancialPermissions,
  type ProjectFunctionalRole,
  type ProjectUserOption,
} from "./projectPermissionsHelpers";
import type { ProjectProfileCode } from "./projectQuotationHelpers";

export * from "./projectPermissionsHelpers";

export interface CreateProjectData {
  name: string;
  projectCode: string;
  location: string;
  status?: string;
  progress?: number;
  budget?: number;
  contractValue?: number | null;
  currency?: string;
  profileCode?: ProjectProfileCode;
  expectedPersonnel?: number;
  startDate?: string | null;
  plannedEndDate?: string | null;
  imageUrl?: string;
  managerIds?: number[];
  participantIds?: number[];
}

export interface ListProjects {
  data: ProjectItem[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ProjectItem {
  id: number;
  projectCode: string;
  name: string;
  location: string;
  status: string;
  progress: number;
  budget: number;
  contractValue?: number | null;
  contractValueVat?: number | null;
  contractValueGross?: number | null;
  currency?: string;
  expectedPersonnel: number;
  startDate?: string | null;
  plannedEndDate?: string | null;
  image?: string;
  imageUrl?: string;
  description?: string | null;
  createdBy?: number;
  modifiedBy?: number | null;
  managerIds: number[];
  participantIds: number[];
  memberRoles?: Record<string, ProjectFunctionalRole>;
  financialPermissions?: ProjectFinancialPermissions;
  leftLabel: string;
  leftValue: string;
  rightLabel: string;
  rightValue: string;
}

const basePath = "/api/project";
const fallbackImage =
  "https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=1000&q=85";

function unwrap(value: unknown): unknown {
  if (
    value &&
    typeof value === "object" &&
    "success" in value &&
    value.success === false
  ) {
    throw new Error("Yêu cầu dự án không thành công.");
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if ("data" in record && record.data !== undefined) {
      return record.data;
    }
    if ("project" in record && record.project !== undefined) {
      return record.project;
    }
  }
  return value;
}

function toOptionalPositiveInt(value: unknown): number | undefined {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : undefined;
}

function toOptionalIsoDate(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

export function toProject(value: unknown): ProjectItem {
  if (!value || typeof value !== "object")
    throw new Error("Dữ liệu dự án không hợp lệ.");
  const raw = value as Record<string, unknown>;
  const row =
    raw.project && typeof raw.project === "object"
      ? (raw.project as Record<string, unknown>)
      : raw.data && typeof raw.data === "object" && !Array.isArray(raw.data)
        ? (raw.data as Record<string, unknown>)
        : raw;

  const id = Number(row.id ?? 0);
  const numberValue = (val: unknown) => {
    const number = Number(val ?? 0);
    return Number.isFinite(number) && number >= 0 ? number : 0;
  };
  const budget = numberValue(row.budget);
  const parseOptionalMoney = (rawVal: unknown): number | null | undefined => {
    if (rawVal === null) return null;
    if (rawVal === undefined || rawVal === "") return undefined;
    const num = Number(rawVal);
    return Number.isFinite(num) && num >= 0 ? num : null;
  };
  const parsedContractValue = parseOptionalMoney(
    row.contractValue ?? row.contract_value,
  );
  const parsedContractValueVat = parseOptionalMoney(
    row.contractValueVat ?? row.contract_value_vat,
  );
  const parsedContractValueGross = parseOptionalMoney(
    row.contractValueGross ?? row.contract_value_gross,
  );
  const memberRoles = normalizeMemberRoles(row.memberRoles ?? row.member_roles);
  const financialPermissions = normalizeFinancialPermissions(
    row.financialPermissions ?? row.financial_permissions,
  );
  const currency =
    typeof row.currency === "string" && row.currency.trim()
      ? row.currency.trim().toUpperCase()
      : undefined;
  const expectedPersonnel = numberValue(
    row.expectedPersonnel ?? row.teamSize ?? row.personnel,
  );
  const progress = Math.min(100, numberValue(row.progress));
  const rawImage =
    typeof row.image === "string" && row.image.trim()
      ? row.image.trim()
      : typeof row.imageUrl === "string" && row.imageUrl.trim()
        ? row.imageUrl.trim()
        : fallbackImage;

  const createdBy = toOptionalPositiveInt(row.createdBy ?? row.created_by);
  const rawModifiedBy = row.modifiedBy ?? row.modified_by;
  const modifiedBy =
    rawModifiedBy === null
      ? null
      : (toOptionalPositiveInt(rawModifiedBy) ?? undefined);

  return {
    id,
    projectCode:
      typeof row.projectCode === "string" && row.projectCode.trim()
        ? row.projectCode
        : typeof row.code === "string" && row.code.trim()
          ? row.code
          : `PRJ-${id || "001"}`,
    name:
      typeof row.name === "string" && row.name.trim()
        ? row.name
        : "Dự án chưa đặt tên",
    location:
      typeof row.location === "string" && row.location.trim()
        ? row.location
        : "Chưa cập nhật địa điểm",
    status:
      typeof row.status === "string" && row.status.trim()
        ? row.status
        : "Lập kế hoạch",
    progress,
    budget,
    contractValue: parsedContractValue,
    contractValueVat: parsedContractValueVat,
    contractValueGross: parsedContractValueGross,
    currency,
    expectedPersonnel,
    startDate: toOptionalIsoDate(row.startDate ?? row.start_date),
    plannedEndDate: toOptionalIsoDate(
      row.plannedEndDate ?? row.planned_end_date,
    ),
    image: rawImage,
    imageUrl: rawImage,
    description:
      typeof row.description === "string" ? row.description : undefined,
    createdBy,
    modifiedBy,
    managerIds: parseMemberIds(row.managerIds ?? row.manager_ids),
    participantIds: parseMemberIds(row.participantIds ?? row.participant_ids),
    ...(memberRoles ? { memberRoles } : {}),
    ...(financialPermissions ? { financialPermissions } : {}),
    leftLabel:
      typeof row.leftLabel === "string" && row.leftLabel.trim()
        ? row.leftLabel
        : "Ngân sách dự kiến",
    leftValue:
      typeof row.leftValue === "string" && row.leftValue.trim()
        ? row.leftValue
        : `${new Intl.NumberFormat("vi-VN").format(budget)} VNĐ`,
    rightLabel:
      typeof row.rightLabel === "string" && row.rightLabel.trim()
        ? row.rightLabel
        : "Nhân lực dự kiến",
    rightValue:
      typeof row.rightValue === "string" && row.rightValue.trim()
        ? row.rightValue
        : `${expectedPersonnel} người`,
  };
}

export function toProjectData(values: NewProjectValues): CreateProjectData {
  const payload: CreateProjectData = {
    name: values.name.trim(),
    projectCode: values.id.trim().toUpperCase(),
    location: values.location.trim(),
    status: values.status,
    progress: values.progress,
    budget: values.budget,
    expectedPersonnel: values.teamSize,
    imageUrl: values.image?.trim() ?? "",
  };

  if (values.contractValue !== undefined) {
    payload.contractValue = values.contractValue;
  }
  if (values.currency) {
    payload.currency = values.currency;
  }
  if (values.profileCode) {
    payload.profileCode = values.profileCode;
  }
  if (values.startDate !== undefined) {
    payload.startDate = values.startDate?.trim() || null;
  }
  if (values.plannedEndDate !== undefined) {
    payload.plannedEndDate = values.plannedEndDate?.trim() || null;
  }

  if (values.managerIds !== undefined) {
    payload.managerIds = parseMemberIds(values.managerIds);
  }
  if (values.participantIds !== undefined) {
    payload.participantIds = parseMemberIds(values.participantIds);
  }

  return payload;
}

export async function getProjects(signal?: AbortSignal): Promise<ListProjects> {
  const data = await AxiosClient.get<ListProjects>(`${basePath}/getProjects`, {
    signal,
  });

  if (!Array.isArray(data.data?.data))
    throw new Error("Danh sách dự án không hợp lệ.");
  return {
    ...data.data,
    data: data.data.data.map(toProject),
  };
}

export async function getProjectById(
  id: string | number,
  signal?: AbortSignal,
): Promise<ProjectItem | undefined> {
  const normalizedId = String(id).trim();
  if (!normalizedId) return undefined;

  try {
    const { data } = await AxiosClient.get<unknown>(
      `${basePath}/getProject/${normalizedId}`,
      { signal },
    );
    const row = unwrap(data);
    if (Array.isArray(row)) {
      const match = row.find(
        (item) =>
          item &&
          typeof item === "object" &&
          (String((item as Record<string, unknown>).id) === normalizedId ||
            String(
              (item as Record<string, unknown>).projectCode ?? "",
            ).toLowerCase() === normalizedId.toLowerCase()),
      );
      if (match) return toProject(match);
    } else if (row && typeof row === "object") {
      return toProject(row);
    }
  } catch (error) {
    if (signal?.aborted) throw error;
  }

  try {
    const list = await getProjects(signal);
    return list.data.find(
      (item) =>
        String(item.id) === normalizedId ||
        item.projectCode.toLowerCase() === normalizedId.toLowerCase(),
    );
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 404) return undefined;
    throw error;
  }
}

export async function createProject(data: CreateProjectData): Promise<void> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/createProject`,
    data,
  );
  unwrap(response.data);
}

export async function updateProject(
  id: number,
  data: CreateProjectData,
): Promise<void> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/updateProject/${id}`,
    data,
  );
  unwrap(response.data);
}

export async function fetchProjectUsers(
  search?: string,
  signal?: AbortSignal,
): Promise<ProjectUserOption[]> {
  const trimmed = search?.trim();
  const response = await AxiosClient.get<unknown>(`${basePath}/users`, {
    params: trimmed ? { search: trimmed } : undefined,
    signal,
  });

  const payload = response.data;
  const rows = Array.isArray(payload)
    ? payload
    : payload && typeof payload === "object"
      ? Array.isArray((payload as Record<string, unknown>).data)
        ? ((payload as Record<string, unknown>).data as unknown[])
        : Array.isArray((payload as Record<string, unknown>).items)
          ? ((payload as Record<string, unknown>).items as unknown[])
          : []
      : [];

  const users: ProjectUserOption[] = [];
  const seen = new Set<number>();

  for (const item of rows) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const id = Number(raw.id);
    if (!Number.isInteger(id) || id <= 0 || seen.has(id)) continue;
    seen.add(id);

    const email = typeof raw.email === "string" ? raw.email.trim() : "";
    const name =
      typeof raw.name === "string" && raw.name.trim()
        ? raw.name.trim()
        : email || `User #${id}`;
    const role = typeof raw.role === "string" ? raw.role.trim() : "USER";

    users.push({ id, name, email, role });
  }

  return users;
}

export async function updateProjectPermissions(
  id: number,
  permissions: { managerIds?: number[]; participantIds?: number[] },
): Promise<ProjectItem> {
  const body: { managerIds?: number[]; participantIds?: number[] } = {};
  if (permissions.managerIds !== undefined) {
    body.managerIds = parseMemberIds(permissions.managerIds);
  }
  if (permissions.participantIds !== undefined) {
    body.participantIds = parseMemberIds(permissions.participantIds);
  }

  const response = await AxiosClient.post<unknown>(
    `${basePath}/updateProjectPermissions/${id}`,
    body,
  );
  return toProject(unwrap(response.data));
}

export async function updateProjectMemberRoles(
  projectId: number,
  memberRoles: Record<string, ProjectFunctionalRole>,
): Promise<ProjectItem> {
  const response = await AxiosClient.post<unknown>(
    `/api/projects/${projectId}/member-roles`,
    { memberRoles },
  );
  return toProject(unwrap(response.data));
}

export function getProjectError(error: unknown, isEn = false): string {
  if (isAxiosError(error)) {
    const status = error.response?.status;
    const message: unknown = error.response?.data?.message;
    if (typeof message === "string" && message.trim()) return message;
    if (
      Array.isArray(message) &&
      message.every((item) => typeof item === "string")
    )
      return message.join(". ");
    if (status === 403) {
      return isEn
        ? "You do not have permission to perform this action on the project."
        : "Bạn không có quyền thực hiện thao tác này trên dự án.";
    }
    return isEn
      ? "Unable to connect to the project API. Please try again."
      : "Không thể kết nối API dự án. Vui lòng thử lại.";
  }
  return error instanceof Error
    ? error.message
    : isEn
      ? "Unable to load project data."
      : "Không thể tải dữ liệu dự án.";
}
