import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { api, ApiClientError } from "../lib/api";
import type {
  BulkReplayResult,
  Endpoint,
  EventSummary,
  PaginatedEvents,
} from "../types/controlPlane";
import { StatusBadge } from "../components/StatusBadge";
import { EventInspectorDrawer } from "../components/EventInspectorDrawer";

export function DlqPage() {
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [endpointId, setEndpointId] = useState("");
  const [page, setPage] = useState(1);

  const [events, setEvents] = useState<EventSummary[]>([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [bulkReplaying, setBulkReplaying] = useState(false);
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [replayingId, setReplayingId] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  useEffect(() => {
    api
      .get<{ endpoints: Endpoint[] }>("/api/v1/endpoints")
      .then((res) => setEndpoints(res.data.endpoints))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);

    const params = new URLSearchParams();
    params.set("status", "DLQ");
    params.set("page", String(page));
    params.set("limit", "20");
    if (endpointId) params.set("endpointId", endpointId);

    api
      .get<PaginatedEvents>(`/api/v1/events?${params.toString()}`, {
        signal: controller.signal,
      })
      .then((res) => {
        setEvents(res.data.events);
        setPagination(res.data.pagination);
      })
      .catch((err) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Failed to load Dead Letter Queue."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [endpointId, page, refreshNonce]);

  const handleBulkReplay = async () => {
    setBulkReplaying(true);
    setError(null);
    setNotice(null);

    try {
      const res = await api.post<BulkReplayResult>(
        "/api/v1/events/dlq/replay",
        endpointId ? { endpointId } : {}
      );
      const { replayedCount, skippedCount } = res.data;
      const skippedText =
        skippedCount > 0
          ? ` (${skippedCount} skipped because their endpoint is paused or deleted)`
          : "";
      setNotice(
        replayedCount > 0
          ? `Queued ${replayedCount} DLQ event(s) for redelivery${skippedText}.`
          : `No eligible DLQ events were replayed${skippedText}.`
      );
      setConfirmBulk(false);
      setPage(1);
      setRefreshNonce((n) => n + 1);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Bulk DLQ replay failed."
      );
    } finally {
      setBulkReplaying(false);
    }
  };

  const handleSingleReplay = async (eventId: string) => {
    setReplayingId(eventId);
    setError(null);
    setNotice(null);
    try {
      await api.post(`/api/v1/events/${eventId}/replay`);
      setNotice("Event moved out of DLQ and queued for replay.");
      setRefreshNonce((n) => n + 1);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Failed to replay event."
      );
    } finally {
      setReplayingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-zinc-100 tracking-tight">
            Dead Letter Queue
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Events that exhausted retries or hit permanent 4xx errors. Fix the
            target on{" "}
            <Link
              to="/endpoints"
              className="text-zinc-200 underline underline-offset-4 hover:text-white"
            >
              Endpoints
            </Link>{" "}
            before replaying.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setRefreshNonce((n) => n + 1)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#141416] hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-300 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          {confirmBulk ? (
            <div className="inline-flex items-center gap-2">
              <button
                type="button"
                disabled={bulkReplaying}
                onClick={() => void handleBulkReplay()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-zinc-950 text-xs font-semibold cursor-pointer"
              >
                <RotateCcw
                  className={`h-3.5 w-3.5 ${bulkReplaying ? "animate-spin" : ""}`}
                />
                <span>
                  {bulkReplaying
                    ? "Replaying..."
                    : `Confirm replay (${pagination.total})`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmBulk(false)}
                className="px-3 py-2 rounded-md bg-zinc-900 border border-zinc-800 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={pagination.total === 0 || isLoading}
              onClick={() => setConfirmBulk(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-orange-500 hover:bg-orange-600 disabled:opacity-40 disabled:cursor-not-allowed text-zinc-950 text-xs font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>
                {endpointId ? "Replay Endpoint DLQ" : "Replay All DLQ"}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Endpoint Filter */}
      <div className="bg-[#141416] border border-zinc-800/90 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <label htmlFor="dlq-ep-filter" className="text-xs text-zinc-400">
            Filter by endpoint:
          </label>
          <select
            id="dlq-ep-filter"
            value={endpointId}
            onChange={(e) => {
              setEndpointId(e.target.value);
              setPage(1);
              setConfirmBulk(false);
            }}
            className="px-3 py-1.5 rounded-md bg-[#0d0d0f] border border-zinc-800 text-xs text-zinc-200 focus:outline-none focus:border-zinc-500"
          >
            <option value="">All endpoints</option>
            {endpoints.map((ep) => (
              <option key={ep.id} value={ep.id}>
                {ep.name} {!ep.isActive ? "(Paused)" : ""}
              </option>
            ))}
          </select>
        </div>
        <span className="text-xs text-zinc-400 tabular-nums">
          <strong className="text-zinc-100">{pagination.total}</strong> event(s)
          in DLQ
        </span>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-[#141416] border border-red-900/70 text-xs text-red-400">
          {error}
        </div>
      )}

      {notice && (
        <div className="p-3.5 rounded-lg bg-[#141416] border border-emerald-900/70 text-xs text-emerald-400 flex items-center justify-between gap-4">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-zinc-400 hover:text-zinc-200 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* DLQ Table */}
      <div className="bg-[#141416] border border-zinc-800/90 rounded-lg overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-10 bg-zinc-900/80 rounded" />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="p-12 text-center">
            <CheckCircle2 className="h-8 w-8 mx-auto text-emerald-500/80 mb-3" />
            <p className="text-sm font-medium text-zinc-200">
              Dead Letter Queue is clear
            </p>
            <p className="text-xs text-zinc-500 mt-1">
              No permanently failed events are waiting for intervention.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800/80 bg-[#111113] text-[11px] uppercase tracking-wider text-zinc-500">
                    <th className="py-3 px-5 font-medium">Event</th>
                    <th className="py-3 px-4 font-medium">Endpoint</th>
                    <th className="py-3 px-4 font-medium">Failure Reason</th>
                    <th className="py-3 px-4 font-medium text-right">
                      Attempts
                    </th>
                    <th className="py-3 px-5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70 text-xs">
                  {events.map((ev) => (
                    <tr
                      key={ev.id}
                      onClick={() => setSelectedEventId(ev.id)}
                      className="hover:bg-zinc-900/50 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-zinc-100">
                            {ev.eventType}
                          </span>
                          <StatusBadge status={ev.status} />
                        </div>
                        <p className="text-[11px] font-mono text-zinc-500 mt-1">
                          {ev.id}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-zinc-300">
                        {ev.endpoint ? (
                          <div>
                            <p className="font-medium">{ev.endpoint.name}</p>
                            <p className="text-[11px] font-mono text-zinc-500 truncate max-w-[200px]">
                              {ev.endpoint.targetUrl}
                            </p>
                          </div>
                        ) : (
                          <span className="text-zinc-500 italic">Deleted</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-red-400/90 max-w-xs truncate">
                        {ev.lastError ?? "Exhausted retry budget"}
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-nums text-zinc-300">
                        {ev.attemptCount}
                      </td>
                      <td
                        className="py-3.5 px-5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={replayingId === ev.id}
                          onClick={() => void handleSingleReplay(ev.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 disabled:opacity-40 cursor-pointer"
                        >
                          <RotateCcw
                            className={`h-3 w-3 ${
                              replayingId === ev.id ? "animate-spin" : ""
                            }`}
                          />
                          <span>Replay</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-3 border-t border-zinc-800/80 bg-[#111113] flex items-center justify-between text-xs text-zinc-400">
              <span className="tabular-nums">
                Page <strong className="text-zinc-200">{pagination.page}</strong>{" "}
                of{" "}
                <strong className="text-zinc-200">{pagination.totalPages}</strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  disabled={page >= pagination.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(pagination.totalPages, p + 1))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 disabled:opacity-40 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <EventInspectorDrawer
        eventId={selectedEventId}
        onClose={() => setSelectedEventId(null)}
        onReplayed={() => setRefreshNonce((n) => n + 1)}
      />
    </div>
  );
}