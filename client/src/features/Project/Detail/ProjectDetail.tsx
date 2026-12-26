import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { toast } from "sonner";
import AddProjectModal, { type NewProjectValues } from "../AddProjectModal";
import {
  getProjectById,
  getProjectError,
  toProject,
  toProjectData,
  updateProject,
  type ProjectItem,
} from "../projectService";
import {
  ArrowLeft,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  ChevronRight,
  Clock,
  CloudSun,
  FileText,
  HardHat,
  Layers,
  LayoutDashboard,
  ListChecks,
  MapPin,
  Package,
  Pencil,
  Settings2,
  Share2,
  ShieldCheck,
  TrendingUp,
  UsersRound,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useLanguage } from "@/features/Language/LanguageContext";
import EmployeeManager from "./employeeManager";
import ProjectSettingsTab from "./ProjectSettingsTab";
import ProjectTasksTab from "./ProjectTasksTab";
import MaterialsPage from "@/features/Materials/MaterialsPage";
import "./ProjectDetail.css";

type ProjectTabId =
  | "overview"
  | "tasks"
  | "materials"
  | "people"
  | "files"
  | "settings";

type StatusTone = {
  accent: string;
  bg: string;
  border: string;
  ink: string;
  track: string;
};

function getProjectStatusTone(status: string, progress: number): StatusTone {
  const s = status.toLowerCase();
  if (
    s.includes("hoàn thành") ||
    s.includes("bàn giao") ||
    s.includes("complete") ||
    progress >= 100
  ) {
    return {
      accent: "#059669",
      bg: "#ecfdf5",
      border: "#a7f3d0",
      ink: "#047857",
      track: "#d1fae5",
    };
  }
  if (
    s.includes("chậm") ||
    s.includes("trễ") ||
    s.includes("hủy") ||
    s.includes("delay") ||
    s.includes("cancel")
  ) {
    return {
      accent: "#e11d48",
      bg: "#fff1f2",
      border: "#fecdd3",
      ink: "#be123c",
      track: "#ffe4e6",
    };
  }
  if (
    s.includes("tạm dừng") ||
    s.includes("chờ") ||
    s.includes("chuẩn bị") ||
    s.includes("pause") ||
    s.includes("plan")
  ) {
    return {
      accent: "#d97706",
      bg: "#fffbeb",
      border: "#fde68a",
      ink: "#b45309",
      track: "#fef3c7",
    };
  }
  return {
    accent: "#2563eb",
    bg: "#eff6ff",
    border: "#bfdbfe",
    ink: "#1d4ed8",
    track: "#dbeafe",
  };
}

