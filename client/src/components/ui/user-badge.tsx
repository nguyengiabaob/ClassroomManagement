import { useState, type ReactElement } from "react";
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import { Briefcase, Building2, CalendarDays } from "lucide-react";

import { cn } from "@/lib/utils";

interface UserTone {
  accent: string;
  bg: string;
  soft: string;
  border: string;
  ink: string;
}

const USER_TONES: UserTone[] = [
  {
    accent: "#2563eb",
    bg: "#eff6ff",
    soft: "#dbeafe",
    border: "#93c5fd",
    ink: "#1d4ed8",
  },
  {
    accent: "#059669",
    bg: "#ecfdf5",
    soft: "#d1fae5",
    border: "#6ee7b7",
    ink: "#047857",
  },
  {
    accent: "#d97706",
    bg: "#fffbeb",
    soft: "#fef3c7",
    border: "#fcd34d",
    ink: "#b45309",
  },
  {
    accent: "#00766b",
    bg: "#e6f4f2",
    soft: "#cdeae5",
    border: "#80c4ba",
    ink: "#00574f",
  },
  {
    accent: "#e11d48",
    bg: "#fff1f2",
    soft: "#ffe4e6",
    border: "#fda4af",
    ink: "#be123c",
  },
  {
    accent: "#0284c7",
    bg: "#f0f9ff",
    soft: "#e0f2fe",
    border: "#7dd3fc",
    ink: "#0369a1",
  },
];

function getToneForName(name: string): UserTone {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return USER_TONES[hash % USER_TONES.length];
}

function getUserInitials(name: string): string {
  const clean = name
    .replace(/^(KS\.|KTS\.|TS\.|Tổ trưởng|Đội)\s*/i, "")
    .trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "NV";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function UserAvatarCircle({
  name,
  avatarUrl,
  tone,
  sizeClass,
  textClass,
}: {
  name: string;
  avatarUrl?: string;
  tone: UserTone;
  sizeClass: string;
  textClass: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        onError={() => setImgFailed(true)}
        className={cn(
          sizeClass,
          "shrink-0 rounded-full border object-cover",
        )}
        style={{ borderColor: tone.border }}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        sizeClass,
        textClass,
        "inline-flex shrink-0 items-center justify-center rounded-full border font-bold select-none",
      )}
      style={{
        backgroundColor: tone.soft,
        borderColor: tone.border,
        color: tone.ink,
      }}
    >
      {getUserInitials(name)}
    </span>
  );
}

export interface UserBadgeProps {
  name: string;
  role?: string;
  department?: string;
  date?: string;
  avatarUrl?: string;
  size?: "xs" | "sm" | "md";
  showName?: boolean;
  className?: string;
  nameClassName?: string;
  trigger?: ReactElement;
}

const AVATAR_SIZES = {
  xs: { box: "size-5", text: "text-[9.5px]" },
  sm: { box: "size-[26px]", text: "text-[10.5px]" },
  md: { box: "size-[30px]", text: "text-[11px]" },
} as const;

export function UserBadge({
  name,
  role,
  department,
  date,
  avatarUrl,
  size = "sm",
  showName = true,
  className,
  nameClassName,
  trigger,
}: UserBadgeProps) {
  const safeName = name?.trim() || "—";
  const tone = getToneForName(safeName);
  const avatarCfg = AVATAR_SIZES[size];
  const displayRole = role?.trim() || "Chưa cập nhật";
  const displayDepartment = department?.trim() || "Chưa cập nhật";

  return (
    <TooltipPrimitive.Root>
      {trigger ? (
        <TooltipPrimitive.Trigger render={trigger} />
      ) : (
        <TooltipPrimitive.Trigger
          render={
            <span
              tabIndex={0}
              className={cn(
                "inline-flex max-w-full min-w-0 cursor-default items-center gap-2 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#2563eb]/35",
                className,
              )}
            />
          }
        >
          <UserAvatarCircle
            name={safeName}
            avatarUrl={avatarUrl}
            tone={tone}
            sizeClass={avatarCfg.box}
            textClass={avatarCfg.text}
          />
          {showName && (
            <span
              className={cn(
                "truncate text-[13px] font-medium text-[#111111]",
                nameClassName,
              )}
            >
              {safeName}
            </span>
          )}
        </TooltipPrimitive.Trigger>
      )}

      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Positioner
          side="top"
          sideOffset={8}
          align="start"
          className="isolate z-[70]"
        >
          <TooltipPrimitive.Popup
            data-slot="user-hover-card"
            className="w-[272px] origin-(--transform-origin) overflow-hidden rounded-xl border border-[#e4e8ea] bg-white text-left text-[#111111] shadow-[0_18px_42px_-12px_rgba(17,24,32,0.22),0_4px_12px_-2px_rgba(17,24,32,0.08)] transition-[opacity,transform] duration-150 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none"
            style={{ borderTop: `3px solid ${tone.accent}` }}
          >
            <div
              className="flex items-center gap-3 border-b border-[#f0efeb] px-3.5 py-3"
              style={{ backgroundColor: tone.bg }}
            >
              <UserAvatarCircle
                name={safeName}
                avatarUrl={avatarUrl}
                tone={tone}
                sizeClass="size-11"
                textClass="text-sm"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] leading-snug font-bold text-[#111111]">
                  {safeName}
                </p>
                <span
                  className="mt-1 inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold"
                  style={{
                    backgroundColor: "#ffffff",
                    borderColor: tone.border,
                    color: tone.ink,
                  }}
                >
                  {displayRole}
                </span>
              </div>
            </div>

            <div className="space-y-2 px-3.5 py-3 text-[12px]">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="grid size-6 shrink-0 place-items-center rounded-md border"
                  style={{
                    backgroundColor: tone.bg,
                    borderColor: tone.border,
                    color: tone.ink,
                  }}
                >
                  <Briefcase size={12} />
                </span>
                <div className="min-w-0 flex-1">
                  <span className="block text-[10.5px] font-medium text-[#64748b]">
                    Chức vụ
                  </span>
                  <span className="block truncate font-semibold text-[#111111]">
                    {displayRole}
                  </span>
                </div>
              </div>

              {date && (
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="grid size-6 shrink-0 place-items-center rounded-md border border-[#ead4a8] bg-[#fdf8ec] text-[#855f1b]"
                  >
                    <CalendarDays size={12} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[10.5px] font-medium text-[#64748b]">
                      Ngày
                    </span>
                    <span className="block truncate font-semibold text-[#111111] tabular-nums">
                      {date}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="grid size-6 shrink-0 place-items-center rounded-md border border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]"
                >
                  <Building2 size={12} />
                </span>
                <div className="min-w-0 flex-1">
                  <span className="block text-[10.5px] font-medium text-[#64748b]">
                    Phòng ban
                  </span>
                  <span className="block truncate font-semibold text-[#111111]">
                    {displayDepartment}
                  </span>
                </div>
              </div>
            </div>
          </TooltipPrimitive.Popup>
        </TooltipPrimitive.Positioner>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
