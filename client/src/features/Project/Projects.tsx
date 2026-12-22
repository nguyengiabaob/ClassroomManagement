import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Compass,
  HardHat,
  Layers,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { Link } from "react-router";
import { toast } from "sonner";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { subscribeAiDomainUpdated } from "@/features/AI/aiStreamClient";

import { Input } from "@/components/ui/input";
import AddProjectModal, {
  type NewProjectValues,
  type ProjectStatus,
} from "./AddProjectModal";
import {
  createProject as createProjectRequest,
  getProjectError,
  getProjects,
  toProjectData,
  type ListProjects,
  type ProjectItem,
} from "./projectService";
import "./Projects.css";

const DEFAULT_PROJECT_IMAGE =
  "https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=1000&q=85";

type StatusTab = "Tất cả" | ProjectStatus;

const STATUS_TAB_ITEMS: Array<{
  value: StatusTab;
  label: string;
  tone: "all" | "active" | "planning" | "done";
  icon: typeof Layers;
}> = [
  { value: "Tất cả", label: "Tất cả dự án", tone: "all", icon: Layers },
  {
    value: "Đang thi công",
    label: "Đang thi công",
    tone: "active",
    icon: HardHat,
  },
  {
    value: "Lập kế hoạch",
    label: "Lập kế hoạch",
    tone: "planning",
    icon: Compass,
  },
  {
    value: "Hoàn thành",
    label: "Hoàn thành",
    tone: "done",
    icon: CheckCircle2,
  },
];

function getStatusTone(status?: string): "active" | "planning" | "done" {
  const lower = (status || "").toLocaleLowerCase("vi");
  if (lower.includes("hoàn thành")) return "done";
  if (lower.includes("lập kế hoạch")) return "planning";
  return "active";
}

function getProgressTone(
  progress: number,
  status?: string,
): "done" | "active" | "planning" | "danger" {
  if (getStatusTone(status) === "done" || progress >= 80) return "done";
  if (getStatusTone(status) === "planning") return "planning";
  if (progress >= 45) return "active";
  return "danger";
}