export default function ProjectDetail() {
  const { language } = useLanguage();
  const isEn = language.toLowerCase().startsWith("en");
  const [activeTab, setActiveTab] = useState<ProjectTabId>("overview");

  const projectTabs: Array<{
    id: ProjectTabId;
    label: string;
    tone: "gold" | "blue" | "amber" | "emerald" | "teal" | "slate";
    icon: typeof LayoutDashboard;
  }> = [
    {
      id: "overview",
      label: isEn ? "Overview" : "Tổng quan",
      tone: "gold",
      icon: LayoutDashboard,
    },
    {
      id: "tasks",
      label: isEn ? "Tasks" : "Công việc",
      tone: "blue",
      icon: ListChecks,
    },
    {
      id: "materials",
      label: isEn ? "Materials" : "Vật tư",
      tone: "amber",
      icon: Package,
    },
    {
      id: "people",
      label: isEn ? "Workforce" : "Nhân sự",
      tone: "emerald",
      icon: UsersRound,
    },
    {
      id: "files",
      label: isEn ? "Documents" : "Tài liệu",
      tone: "teal",
      icon: FileText,
    },
    {
      id: "settings",
      label: isEn ? "Permissions & Settings" : "Phân quyền & Cài đặt",
      tone: "slate",
      icon: Settings2,
    },
  ];

  const { projectId } = useParams<{ projectId: string }>();
  const location = useLocation();
  const stateProject = useMemo(() => {
    const raw = (location.state as { project?: unknown } | null)?.project;
    if (!raw || typeof raw !== "object") return undefined;
    try {
      const item = toProject(raw);
      if (
        String(item.id) === String(projectId ?? "") ||
        item.projectCode.toLowerCase() === String(projectId ?? "").toLowerCase()
      ) {
        return item;
      }
    } catch {
      return undefined;
    }
    return undefined;
  }, [location.state, projectId]);

  const [result, setResult] = useState<{
    id: string;
    project?: ProjectItem;
    error?: string;
  }>();
  const [reload, setReload] = useState(0);
  const [isEditOpen, setIsEditOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getProjectById(projectId ?? "", controller.signal)
      .then((project) => {
        if (!controller.signal.aborted) {
          setResult({ id: projectId ?? "", project: project ?? stateProject });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          if (stateProject) {
            setResult({ id: projectId ?? "", project: stateProject });
          } else {
            setResult({ id: projectId ?? "", error: getProjectError(error) });
          }
        }
      });
    return () => controller.abort();
  }, [projectId, reload, stateProject]);

  const retry = () => {
    setResult(undefined);
    setReload((value) => value + 1);
  };

  const isCurrentResult = result?.id === (projectId ?? "");
  const project = (isCurrentResult ? result?.project : undefined) ?? stateProject;

  if (!project && !isCurrentResult) {
    return (
      <div className="project-detail-app">
        <main className="project-detail-content">
          <p role="status">Đang tải chi tiết dự án...</p>
        </main>
      </div>
    );
  }

  if (!project && result?.error) {
    return (
      <div className="project-detail-app">
        <main className="project-detail-content">
          <p role="alert">{result.error}</p>
          <div className="project-detail-state-actions">
            <Button onClick={retry}>Thử lại</Button>
            <Link to="/projects" className="project-detail-back-link">
              <ArrowLeft size={15} aria-hidden="true" />
              {isEn ? "Back to Projects" : "Quay lại danh sách dự án"}
            </Link>
          </div>
        </main>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="project-detail-app">
        <main className="project-detail-content">
          <h1>Không tìm thấy dự án</h1>
          <p role="alert">Mã dự án {projectId} không tồn tại.</p>
          <Link to="/projects" className="project-detail-back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            {isEn ? "Back to Projects" : "Quay lại danh sách dự án"}
          </Link>
        </main>
      </div>
    );
  }

  const handleUpdate = async (values: NewProjectValues) => {
    try {
      await updateProject(project.id, toProjectData(values));
    } catch (error) {
      throw new Error(getProjectError(error));
    }
    setIsEditOpen(false);
    toast.success("Đã cập nhật dự án");
    retry();
  };

  const handleExport = () => {
    const report = [
      project.name,
      project.projectCode,
      project.location,
      project.status,
      `Tiến độ: ${project.progress}%`,
      `${project.leftLabel}: ${project.leftValue}`,
      `${project.rightLabel}: ${project.rightValue}`,
    ].join("\n");
    const blob = new Blob([report], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download = `${project.id}-report.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const formatVnd = (amount: number) =>
    `${new Intl.NumberFormat("vi-VN").format(Math.max(0, Math.round(amount)))} VNĐ`;

  const disbursedBudget = project.budget * (project.progress / 100);
  const remainingBudget = Math.max(0, project.budget - disbursedBudget);
  const engineersCount = Math.max(
    1,
    Math.round(project.expectedPersonnel * 0.18),
  );
  const workersCount = Math.max(0, project.expectedPersonnel - engineersCount);

  const milestones = [
    {
      step: "01",
      title: "Chuẩn bị mặt bằng & Pháp lý công trình",
      detail: "Khảo sát địa chất, cấp phép xây dựng và bàn giao mốc giới",
      threshold: 25,
      prevThreshold: 0,
    },
    {
      step: "02",
      title: "Thi công móng & Hạng mục ngầm",
      detail: "Ép cọc đại trà, đài móng bê tông cốt thép và hầm kỹ thuật",
      threshold: 55,
      prevThreshold: 25,
    },
    {
      step: "03",
      title: "Kết cấu phần thân & Hệ thống cơ điện (M&E)",
      detail: "Đổ bê tông sàn các tầng, lắp đặt trục kỹ thuật điện - nước - PCCC",
      threshold: 85,
      prevThreshold: 55,
    },
    {
      step: "04",
      title: "Hoàn thiện kiến trúc & Nghiệm thu bàn giao",
      detail: "Ốp lát, sơn hoàn thiện, chạy thử liên động và bàn giao chủ đầu tư",
      threshold: 100,
      prevThreshold: 85,
    },
  ].map((item) => {
    const span = item.threshold - item.prevThreshold;
    const rawPhaseProgress =
      ((project.progress - item.prevThreshold) / span) * 100;
    const phaseProgress = Math.max(0, Math.min(100, Math.round(rawPhaseProgress)));
    const state: "done" | "active" | "upcoming" =
      phaseProgress >= 100
        ? "done"
        : phaseProgress > 0 || (project.progress === 0 && item.step === "01")
          ? "active"
          : "upcoming";
    const label =
      state === "done"
        ? "Hoàn thành"
        : state === "active"
          ? `Đang triển khai · ${phaseProgress}%`
          : "Sắp tới";

    return { ...item, phaseProgress, state, label };
  });

  const budgetAllocations = [
    {
      label: "Vật tư kết cấu (Bê tông & Cốt thép)",
      share: 48,
      amount: formatVnd(project.budget * 0.48),
      tone: "is-gold" as const,
    },
    {
      label: "Hệ thống cơ điện & PCCC (M&E)",
      share: 27,
      amount: formatVnd(project.budget * 0.27),
      tone: "is-blue" as const,
    },
    {
      label: "Nhân công & Vận hành hiện trường",
      share: 25,
      amount: formatVnd(project.budget * 0.25),
      tone: "is-emerald" as const,
    },
  ];

  const statusTone = getProjectStatusTone(project.status, project.progress);

  const defaultCover =
    "https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=1000&q=85";
  const coverImage =
    project.image?.trim() || project.imageUrl?.trim() || defaultCover;

  return (
    <div
      className="project-detail-app"
      style={
        {
          "--pd-status-accent": statusTone.accent,
          "--pd-status-bg": statusTone.bg,
          "--pd-status-border": statusTone.border,
          "--pd-status-ink": statusTone.ink,
          "--pd-status-track": statusTone.track,
        } as React.CSSProperties
      }
    >
      <main className="project-detail-main">
        <section className="project-detail-content">
          <div className="project-detail-top-nav">
            <Link to="/projects" className="project-detail-back-link">
              <ArrowLeft size={15} aria-hidden="true" />
              <span>{isEn ? "Back to Projects" : "Quay lại danh sách dự án"}</span>
            </Link>
          </div>

          <div className="project-detail-title-row">
            <div className="project-detail-title-copy">
              <div className="project-detail-badges">
                <Badge variant="secondary" className="project-detail-code-badge">
                  {project.projectCode}
                </Badge>
                <Badge variant="outline" className="project-detail-status-badge">
                  <span className="project-detail-status-dot" aria-hidden="true" />
                  {project.status}
                </Badge>
              </div>
              <h1>{project.name}</h1>
              <div className="project-detail-meta">
                <span>
                  <MapPin size={15} />
                  {project.location}
                </span>
              </div>
            </div>

            <div className="project-detail-title-actions">
              <Button type="button" variant="outline" className="project-detail-edit-button" onClick={() => setIsEditOpen(true)}>
                <Pencil size={15} />
                Chỉnh sửa
              </Button>
              <Button type="button" className="project-detail-export-button" onClick={handleExport}>
                <Share2 size={15} />
                Xuất báo cáo
              </Button>
            </div>
          </div>

          <div className="project-detail-summary-grid">
            <Card className="project-detail-progress-card block gap-0 py-0">
              <div className="project-detail-card-title">
                <h2>Tiến độ tổng thể</h2>
                <span>
                  <TrendingUp size={18} />
                </span>
              </div>

              <div className="project-detail-progress-body">
                <div
                  className="project-detail-progress-ring"
                  aria-label={`Tiến độ hoàn thành ${project.progress}%`}
                  style={{
                    background: `conic-gradient(from -90deg, ${statusTone.accent} 0 ${project.progress}%, ${statusTone.track} ${project.progress}% 100%)`,
                  }}
                >
                  <div>
                    <strong>{project.progress}%</strong>
                    <span>Hoàn thành</span>
                  </div>
                </div>

                <div className="project-detail-progress-info">
                  <div>
                    <span>Giải ngân theo tiến độ</span>
                    <strong>{formatVnd(disbursedBudget)}</strong>
                    <Progress value={project.progress} className="project-detail-time-track" indicatorClassName="project-detail-time-indicator" />
                  </div>
                  <div className="project-detail-budget">
                    <span>{project.leftLabel}</span>
                    <strong>{project.leftValue}</strong>
                  </div>
                </div>
              </div>
            </Card>

            <Card className="project-detail-workforce-card block gap-0 py-0">
              <div className="project-detail-workforce-title">
                <h2>
                  <span className="project-detail-workforce-icon">
                    <UsersRound size={18} />
                  </span>
                  {project.rightLabel}
                </h2>
                <ChevronRight size={20} />
              </div>

              <div className="project-detail-workforce-stats">
                <div className="is-blue">
                  <span>Kỹ sư giám sát</span>
                  <strong>
                    {engineersCount} <small>người</small>
                  </strong>
                </div>
                <div className="is-emerald">
                  <span>Công nhân thi công</span>
                  <strong>
                    {workersCount} <small>người</small>
                  </strong>
                </div>
              </div>

              <Button type="button" onClick={() => setActiveTab("people")}>
                Quản lý chấm công
              </Button>
            </Card>
          </div>

          <nav className="project-detail-tabs" aria-label="Nội dung dự án">
            {projectTabs.map((tab) => {
              const TabIcon = tab.icon;
              return (
                <Button
                  key={tab.id}
                  type="button"
                  variant="ghost"
                  data-tone={tab.tone}
                  className={activeTab === tab.id ? "active" : ""}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <TabIcon size={14} className="mr-1.5 inline-block shrink-0" aria-hidden="true" />
                  {tab.label}
                </Button>
              );
            })}
          </nav>

          <section className="project-detail-tab-panel" aria-live="polite">
            <span className="sr-only">
              Đang xem mục{" "}
              {projectTabs.find((tab) => tab.id === activeTab)?.label ?? activeTab}
            </span>

            {activeTab === "overview" && (
              <div className="project-overview-grid">
                <div className="project-overview-stack">
                  <article className="project-overview-card is-status-accent">
                    <div className="project-overview-hero">
                      <img
                        src={coverImage}
                        alt={`Phối cảnh dự án ${project.name}`}
                        onError={(event) => {
                          event.currentTarget.onerror = null;
                          event.currentTarget.src = defaultCover;
                        }}
                      />
                      <div className="project-overview-hero-overlay">
                        <div className="project-overview-hero-top">
                          <span className="project-overview-pill">
                            <span className="project-overview-pill-dot" />
                            {project.status}
                          </span>
                          <span className="project-overview-pill">
                            Mã: {project.projectCode}
                          </span>
                        </div>
                        <div className="project-overview-hero-bottom">
                          <h3>{project.name}</h3>
                          <p>
                            <MapPin size={14} />
                            {project.location}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="project-overview-dossier">
                      <p className="project-overview-description">
                        Công trình <strong>{project.name}</strong> ({project.projectCode}) đang ở trạng thái{" "}
                        <strong>{project.status.toLowerCase()}</strong> tại khu vực{" "}
                        <strong>{project.location}</strong> với mức hoàn thành tổng thể{" "}
                        <strong>{project.progress}%</strong>. Hồ sơ kỹ thuật, định mức vật tư và nhật ký an toàn được đồng bộ trực tiếp theo ca thi công.
                      </p>

                      <div className="project-overview-metrics">
                        <div className="project-overview-metric-box is-gold">
                          <span>Tổng ngân sách dự kiến</span>
                          <strong>{project.leftValue}</strong>
                        </div>
                        <div className="project-overview-metric-box is-emerald">
                          <span>Hạn mức còn lại</span>
                          <strong>{formatVnd(remainingBudget)}</strong>
                        </div>
                        <div className="project-overview-metric-box is-blue">
                          <span>Quy mô nhân sự</span>
                          <strong>{project.rightValue}</strong>
                        </div>
                        <div className="project-overview-metric-box is-teal">
                          <span>Tình trạng an toàn (HSE)</span>
                          <strong>100% đạt chuẩn</strong>
                        </div>
                      </div>
                    </div>
                  </article>

                  <article className="project-overview-card is-blue-accent">
                    <div className="project-overview-section-header is-blue">
                      <h3>
                        <Layers size={17} />
                        Lộ trình & Mốc thi công chính
                      </h3>
                      <span className="project-overview-eyebrow is-blue">
                        {project.progress}% hoàn thành
                      </span>
                    </div>

                    <div className="project-overview-milestones">
                      {milestones.map((milestone) => (
                        <div
                          key={milestone.step}
                          className={`project-milestone-item is-${milestone.state}`}
                        >
                          <div
                            className={`project-milestone-icon is-${milestone.state}`}
                          >
                            {milestone.state === "done" ? (
                              <CheckCircle2 size={18} />
                            ) : (
                              milestone.step
                            )}
                          </div>
                          <div className="project-milestone-body">
                            <div className="project-milestone-row">
                              <strong>{milestone.title}</strong>
                              <span
                                className={`project-milestone-tag is-${milestone.state}`}
                              >
                                {milestone.label}
                              </span>
                            </div>
                            <p>{milestone.detail}</p>
                            <div className="project-milestone-bar">
                              <span
                                className={`is-${milestone.state}`}
                                style={{ width: `${milestone.phaseProgress}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </article>
                </div>

                <div className="project-overview-stack">
                  <article className="project-overview-card is-emerald-accent">
                    <div className="project-overview-section-header is-emerald">
                      <h3>
                        <Banknote size={17} />
                        Cơ cấu phân bổ ngân sách
                      </h3>
                      <span className="project-overview-eyebrow is-emerald">
                        {project.projectCode}
                      </span>
                    </div>

                    <div className="project-overview-Allocations">
                      {budgetAllocations.map((item) => (
                        <div
                          key={item.label}
                          className="project-allocation-row"
                        >
                          <div className="project-allocation-copy">
                            <span>{item.label}</span>
                            <strong className={item.tone}>{item.share}%</strong>
                          </div>
                          <div className="project-milestone-bar">
                            <span
                              className={item.tone}
                              style={{ width: `${item.share}%` }}
                            />
                          </div>
                          <div className="project-allocation-sub">
                            <span>Hạn mức phân bổ</span>
                            <span>{item.amount}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </article>

                  <article className="project-overview-card is-amber-accent">
                    <div className="project-overview-section-header is-amber">
                      <h3>
                        <HardHat size={17} />
                        Nhịp độ công trường hôm nay
                      </h3>
                    </div>

                    <div className="project-site-pulse">
                      <div className="project-pulse-item is-amber">
                        <div className="project-pulse-icon is-amber">
                          <CloudSun size={18} />
                        </div>
                        <div className="project-pulse-copy">
                          <strong>Thời tiết thuận lợi · 29°C Nắng nhẹ</strong>
                          <p>
                            Độ ẩm 64% tại {project.location}, đủ điều kiện đổ bê tông và cẩu lắp tầng cao.
                          </p>
                        </div>
                      </div>

                      <div className="project-pulse-item is-emerald">
                        <div className="project-pulse-icon is-emerald">
                          <ShieldCheck size={18} />
                        </div>
                        <div className="project-pulse-copy">
                          <strong>Kiểm định an toàn đầu ca hoàn tất</strong>
                          <p>
                            {project.expectedPersonnel} nhân sự đã trang bị đầy đủ bảo hộ lao động (PPE) và thẻ ra vào.
                          </p>
                        </div>
                      </div>

                      <div className="project-pulse-item is-blue">
                        <div className="project-pulse-icon is-blue">
                          <Clock size={18} />
                        </div>
                        <div className="project-pulse-copy">
                          <strong>Báo cáo nghiệm thu giai đoạn</strong>
                          <p>
                            Cập nhật hồ sơ bản vẽ hoàn công và nhật ký giám sát định kỳ tuần này.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="project-quick-links">
                      <button
                        type="button"
                        className="project-quick-link-btn"
                        data-tone="blue"
                        onClick={() => setActiveTab("tasks")}
                      >
                        <span>Hạng mục công việc</span>
                        <ArrowUpRight size={15} />
                      </button>
                      <button
                        type="button"
                        className="project-quick-link-btn"
                        data-tone="amber"
                        onClick={() => setActiveTab("materials")}
                      >
                        <span>Định mức vật tư</span>
                        <ArrowUpRight size={15} />
                      </button>
                      <Link
                        to="/files"
                        className="project-quick-link-btn"
                        data-tone="teal"
                      >
                        <span>Hồ sơ & Bản vẽ CAD</span>
                        <ArrowUpRight size={15} />
                      </Link>
                      <Link
                        to="/managed-fields"
                        className="project-quick-link-btn"
                        data-tone="emerald"
                      >
                        <span>Nhật ký hiện trường</span>
                        <ArrowUpRight size={15} />
                      </Link>
                    </div>
                  </article>
                </div>
              </div>
            )}

            {activeTab === "tasks" && (
              <ProjectTasksTab
                key={project.id}
                project={project}
                onOpenSettings={() => setActiveTab("settings")}
              />
            )}

            {activeTab === "people" && (
              <EmployeeManager project={project} />
            )}

            {activeTab === "materials" && (
              <MaterialsPage project={project} embedded />
            )}

            {activeTab === "settings" && (
              <ProjectSettingsTab
                key={project.id}
                project={project}
                onProjectUpdated={(updated) => {
                  if (updated) {
                    setResult({ id: projectId ?? "", project: updated });
                  }
                  retry();
                }}
              />
            )}

            {activeTab === "files" && (
              <article className="project-overview-card is-teal-accent">
                <div className="project-overview-section-header is-teal">
                  <h3>
                    <FileText size={17} />
                    Phân hệ Tài liệu · {project.name}
                  </h3>
                  <span className="project-overview-eyebrow is-teal">
                    {project.projectCode}
                  </span>
                </div>
                <div className="project-overview-dossier">
                  <p className="project-overview-description">
                    Dữ liệu chi tiết mục <strong>Tài liệu</strong> của công trình{" "}
                    <strong>{project.name}</strong> đang được đồng bộ với tiến độ{" "}
                    <strong>{project.progress}%</strong>. Bạn có thể quay lại tab{" "}
                    <strong>Tổng quan</strong> hoặc mở trực tiếp kho tài liệu và nhật ký hiện trường.
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setActiveTab("overview")}
                    >
                      Xem Tổng quan dự án
                    </Button>
                    <Link
                      to="/files"
                      className="project-quick-link-btn"
                    >
                      <span>Mở trung tâm Tài liệu & Bản vẽ</span>
                      <ArrowUpRight size={15} />
                    </Link>
                  </div>
                </div>
              </article>
            )}
          </section>
        </section>
      </main>
      {isEditOpen && <AddProjectModal
        key={project.id}
        open
        mode="edit"
        existingIds={[]}
        initialValues={{
          id: project.projectCode,
          name: project.name,
          location: project.location,
          status: project.status,
          progress: project.progress,
          budget: project.budget,
          teamSize: project.expectedPersonnel,
          image: project.image,
          managerIds: project.managerIds,
          participantIds: project.participantIds,
        }}
        onCancel={() => setIsEditOpen(false)}
        onCreate={handleUpdate}
      />}
    </div>
  );
}
