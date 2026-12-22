import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AnalyticsRange, TimelineBucket } from "../types/analytics";

interface DeliveryTimelineChartProps {
  data: TimelineBucket[];
  range: AnalyticsRange;
}

interface ChartPoint {
  label: string;
  fullLabel: string;
  succeeded: number;
  failed: number;
  avgLatencyMs: number;
}

interface CustomTooltipPayloadItem {
  payload: ChartPoint;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
}

const formatBucketLabel = (iso: string, range: AnalyticsRange): string => {
  const date = new Date(iso);
  if (range === "24h") {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
};

const formatFullBucketLabel = (iso: string, range: AnalyticsRange): string => {
  const date = new Date(iso);
  if (range === "24h") {
    return date.toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  return date.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
};

function CustomTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  const total = point.succeeded + point.failed;

  return (
    <div className="bg-[#18181b] border border-zinc-700/90 rounded-md px-3.5 py-2.5 text-xs shadow-xl">
      <p className="font-medium text-zinc-200 mb-2">{point.fullLabel}</p>
      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-6">
          <span className="flex items-center gap-1.5 text-zinc-400">
            <span className="h-2 w-2 rounded-xs bg-emerald-500" />
            Succeeded
          </span>
          <span className="font-medium text-zinc-100">{point.succeeded}</span>
        </div>
        <div className="flex items-center justify-between gap-6">
          <span className="flex items-center gap-1.5 text-zinc-400">
            <span className="h-2 w-2 rounded-xs bg-red-500" />
            Failed
          </span>
          <span className="font-medium text-zinc-100">{point.failed}</span>
        </div>
        <div className="pt-1.5 mt-1.5 border-t border-zinc-800 flex items-center justify-between gap-6">
          <span className="text-zinc-500">Total / Avg Latency</span>
          <span className="text-zinc-300">
            {total} &middot; {point.avgLatencyMs}ms
          </span>
        </div>
      </div>
    </div>
  );
}

export function DeliveryTimelineChart({
  data,
  range,
}: DeliveryTimelineChartProps) {
  const chartData: ChartPoint[] = data.map((row) => ({
    label: formatBucketLabel(row.bucket, range),
    fullLabel: formatFullBucketLabel(row.bucket, range),
    succeeded: row.succeeded,
    failed: row.failed,
    avgLatencyMs: row.avgLatencyMs,
  }));

  return (
    <div className="bg-[#141416] border border-zinc-800/90 rounded-lg p-5 flex flex-col">
      <div className="flex items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Delivery Volume
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            {range === "24h"
              ? "Hourly delivery attempts over the last 24 hours"
              : `Daily delivery attempts over the last ${range}`}
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs text-zinc-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-emerald-500" />
            Succeeded
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-red-500" />
            Failed
          </span>
        </div>
      </div>

      {chartData.length === 0 ? (
        <div className="h-64 flex flex-col items-center justify-center border border-dashed border-zinc-800 rounded-md text-center px-4">
          <p className="text-sm text-zinc-300 font-medium">
            No delivery attempts in this window
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Send a signed webhook to any endpoint to populate live delivery
            metrics.
          </p>
        </div>
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 4, right: 4, left: -20, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#27272a"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fill: "#71717a", fontSize: 11 }}
                axisLine={{ stroke: "#27272a" }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: "#71717a", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                content={<CustomTooltip />}
                cursor={{ fill: "rgba(39, 39, 42, 0.45)" }}
              />
              <Bar
                dataKey="succeeded"
                stackId="attempts"
                fill="#10b981"
                radius={[0, 0, 0, 0]}
                maxBarSize={36}
              />
              <Bar
                dataKey="failed"
                stackId="attempts"
                fill="#ef4444"
                radius={[3, 3, 0, 0]}
                maxBarSize={36}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}