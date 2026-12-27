import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCircle2,
  Clock,
  Package,
  ShieldAlert,
} from "lucide-react";
import { Link } from "react-router";

import { useLanguage } from "@/features/Language/LanguageContext";
import type { PortfolioAlertItem } from "./dashboardApiService";

interface DashboardAlertsProps {
  alerts: PortfolioAlertItem[];
  scopeLabel?: string;
  loading?: boolean;
}

export function DashboardAlerts({
  alerts,
  scopeLabel,
  loading,
}: DashboardAlertsProps) {
  const { language } = useLanguage();
  const isEn = language.toLowerCase().startsWith("en");
  const visibleAlerts = alerts.slice(0, 6);
  const hasAlerts = visibleAlerts.length > 0;

  return (
    <section
      aria-labelledby="dashboard-alerts-heading"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          {hasAlerts ? (
            <BellRing
              className="size-4 text-[#e11d48] dark:text-[#fda4af]"
              aria-hidden="true"
            />
          ) : (
            <CheckCircle2
              className="size-4 text-[#059669] dark:text-[#34d399]"
              aria-hidden="true"
            />
          )}
          <div>
            <h2
              id="dashboard-alerts-heading"
              className="text-sm font-semibold text-foreground"
            >
              {scopeLabel
                ? isEn
                  ? `Alerts · ${scopeLabel}`
                  : `Cảnh báo · ${scopeLabel}`
                : isEn
                  ? "Live Portfolio Alerts"
                  : "Cảnh báo danh mục trực tiếp"}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              {alerts.length}{" "}
              {isEn
                ? "alerts across P&L, materials, and schedule"
                : "cảnh báo từ P&L, vật tư, phê duyệt và tiến độ"}
            </p>
          </div>
        </div>
        <Link
          to="/notifications"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#855f1b] hover:underline dark:text-[#deb975]"
        >
          <span>{isEn ? "Notifications" : "Thông báo"}</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {loading ? (
        <div className="space-y-2.5 p-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-12 rounded bg-muted" />
          ))}
        </div>
      ) : visibleAlerts.length === 0 ? (
        <div className="p-5">
          <div className="flex items-center gap-2.5 rounded-lg border border-dashed border-[#a7f3d0] bg-[#ecfdf5]/60 px-4 py-4 text-xs text-[#065f46] dark:border-[#14533c] dark:bg-[#11261e]/40 dark:text-[#6ee7b7]">
            <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
            <span>
              {isEn
                ? "No active portfolio alerts in this scope."
                : "Không có cảnh báo rủi ro nào trong phạm vi lọc."}
            </span>
          </div>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {visibleAlerts.map((item) => {
            const isCritical = item.severity === "CRITICAL";
            const Icon =
              item.category === "material"
                ? Package
                : item.category === "task"
                  ? Clock
                  : isCritical
                    ? ShieldAlert
                    : AlertTriangle;

            return (
              <li key={item.id}>
                <Link
                  to={item.targetUrl}
                  className={`flex items-start gap-3 border-l-[3px] px-4 py-3 transition-colors hover:bg-muted/30 ${
                    isCritical
                      ? "border-l-[#e11d48]"
                      : item.severity === "WARNING"
                        ? "border-l-[#d97706]"
                        : "border-l-[#2563eb]"
                  }`}
                >
                  <Icon
                    className={`mt-0.5 size-4 shrink-0 ${
                      isCritical
                        ? "text-[#e11d48] dark:text-[#fda4af]"
                        : item.severity === "WARNING"
                          ? "text-[#d97706] dark:text-[#fcd34d]"
                          : "text-[#2563eb] dark:text-[#60a5fa]"
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {item.title}
                      </p>
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          isCritical
                            ? "bg-[#ffe4e6] text-[#be123c] dark:bg-[#2c151b] dark:text-[#fda4af]"
                            : item.severity === "WARNING"
                              ? "bg-[#fef3c7] text-[#b45309] dark:bg-[#2c210e] dark:text-[#fcd34d]"
                              : "bg-[#eff6ff] text-[#1d4ed8] dark:bg-[#132036] dark:text-[#93c5fd]"
                        }`}
                      >
                        {isCritical
                          ? isEn
                            ? "Critical"
                            : "Khẩn cấp"
                          : item.severity === "WARNING"
                            ? isEn
                              ? "Warning"
                              : "Cảnh báo"
                            : isEn
                              ? "Info"
                              : "Lưu ý"}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11.5px] text-muted-foreground">
                      {item.message}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
