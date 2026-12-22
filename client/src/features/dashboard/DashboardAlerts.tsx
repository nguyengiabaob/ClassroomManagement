import { AlertTriangle, ArrowRight, BellRing, CheckCircle2, Package } from "lucide-react";
import { Link } from "react-router";

import { useLanguage } from "@/features/Language/LanguageContext";
import type { AppNotification } from "@/features/Notifications/notificationService";

interface DashboardAlertsProps {
  alerts: AppNotification[];
}

export function DashboardAlerts({ alerts }: DashboardAlertsProps) {
  const { t } = useLanguage();
  const visibleAlerts = alerts.slice(0, 4);
  const hasAlerts = visibleAlerts.length > 0;

  return (
    <section
      aria-labelledby="dashboard-alerts-heading"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4 ${
          hasAlerts
            ? "bg-[#fff8f8] dark:bg-card"
            : "bg-[#f0fdfa] dark:bg-card"
        }`}
      >
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`grid size-8 shrink-0 place-items-center rounded-lg border ${
              hasAlerts
                ? "border-[#fecdd3] bg-[#fff1f2] text-[#e11d48] dark:border-[#682135] dark:bg-[#2c151b] dark:text-[#fda4af]"
                : "border-[#a7f3d0] bg-[#ecfdf5] text-[#059669] dark:border-[#14533c] dark:bg-[#11261e] dark:text-[#34d399]"
            }`}
          >
            {hasAlerts ? (
              <BellRing className="size-4" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
          </span>
          <div>
            <h2
              id="dashboard-alerts-heading"
              className="text-sm font-semibold text-foreground"
            >
              {t("Cảnh báo cần xử lý")}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              {alerts.length} {t("mục từ tồn kho vật tư & nghiệm thu QA/QC")}
            </p>
          </div>
        </div>
        <Link
          to="/notifications"
          className={`inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8 ${
            hasAlerts
              ? "text-[#be123c] hover:bg-[#fff1f2] dark:text-[#fda4af] dark:hover:bg-accent"
              : "text-[#047857] hover:bg-[#ecfdf5] dark:text-[#6ee7b7] dark:hover:bg-accent"
          }`}
        >
          <span>{t("Xem tất cả")}</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {visibleAlerts.length === 0 ? (
        <div className="p-5">
          <div className="flex items-center gap-2.5 rounded-lg border border-dashed border-[#a7f3d0] bg-[#ecfdf5]/60 px-4 py-4 text-sm text-[#065f46] dark:border-[#14533c] dark:bg-[#11261e]/40 dark:text-[#6ee7b7]">
            <CheckCircle2
              className="size-4 shrink-0 text-[#059669] dark:text-[#34d399]"
              aria-hidden="true"
            />
            <span>{t("Không có cảnh báo khẩn cấp trong phạm vi này.")}</span>
          </div>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {visibleAlerts.map((item) => {
            const isUrgent = item.severity === "urgent";
            const Icon = item.category === "material" ? Package : AlertTriangle;
            return (
              <li key={item.id}>
                <Link
                  to={item.targetUrl}
                  className={`flex items-start gap-3 border-l-[3px] px-5 py-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                    isUrgent
                      ? "border-l-[#e11d48] bg-[#fffafa] hover:bg-[#fff1f2]/80 dark:bg-[#2a151b]/30 dark:hover:bg-[#2c151b]/60"
                      : "border-l-[#d97706] bg-[#fffdf5] hover:bg-[#fffbeb] dark:bg-[#2c210e]/25 dark:hover:bg-[#2c210e]/50"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg border ${
                      isUrgent
                        ? "border-[#fecdd3] bg-[#fff1f2] text-[#e11d48] dark:border-[#682135] dark:bg-[#2c151b] dark:text-[#fda4af]"
                        : "border-[#fde68a] bg-[#fffbeb] text-[#d97706] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fbbf24]"
                    }`}
                  >
                    <Icon className="size-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-[13px] font-medium text-foreground">
                        {item.title}
                      </p>
                      <span
                        className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                          isUrgent
                            ? "border-[#fecdd3] bg-[#ffe4e6] text-[#9f1239] dark:border-[#682135] dark:bg-[#2c1a20] dark:text-[#fda4af]"
                            : "border-[#fde68a] bg-[#fef3c7] text-[#92400e] dark:border-[#784910] dark:bg-[#332712] dark:text-[#fcd34d]"
                        }`}
                      >
                        {isUrgent ? t("Khẩn cấp") : t("Cảnh báo")}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11.5px] text-muted-foreground">
                      {item.detail}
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
