import {
  ArrowRight,
  BookOpen,
  Clock,
  Headphones,
  PhoneCall,
  Settings,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Link } from "react-router";

const QUICK_GUIDES = [
  {
    title: "Quản lý dự án & tiến độ",
    desc: "Theo dõi tiến độ thi công, ngân sách giải ngân, nhân lực và các mốc nghiệm thu theo từng công trình.",
    to: "/projects",
    action: "Mở Dự án",
  },
  {
    title: "Kho tài liệu & chia sẻ công khai",
    desc: "Tải bản vẽ CAD/PDF, xem toàn màn hình và tạo liên kết chia sẻ không cần đăng nhập kèm thu hồi bất cứ lúc nào.",
    to: "/files",
    action: "Mở Hồ sơ & bản vẽ",
  },
  {
    title: "Quy trình phê duyệt & biểu mẫu",
    desc: "Khởi tạo luồng duyệt tự động, theo dõi bước đang chờ xử lý và hồ sơ trễ hạn.",
    to: "/workflows",
    action: "Mở Quy trình",
  },
  {
    title: "Vật tư & chấm công hiện trường",
    desc: "Kiểm soát định mức vật tư, CO/CQ và bảng phân công kỹ sư, tổ đội theo ca làm việc.",
    to: "/materials",
    action: "Mở Vật tư",
  },
];

export default function SupportPage() {
  return (
    <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-5 text-left">
      {/* Header Card */}
      <header className="flex flex-col justify-between gap-4 rounded-[14px] border border-[#e6decb] border-t-[3px] border-t-[#b88d3e] bg-white px-6 py-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3.5">
          <div className="grid size-11 shrink-0 place-items-center rounded-[11px] border border-[#ead4a8] bg-[#fdf8ec] text-[#855f1b]">
            <Headphones size={20} aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-[#1e1c22]">
              Trung tâm Hỗ trợ
            </h1>
            <p className="mt-1 text-[13px] text-[#5c5140]">
              Tra cứu nhanh hướng dẫn vận hành, liên hệ kỹ thuật viên hoặc hỏi
              trực tiếp AI Workspace.
            </p>
          </div>
        </div>

        <Link
          to="/chat"
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[8px] border border-[#9e762c] bg-[#b88d3e] px-4 text-xs font-semibold text-white no-underline transition-colors hover:bg-[#9e762c]"
        >
          <Sparkles size={14} aria-hidden="true" />
          Mở AI Workspace
        </Link>
      </header>

      {/* 3 Support Channels */}
      <section className="grid gap-4 md:grid-cols-3">
        <article className="flex flex-col justify-between gap-3 rounded-[14px] border border-[#ead4a8] border-t-[3px] border-t-[#b88d3e] bg-white p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="grid size-9 place-items-center rounded-[9px] border border-[#ead4a8] bg-[#fdf8ec] text-[#855f1b]">
                <Sparkles size={17} aria-hidden="true" />
              </span>
              <span className="rounded-full border border-[#ead4a8] bg-[#f6ebd5] px-2.5 py-0.5 text-[11px] font-semibold text-[#855f1b]">
                Trợ lý AI 24/7
              </span>
            </div>
            <h2 className="mt-3 text-[15px] font-semibold text-[#1e1c22]">
              AI Workspace
            </h2>
            <p className="mt-1 text-[12.5px] leading-[1.5] text-[#5c5140]">
              Hỏi đáp dữ liệu dự án, tóm tắt hồ sơ kỹ thuật, kiểm tra công việc
              và hỗ trợ xử lý nghiệp vụ ngay trong hệ thống.
            </p>
          </div>
          <Link
            to="/chat"
            className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#855f1b] hover:underline"
          >
            Bắt đầu trò chuyện
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </article>

        <article className="flex flex-col justify-between gap-3 rounded-[14px] border border-[#a7f3d0] border-t-[3px] border-t-[#059669] bg-white p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="grid size-9 place-items-center rounded-[9px] border border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]">
                <PhoneCall size={17} aria-hidden="true" />
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#a7f3d0] bg-[#ecfdf5] px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
                <Clock size={11} aria-hidden="true" />
                08:00 – 17:30
              </span>
            </div>
            <h2 className="mt-3 text-[15px] font-semibold text-[#1e1c22]">
              Tổng đài hỗ trợ kỹ thuật
            </h2>
            <p className="mt-1 text-[12.5px] leading-[1.5] text-[#5c5140]">
              Hỗ trợ xử lý sự cố tài khoản, phân quyền truy cập, cấu hình quy
              trình hoặc đồng bộ dữ liệu công trường (T2 – T7).
            </p>
          </div>
          <a
            href="tel:19006868"
            className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#047857] tabular-nums hover:underline"
          >
            Hotline: 1900 6868
            <ArrowRight size={13} aria-hidden="true" />
          </a>
        </article>

        <article className="flex flex-col justify-between gap-3 rounded-[14px] border border-[#bfdbfe] border-t-[3px] border-t-[#2563eb] bg-white p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="grid size-9 place-items-center rounded-[9px] border border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]">
                <ShieldCheck size={17} aria-hidden="true" />
              </span>
              <span className="rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#1d4ed8]">
                Hệ thống
              </span>
            </div>
            <h2 className="mt-3 text-[15px] font-semibold text-[#1e1c22]">
              Cài đặt & Bảo mật
            </h2>
            <p className="mt-1 text-[12.5px] leading-[1.5] text-[#5c5140]">
              Kiểm tra thông tin tài khoản, ngôn ngữ hiển thị và thông số mặc
              định của vật tư, công việc và kho tài liệu.
            </p>
          </div>
          <Link
            to="/settings"
            className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#1d4ed8] hover:underline"
          >
            <Settings size={13} aria-hidden="true" />
            Mở Cài đặt hệ thống
          </Link>
        </article>
      </section>

      {/* Quick Guides */}
      <section className="rounded-[14px] border border-[#e6decb] bg-white p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          <BookOpen size={17} className="text-[#855f1b]" aria-hidden="true" />
          <h2 className="text-[15.5px] font-semibold text-[#1e1c22]">
            Hướng dẫn thao tác nhanh
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {QUICK_GUIDES.map((guide) => (
            <div
              key={guide.to}
              className="flex flex-col justify-between gap-2.5 rounded-[11px] border border-[#ece6d9] border-l-[3px] border-l-[#deb975] bg-[#fdfcfa] p-4"
            >
              <div>
                <h3 className="text-[13.5px] font-semibold text-[#1e1c22]">
                  {guide.title}
                </h3>
                <p className="mt-1 text-[12.5px] leading-[1.5] text-[#5c5140]">
                  {guide.desc}
                </p>
              </div>
              <Link
                to={guide.to}
                className="inline-flex w-fit items-center gap-1 text-[12px] font-semibold text-[#855f1b] hover:underline"
              >
                {guide.action}
                <ArrowRight size={12} aria-hidden="true" />
              </Link>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
