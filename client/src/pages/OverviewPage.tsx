import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  Clock,
  RefreshCw,
  Webhook,
} from "lucide-react";
import { api, ApiClientError } from "../lib/api";
import type { AnalyticsOverview, AnalyticsRange } from "../types/analytics";
import { KpiCard } from "../components/KpiCard";
import { DeliveryTimelineChart } from "../components/DeliveryTimelineChart";
import { StatusBreakdownCard } from "../components/StatusBreakdownCard";
import { EndpointHealthTable } from "../components/EndpointHealthTable";

const RANGES: Array<{ value: AnalyticsRange; label: string }> = [
  { value: "24h", label: "24h" },
  { value: "7d", label: "7d" },
  { value: "30d", label: "30d" },
];

function OverviewSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-28 bg-[#141416] border border-zinc-800/80 rounded-lg"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 h-80 bg-[#141416] border border-zinc-800/80 rounded-lg" />
        <div className="h-80 bg-[#141416] border border-zinc-800/80 rounded-lg" />
      </div>
      <div className="h-56 bg-[#141416] border border-zinc-800/80 rounded-lg" />
    </div>
  );
}

export function OverviewPage() {
  const [range, setRange] = useState<AnalyticsRange>("24h");
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const triggerRefresh = useCallback(() => {
    setRefreshNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const isInitialLoad = data === null;

    if (isInitialLoad) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }
    setError(null);

    api
      .get<AnalyticsOverview>(`/api/v1/analytics/overview?range=${range}`, {
        signal: controller.signal,
      })
      .then((res) => {
        setData(res.data);
      })
      .catch((err) => {
        if (err instanceof Error && err.name === "AbortError") return;
        if (err instanceof ApiClientError) {
          setError(err.message);
        } else {
          setError("Failed to load analytics overview.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, refreshNonce]);

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-zinc-100 tracking-tight">
            Overview
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Real-time delivery health, latency, and queue telemetry.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Range Selector */}
          <div className="inline-flex items-center p-1 rounded-md bg-[#141416] border border-zinc-800">
            {RANGES.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRange(opt.value)}
                className={`px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                  range === opt.value
                    ? "bg-zinc-800 text-zinc-100"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={triggerRefresh}
            disabled={isRefreshing || isLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-orange-500 hover:bg-orange-600 active:bg-orange-700 disabled:opacity-50 text-zinc-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="p-4 rounded-lg bg-[#141416] border border-red-900/70 flex items-center justify-between gap-4">
          <p className="text-sm text-red-400">{error}</p>
          <button
            type="button"
            onClick={triggerRefresh}
            className="px-3 py-1.5 rounded-md bg-orange-500 hover:bg-orange-600 text-zinc-950 text-xs font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Initial Loading Skeleton */}
      {isLoading && !data ? (
        <OverviewSkeleton />
      ) : data ? (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              label="Delivery Success Rate"
              value={
                data.deliveries.totalAttempts > 0
                  ? `${data.deliveries.successRate}%`
                  : "—"
              }
              subtext={`${data.deliveries.successfulAttempts} of ${data.deliveries.totalAttempts} attempts (${range})`}
              icon={<Activity className="h-4 w-4" />}
              highlightTone={
                data.deliveries.totalAttempts === 0
                  ? "neutral"
                  : data.deliveries.successRate >= 90
                    ? "positive"
                    : "danger"
              }
            />

            <KpiCard
              label="Avg Delivery Latency"
              value={
                data.deliveries.totalAttempts > 0
                  ? `${data.deliveries.avgLatencyMs}ms`
                  : "—"
              }
              subtext={
                data.deliveries.totalAttempts > 0
                  ? `Peak latency: ${data.deliveries.maxLatencyMs}ms`
                  : "No attempts recorded"
              }
              icon={<Clock className="h-4 w-4" />}
            />

            <KpiCard
              label="Active Endpoints"
              value={`${data.endpoints.active} / ${data.endpoints.total}`}
              subtext={
                data.endpoints.paused > 0
                  ? `${data.endpoints.paused} paused`
                  : "All endpoints active"
              }
              icon={<Webhook className="h-4 w-4" />}
            />

            <KpiCard
              label="Dead Letter Queue"
              value={String(data.events.dlqTotal)}
              subtext="All-time failed events awaiting replay"
              icon={<AlertTriangle className="h-4 w-4" />}
              highlightTone={data.events.dlqTotal > 0 ? "danger" : "neutral"}
              action={
                data.events.dlqTotal > 0 ? (
                  <Link
                    to="/dlq"
                    className="text-xs font-medium text-zinc-300 hover:text-zinc-100 underline underline-offset-4 shrink-0"
                  >
                    Inspect
                  </Link>
                ) : null
              }
            />
          </div>

          {/* Chart + Status Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <DeliveryTimelineChart data={data.timeline} range={data.range} />
            </div>
            <StatusBreakdownCard
              totalInRange={data.events.totalInRange}
              byStatus={data.events.byStatus}
            />
          </div>

          {/* Per-Endpoint Health Table */}
          <EndpointHealthTable items={data.endpointHealth} />
        </>
      ) : null}
    </div>
  );
}