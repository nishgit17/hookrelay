import type { WebhookEventStatus } from "../types/analytics";

interface StatusBreakdownCardProps {
  totalInRange: number;
  byStatus: Record<WebhookEventStatus, number>;
}

const STATUS_META: Array<{
  key: WebhookEventStatus;
  label: string;
  barClass: string;
  dotClass: string;
}> = [
  {
    key: "DELIVERED",
    label: "Delivered",
    barClass: "bg-emerald-500",
    dotClass: "bg-emerald-500",
  },
  {
    key: "RETRYING",
    label: "Retrying",
    barClass: "bg-amber-400",
    dotClass: "bg-amber-400",
  },
  {
    key: "PENDING",
    label: "Pending",
    barClass: "bg-zinc-400",
    dotClass: "bg-zinc-400",
  },
  {
    key: "PROCESSING",
    label: "Processing",
    barClass: "bg-zinc-200",
    dotClass: "bg-zinc-200",
  },
  {
    key: "DLQ",
    label: "Dead Letter (DLQ)",
    barClass: "bg-red-500",
    dotClass: "bg-red-500",
  },
];

export function StatusBreakdownCard({
  totalInRange,
  byStatus,
}: StatusBreakdownCardProps) {
  return (
    <div className="bg-[#141416] border border-zinc-800/90 rounded-lg p-5 flex flex-col justify-between">
      <div>
        <div className="flex items-baseline justify-between mb-5">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Event Status
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Distribution inside selected range
            </p>
          </div>
          <span className="text-xs text-zinc-400 tabular-nums">
            {totalInRange} total
          </span>
        </div>

        <div className="space-y-4">
          {STATUS_META.map(({ key, label, barClass, dotClass }) => {
            const count = byStatus[key] ?? 0;
            const pct =
              totalInRange > 0 ? Math.round((count / totalInRange) * 100) : 0;

            return (
              <div key={key}>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="flex items-center gap-2 text-zinc-300">
                    <span className={`h-2 w-2 rounded-full ${dotClass}`} />
                    {label}
                  </span>
                  <span className="tabular-nums text-zinc-400">
                    <strong className="font-medium text-zinc-100">
                      {count}
                    </strong>{" "}
                    <span className="text-zinc-500">({pct}%)</span>
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-zinc-900 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <p className="text-[11px] text-zinc-500 mt-5 pt-3 border-t border-zinc-800/80">
        Counts reflect events ingested during the active time window.
      </p>
    </div>
  );
}