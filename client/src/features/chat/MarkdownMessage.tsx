import { type ComponentPropsWithoutRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";

import { useLanguage } from "@/features/Language/LanguageContext";
import { cn } from "@/lib/utils";

interface MarkdownMessageProps {
  content: string;
  isStreaming?: boolean;
  className?: string;
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function CodeBlock({
  language,
  code,
}: {
  language: string;
  code: string;
}) {
  const { language: appLang } = useLanguage();
  const isEn = appLang.toLowerCase().startsWith("en");
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyToClipboard(code);
    if (!ok) {
      toast.error(isEn ? "Could not copy code" : "Không thể sao chép đoạn mã");
      return;
    }
    setCopied(true);
    toast.success(isEn ? "Copied code" : "Đã sao chép đoạn mã");
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="my-3 overflow-hidden rounded-lg border border-[#e6e2d8] bg-[#faf8f4] dark:border-border dark:bg-zinc-900/80">
      <div className="flex items-center justify-between border-b border-[#e6e2d8] bg-[#f4efe4] px-3 py-1.5 text-[11.5px] font-medium text-[#5d5f60] dark:border-border dark:bg-zinc-900 dark:text-zinc-400">
        <span className="truncate font-mono lowercase">
          {language || "text"}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11.5px] font-medium text-[#5d5f60] transition-colors hover:bg-white hover:text-[#1a1409] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b88d3e]/40 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
        >
          {copied ? (
            <>
              <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{isEn ? "Copied" : "Đã chép"}</span>
            </>
          ) : (
            <>
              <Copy className="size-3.5" />
              <span>{isEn ? "Copy" : "Sao chép"}</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 text-[12.5px] leading-relaxed text-[#1a1409] dark:text-zinc-100">
        <code className="font-mono">{code}</code>
      </pre>
    </div>
  );
}

const markdownComponents: Components = {
  h1: ({ children, ...props }) => (
    <h1
      className="mt-4 mb-2 text-[17px] font-semibold tracking-tight text-[#1a1409] first:mt-0 dark:text-zinc-100"
      {...props}
    >
      {children}
    </h1>
  ),
  h2: ({ children, ...props }) => (
    <h2
      className="mt-4 mb-2 text-[15.5px] font-semibold tracking-tight text-[#1a1409] first:mt-0 dark:text-zinc-100"
      {...props}
    >
      {children}
    </h2>
  ),
  h3: ({ children, ...props }) => (
    <h3
      className="mt-3 mb-1.5 text-[14.5px] font-semibold text-[#1a1409] first:mt-0 dark:text-zinc-100"
      {...props}
    >
      {children}
    </h3>
  ),
  p: ({ children, ...props }) => (
    <p
      className="my-2 text-[14px] leading-[1.65] text-[#1a1409] first:mt-0 last:mb-0 dark:text-zinc-100"
      {...props}
    >
      {children}
    </p>
  ),
  ul: ({ children, ...props }) => (
    <ul
      className="my-2 list-disc space-y-1 pl-5 text-[14px] leading-[1.6] text-[#1a1409] dark:text-zinc-100"
      {...props}
    >
      {children}
    </ul>
  ),
  ol: ({ children, ...props }) => (
    <ol
      className="my-2 list-decimal space-y-1 pl-5 text-[14px] leading-[1.6] text-[#1a1409] dark:text-zinc-100"
      {...props}
    >
      {children}
    </ol>
  ),
  li: ({ children, ...props }) => (
    <li className="pl-0.5 marker:text-[#855f1b] dark:marker:text-[#deb975]" {...props}>
      {children}
    </li>
  ),
  blockquote: ({ children, ...props }) => (
    <blockquote
      className="my-3 border-l-2 border-[#deb975] bg-[#fcf9f2] py-1.5 pr-3 pl-3.5 text-[13.5px] text-[#4b4336] dark:border-[#b88d3e] dark:bg-zinc-900/60 dark:text-zinc-300"
      {...props}
    >
      {children}
    </blockquote>
  ),
  a: ({ children, href, ...props }) => {
    const safeHref =
      typeof href === "string" &&
      (href.startsWith("http://") ||
        href.startsWith("https://") ||
        href.startsWith("/") ||
        href.startsWith("mailto:"))
        ? href
        : undefined;

    return (
      <a
        href={safeHref}
        target={safeHref?.startsWith("http") ? "_blank" : undefined}
        rel={safeHref?.startsWith("http") ? "noopener noreferrer" : undefined}
        className="font-medium text-[#2563eb] underline decoration-[#2563eb]/40 underline-offset-2 transition-colors hover:text-[#1d4ed8] dark:text-blue-400 dark:hover:text-blue-300"
        {...props}
      >
        {children}
      </a>
    );
  },
  hr: (props) => (
    <hr className="my-4 border-t border-[#e6e2d8] dark:border-border" {...props} />
  ),
  table: ({ children, ...props }) => (
    <div className="my-3 overflow-x-auto rounded-lg border border-[#e6e2d8] dark:border-border">
      <table className="w-full border-collapse text-left text-[13px]" {...props}>
        {children}
      </table>
    </div>
  ),
  thead: ({ children, ...props }) => (
    <thead
      className="border-b border-[#e6e2d8] bg-[#faf8f4] text-[#5d5f60] dark:border-border dark:bg-zinc-900 dark:text-zinc-300"
      {...props}
    >
      {children}
    </thead>
  ),
  tbody: ({ children, ...props }) => (
    <tbody
      className="divide-y divide-[#efece4] bg-white dark:divide-border dark:bg-zinc-950/40"
      {...props}
    >
      {children}
    </tbody>
  ),
  th: ({ children, ...props }) => (
    <th className="px-3 py-2 font-semibold whitespace-nowrap" {...props}>
      {children}
    </th>
  ),
  td: ({ children, ...props }) => (
    <td
      className="px-3 py-2 align-top text-[#1a1409] tabular-nums dark:text-zinc-200"
      {...props}
    >
      {children}
    </td>
  ),
  pre: ({ children }) => <>{children}</>,
  code: ({
    className,
    children,
    ...props
  }: ComponentPropsWithoutRef<"code">) => {
    const rawText = String(children ?? "").replace(/\n$/, "");
    const match = /language-([\w-]+)/.exec(className || "");
    const isBlock = Boolean(match) || rawText.includes("\n");

    if (isBlock) {
      return <CodeBlock language={match?.[1] ?? ""} code={rawText} />;
    }

    return (
      <code
        className="rounded border border-[#ebe4d5] bg-[#fcf9f2] px-1.5 py-0.5 font-mono text-[12.5px] text-[#6d4d13] dark:border-zinc-700 dark:bg-zinc-800 dark:text-[#deb975]"
        {...props}
      >
        {children}
      </code>
    );
  },
};

export function MarkdownMessage({
  content,
  isStreaming = false,
  className,
}: MarkdownMessageProps) {
  return (
    <div className={cn("min-w-0 break-words", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={markdownComponents}
      >
        {content}
      </ReactMarkdown>
      {isStreaming && (
        <span
          aria-hidden="true"
          className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse rounded-[2px] bg-[#b88d3e] align-baseline"
        />
      )}
    </div>
  );
}

export default MarkdownMessage;
