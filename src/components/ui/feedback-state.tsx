import type { ReactNode } from "react";

type FeedbackKind = "loading" | "error" | "empty";

export function FeedbackState({
  kind,
  title,
  description,
  action,
  compact = false,
}: {
  kind: FeedbackKind;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  const tone = {
    loading: "border-[#e8e1d8] bg-[#f6f3ee] text-[#75695d]",
    error: "border-[#a33a32]/20 bg-[#a33a32]/5 text-[#a33a32]",
    empty: "border-[#e8e1d8] bg-white text-[#75695d]",
  }[kind];

  return (
    <section
      role={kind === "error" ? "alert" : kind === "loading" ? "status" : undefined}
      aria-live={kind === "error" ? "assertive" : "polite"}
      className={`flex flex-col items-center justify-center rounded-xl border text-center ${tone} ${compact ? "gap-2 px-5 py-8" : "gap-3 px-6 py-12"}`}
    >
      {kind === "loading" ? (
        <span
          aria-hidden="true"
          className="size-7 animate-spin rounded-full border-[3px] border-[#b6a38f]/30 border-t-[#75695d]"
        />
      ) : kind === "error" ? (
        <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-full bg-[#a33a32]/10 text-lg font-bold">
          !
        </span>
      ) : (
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-9" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z" strokeLinejoin="round" />
          <path d="M4.5 7.8 12 12l7.5-4.2M12 12v8.5" strokeLinejoin="round" />
        </svg>
      )}
      <div className="space-y-1">
        <h2 className="text-sm font-semibold text-[#292724]">{title}</h2>
        {description ? <p className="max-w-xl text-xs leading-6 text-[#75695d]">{description}</p> : null}
      </div>
      {action ? <div className="pt-1">{action}</div> : null}
    </section>
  );
}
