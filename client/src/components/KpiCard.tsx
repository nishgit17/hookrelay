import type { ReactNode } from "react";

interface KpiCardProps {
  label: string;
  value: string;
  subtext: string;
  icon: ReactNode;
  highlightTone?: "neutral" | "positive" | "danger";
  action?: ReactNode;
}

const VALUE_TONE_CLASSES: Record<
  NonNullable<KpiCardProps["highlightTone"]>,
  string
> = {
  neutral: "text-zinc-100",
  positive: "text-emerald-400",
  danger: "text-red-400",
};

export function KpiCard({
  label,
  value,
  subtext,
  icon,
  highlightTone = "neutral",
  action,
}: KpiCardProps) {
  return (
    <div className="bg-[#141416] border border-zinc-800/90 rounded-lg p-5 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-zinc-400">{label}</span>
        <div className="h-7 w-7 rounded-md bg-[#1a1a1d] border border-zinc-800 flex items-center justify-center text-zinc-400">
          {icon}
        </div>
      </div>

      <div className="mt-3">
        <p
          className={`text-2xl font-semibold tracking-tight tabular-nums ${VALUE_TONE_CLASSES[highlightTone]}`}
        >
          {value}
        </p>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <p className="text-xs text-zinc-500 truncate">{subtext}</p>
          {action}
        </div>
      </div>
    </div>
  );
}