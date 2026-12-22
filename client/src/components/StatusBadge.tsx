import type { WebhookEventStatus } from "../types/analytics";

const STATUS_STYLES: Record<
  WebhookEventStatus,
  { label: string; badge: string; dot: string }
> = {
  DELIVERED: {
    label: "Delivered",
    badge: "bg-zinc-900 text-emerald-400 border-emerald-900/70",
    dot: "bg-emerald-400",
  },
  RETRYING: {
    label: "Retrying",
    badge: "bg-zinc-900 text-amber-400 border-amber-900/70",
    dot: "bg-amber-400",
  },
  PENDING: {
    label: "Pending",
    badge: "bg-zinc-900 text-zinc-300 border-zinc-700/80",
    dot: "bg-zinc-400",
  },
  PROCESSING: {
    label: "Processing",
    badge: "bg-zinc-900 text-zinc-100 border-zinc-600/80",
    dot: "bg-zinc-200 animate-pulse",
  },
  DLQ: {
    label: "DLQ",
    badge: "bg-red-950/50 text-red-400 border-red-900/70",
    dot: "bg-red-400",
  },
};

export function StatusBadge({ status }: { status: WebhookEventStatus }) {
  const style = STATUS_STYLES[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium border ${style.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
}