function ProjectCard({ project }: { project: ProjectItem }) {
  const tone = getStatusTone(project.status);
  const progress = Math.min(100, Math.max(0, project.progress));
  const progressTone = getProgressTone(progress, project.status);
  const imageUrl =
    project.image?.trim() || project.imageUrl?.trim() || DEFAULT_PROJECT_IMAGE;

  return (
    <Link
      to={`/projects/${project.id}`}
      state={{ project }}
      className="projects-card-link"
      aria-label={`Xem chi tiết dự án ${project.name}`}
    >
      <article className="projects-card" data-tone={tone}>
        <div className="projects-card-image">
          <img
            src={imageUrl}
            alt={`Dự án ${project.name}`}
            onError={(event) => {
              event.currentTarget.onerror = null;
              event.currentTarget.src = DEFAULT_PROJECT_IMAGE;
            }}
          />
          <span className={`projects-status is-tone-${tone}`}>
            {project.status}
          </span>
          <span className="projects-code-badge">{project.projectCode}</span>
        </div>

        <div className="projects-card-content">
          <div className="projects-card-heading">
            <h2>{project.name}</h2>
          </div>

          <p className="projects-location">
            <MapPin size={14} strokeWidth={2} aria-hidden="true" />
            <span>{project.location}</span>
          </p>

          <div className="projects-progress-copy">
            <strong>Tiến độ tổng thể</strong>
            <span className={`projects-progress-pill is-${progressTone}`}>
              {progress}%
            </span>
          </div>
          <div
            className={`projects-progress is-${progressTone}`}
            role="progressbar"
            aria-label={`Tiến độ dự án ${project.name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <span style={{ width: `${progress}%` }} />
          </div>

          <div className="projects-card-stats">
            <div className="projects-stat-box">
              <span>{project.leftLabel}</span>
              <strong>{project.leftValue}</strong>
            </div>
            <div className="projects-stat-box">
              <span>{project.rightLabel}</span>
              <strong>{project.rightValue}</strong>
            </div>
          </div>
        </div>
      </article>
    </Link>
  );
}

export default function Projects() {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusTab>("Tất cả");
  const [projects, setProjects] = useState<ListProjects>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getProjects(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setProjects(data);
          setError("");
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setError(getProjectError(error));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    return subscribeAiDomainUpdated((detail) => {
      if (detail.domains.includes("projects")) {
        setReload((value) => value + 1);
      }
    });
  }, []);

  const retry = () => {
    setLoading(true);
    setError("");
    setReload((value) => value + 1);
  };

  const allProjects = useMemo(() => projects?.data ?? [], [projects]);

  const statusCounts = useMemo(() => {
    const counts: Record<StatusTab, number> = {
      "Tất cả": allProjects.length,
      "Đang thi công": 0,
      "Lập kế hoạch": 0,
      "Hoàn thành": 0,
    };
    for (const p of allProjects) {
      if (p.status === "Đang thi công") counts["Đang thi công"] += 1;
      else if (p.status === "Lập kế hoạch") counts["Lập kế hoạch"] += 1;
      else if (p.status === "Hoàn thành") counts["Hoàn thành"] += 1;
    }
    return counts;
  }, [allProjects]);

  const visibleProjects = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("vi");

    return allProjects.filter((project) => {
      const matchesStatus = status === "Tất cả" || project.status === status;
      const matchesQuery =
        !normalizedQuery ||
        `${project.name} ${project.location} ${project.projectCode}`
          .toLocaleLowerCase("vi")
          .includes(normalizedQuery);

      return matchesStatus && matchesQuery;
    });
  }, [allProjects, query, status]);

  const createProject = async (values: NewProjectValues) => {
    try {
      await createProjectRequest(toProjectData(values));
    } catch (error) {
      throw new Error(getProjectError(error));
    }
    setIsCreateOpen(false);
    toast.success("Đã tạo dự án mới");
    retry();
  };

  const hasFilter = status !== "Tất cả" || Boolean(query.trim());

  return (
    <div className="projects-app">
      <main className="projects-main">
        <section className="projects-content">
          {/* Framed Vibrant Header Band */}
          <div className="projects-hero-band">
            <div className="projects-title-row">
              <div className="projects-title-left">
                <span className="projects-title-mark" aria-hidden="true">
                  <Building2 size={19} />
                </span>
                <div>
                  <h1>Danh sách dự án</h1>
                  <p>
                    Quản lý và theo dõi tiến độ thi công các công trình hiện
                    tại.
                  </p>
                </div>
              </div>

              <div className="projects-page-actions">
                <button
                  type="button"
                  className="projects-create-button"
                  onClick={() => setIsCreateOpen(true)}
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>Thêm dự án mới</span>
                </button>
              </div>
            </div>

            {/* Color-Coded Status Tabs Strip */}
            <div
              className="projects-status-tabs"
              role="tablist"
              aria-label="Lọc dự án theo trạng thái"
            >
              {STATUS_TAB_ITEMS.map(({ value, label, tone, icon: TabIcon }) => {
                const isActive = status === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    data-tone={tone}
                    aria-selected={isActive}
                    className={`projects-status-tab ${isActive ? "is-active" : ""}`}
                    onClick={() => setStatus(value)}
                  >
                    <span className="projects-status-tab-head">
                      <span className="projects-status-tab-label">{label}</span>
                      <span
                        className="projects-status-tab-icon"
                        aria-hidden="true"
                      >
                        <TabIcon size={14} />
                      </span>
                    </span>
                    <span className="projects-status-tab-count">
                      {loading ? "—" : statusCounts[value]}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Search & Count Toolbar */}
            <div className="projects-toolbar">
              <div className="projects-toolbar-search">
                <Search
                  size={14}
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#6b7280]"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm theo tên, mã dự án hoặc địa điểm..."
                  aria-label="Tìm kiếm dự án"
                  className="h-9 border-[#d4d1c9] bg-white pl-9 text-xs"
                />
              </div>

              <div className="flex items-center gap-2.5">
                {hasFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatus("Tất cả");
                      setQuery("");
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold text-[#855f1b] hover:bg-[#f6ebd5]"
                  >
                    <X size={13} aria-hidden="true" />
                    <span>Xóa lọc</span>
                  </button>
                )}
                <span className="projects-count-note">
                  {loading
                    ? "Đang đồng bộ..."
                    : `${visibleProjects.length} / ${allProjects.length} công trình`}
                </span>
              </div>
            </div>
          </div>

          {loading && (
            <div
              className="projects-loading-state"
              role="status"
              aria-live="polite"
            >
              <div className="projects-spinner-card">
                <div className="projects-spinner-visual" aria-hidden="true">
                  <span className="projects-spinner-ring" />
                  <span className="projects-spinner-core" />
                </div>
                <div className="projects-spinner-copy">
                  <strong>Đang tải danh sách dự án...</strong>
                  <span>
                    Đồng bộ dữ liệu tiến độ thi công, ngân sách và hồ sơ công
                    trình
                  </span>
                </div>
              </div>

              <div
                className="projects-grid projects-skeleton-grid"
                aria-hidden="true"
              >
                {[0, 1, 2].map((item) => (
                  <div key={item} className="projects-skeleton-card">
                    <div className="projects-skeleton-Banner" />
                    <div className="projects-skeleton-body">
                      <span className="projects-skeleton-line is-title" />
                      <span className="projects-skeleton-line is-sub" />
                      <span className="projects-skeleton-line is-bar" />
                      <div className="projects-skeleton-stats">
                        <span className="projects-skeleton-line is-stat" />
                        <span className="projects-skeleton-line is-stat" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!loading && error && (
            <div role="alert" className="projects-error-card">
              <div className="flex items-start gap-3">
                <span className="projects-error-icon" aria-hidden="true">
                  <AlertTriangle size={18} />
                </span>
                <div>
                  <strong>Không thể tải danh sách dự án</strong>
                  <p>{error}</p>
                </div>
              </div>
              <button
                type="button"
                className="projects-retry-btn"
                onClick={retry}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>Thử lại</span>
              </button>
            </div>
          )}

          {!loading && !error && visibleProjects.length > 0 && (
            <div className="projects-grid">
              {visibleProjects.slice(0, 3).map((project) => (
                <ProjectCard key={project.id} project={project} />
              ))}

              {!query.trim() && status === "Tất cả" && (
                <button
                  type="button"
                  className="projects-add-card"
                  onClick={() => setIsCreateOpen(true)}
                >
                  <span className="projects-add-icon">
                    <Plus size={28} strokeWidth={2} />
                  </span>
                  <strong>Khởi tạo dự án mới</strong>
                  <span>
                    Thiết lập các mốc tiến độ
                    <br />
                    và ngân sách cho công trình mới.
                  </span>
                </button>
              )}

              {visibleProjects.slice(3).map((project) => (
                <ProjectCard key={project.id} project={project} />
              ))}
            </div>
          )}

          {!loading && !error && visibleProjects.length === 0 && (
            <div className="projects-empty">
              <span className="projects-empty-icon" aria-hidden="true">
                <Search size={24} />
              </span>
              <h2>Không tìm thấy dự án</h2>
              <p>Hãy thử từ khóa hoặc chuyển sang trạng thái khác.</p>
              {hasFilter && (
                <button
                  type="button"
                  className="projects-retry-btn mt-4"
                  onClick={() => {
                    setStatus("Tất cả");
                    setQuery("");
                  }}
                >
                  Xóa bộ lọc
                </button>
              )}
            </div>
          )}
        </section>

        <button
          type="button"
          className="projects-floating-create"
          aria-label="Tạo dự án mới"
          onClick={() => setIsCreateOpen(true)}
        >
          <Plus size={26} />
        </button>
      </main>

      <AddProjectModal
        open={isCreateOpen}
        existingIds={allProjects.map((project) => project.projectCode)}
        onCancel={() => setIsCreateOpen(false)}
        onCreate={createProject}
      />
    </div>
  );
}
