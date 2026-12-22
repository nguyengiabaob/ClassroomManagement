import { AlertTriangle, ArrowRight, CheckCircle2, Package } from "lucide-react";
import { Link } from "react-router";

import { useLanguage } from "@/features/Language/LanguageContext";
import type { AppNotification } from "@/features/Notifications/notificationService";

interface DashboardAlertsProps {
  alerts: AppNotification[];
}

export function DashboardAlerts({ alerts }: DashboardAlertsProps) {
  const { t } = useLanguage();
  const visibleAlerts = alerts.slice(0, 4);

  return (
    <section
      aria-labelledby="dashboard-alerts-heading"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
        <div>
          <h2
            id="dashboard-alerts-heading"
            className="text-base font-semibold text-foreground"
          >
            {t("Cảnh báo cần xử lý")}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
            {alerts.length} {t("mục từ tồn kho vật tư & nghiệm thu QA/QC")}
          </p>
        </div>
        <Link
          to="/notifications"
          className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-xs font-medium text-[#855f1b] hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8 dark:text-[#deb975]"
        >
          <span>{t("Xem tất cả")}</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {visibleAlerts.length === 0 ? (
        <div className="p-5">
          <div className="flex items-center gap-2.5 rounded-lg border border-dashed border-border px-4 py-4 text-sm text-muted-foreground">
            <CheckCircle2
              className="size-4 shrink-0 text-[#247b50] dark:text-[#3fc07a]"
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
                  className="flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-muted/35 focus-visible:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <Icon
                    className={`mt-0.5 size-4 shrink-0 ${
                      isUrgent
                        ? "text-[#c4242a] dark:text-[#f28b9c]"
                        : "text-[#92400e] dark:text-[#f3c669]"
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-medium text-foreground">
                        {item.title}
                      </p>
                      <span
                        className={`inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ${
                          isUrgent
                            ? "bg-[#ffedea] text-[#831c1e] dark:bg-[#2c1a20] dark:text-[#f28b9c]"
                            : "bg-[#fffbeb] text-[#92400e] dark:bg-[#332712] dark:text-[#f3c669]"
                        }`}
                      >
                        {isUrgent ? t("Khẩn cấp") : t("Cảnh báo")}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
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
