import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  ListTree,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { api, ApiClientError } from "../lib/api";
import type { WebhookEventStatus } from "../types/analytics";
import type {
  Endpoint,
  EventSummary,
  PaginatedEvents,
} from "../types/controlPlane";
import { StatusBadge } from "../components/StatusBadge";
import { EventInspectorDrawer } from "../components/EventInspectorDrawer";

const STATUS_OPTIONS: Array<{ value: "" | WebhookEventStatus; label: string }> =
  [
    { value: "", label: "All statuses" },
    { value: "DELIVERED", label: "Delivered" },
    { value: "PENDING", label: "Pending" },
    { value: "PROCESSING", label: "Processing" },
    { value: "RETRYING", label: "Retrying" },
    { value: "DLQ", label: "DLQ" },
  ];

export function EventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [endpointId, setEndpointId] = useState(
    () => searchParams.get("endpointId") ?? ""
  );
  const [status, setStatus] = useState<"" | WebhookEventStatus>("");
  const [eventTypeInput, setEventTypeInput] = useState("");
  const [appliedEventType, setAppliedEventType] = useState("");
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
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [replayingId, setReplayingId] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  // Load endpoints once for the filter dropdown
  useEffect(() => {
    api
      .get<{ endpoints: Endpoint[] }>("/api/v1/endpoints")
      .then((res) => setEndpoints(res.data.endpoints))
      .catch(() => {});
  }, []);

  // Load paginated events whenever filters, page, or refreshNonce change
  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);

    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", "20");
    if (endpointId) params.set("endpointId", endpointId);
    if (status) params.set("status", status);
    if (appliedEventType) params.set("eventType", appliedEventType);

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
            : "Failed to load webhook events."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [endpointId, status, appliedEventType, page, refreshNonce]);

  const handleEndpointChange = (value: string) => {
    setEndpointId(value);
    setPage(1);
    if (value) {
      setSearchParams({ endpointId: value });
    } else {
      setSearchParams({});
    }
  };

  const handleQuickReplay = async (eventId: string) => {
    setReplayingId(eventId);
    setError(null);
    setNotice(null);
    try {
      await api.post(`/api/v1/events/${eventId}/replay`);
      setNotice("Event queued for immediate replay.");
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
            Events
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Filter webhook traffic, inspect payloads, and trace every delivery
            attempt.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setRefreshNonce((n) => n + 1)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-orange-500 hover:bg-orange-600 text-zinc-950 text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-[#141416] border border-zinc-800/90 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <select
          value={endpointId}
          onChange={(e) => handleEndpointChange(e.target.value)}
          className="px-3 py-2 rounded-md bg-[#0d0d0f] border border-zinc-800 text-xs text-zinc-200 focus:outline-none focus:border-zinc-500"
        >
          <option value="">All endpoints</option>
          {endpoints.map((ep) => (
            <option key={ep.id} value={ep.id}>
              {ep.name}
            </option>
          ))}
        </select>

        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as "" | WebhookEventStatus);
            setPage(1);
          }}
          className="px-3 py-2 rounded-md bg-[#0d0d0f] border border-zinc-800 text-xs text-zinc-200 focus:outline-none focus:border-zinc-500"
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.label} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <div className="sm:col-span-2 flex gap-2">
          <input
            type="text"
            value={eventTypeInput}
            onChange={(e) => setEventTypeInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                setAppliedEventType(eventTypeInput.trim());
                setPage(1);
              }
            }}
            placeholder="Filter by exact event type (e.g. order.paid)"
            className="flex-1 px-3 py-2 rounded-md bg-[#0d0d0f] border border-zinc-800 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
          />
          <button
            type="button"
            onClick={() => {
              setAppliedEventType(eventTypeInput.trim());
              setPage(1);
            }}
            className="px-3 py-2 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-200 cursor-pointer"
          >
            Apply
          </button>
          {(endpointId || status || appliedEventType) && (
            <button
              type="button"
              onClick={() => {
                setEndpointId("");
                setStatus("");
                setEventTypeInput("");
                setAppliedEventType("");
                setPage(1);
                setSearchParams({});
              }}
              className="px-2.5 py-2 rounded-md text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-[#141416] border border-red-900/70 text-xs text-red-400">
          {error}
        </div>
      )}

      {notice && (
        <div className="p-3.5 rounded-lg bg-[#141416] border border-emerald-900/70 text-xs text-emerald-400 flex items-center justify-between">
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

      {/* Events Table */}
      <div className="bg-[#141416] border border-zinc-800/90 rounded-lg overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="h-10 bg-zinc-900/80 rounded" />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="p-12 text-center">
            <ListTree className="h-8 w-8 mx-auto text-zinc-600 mb-3" />
            <p className="text-sm font-medium text-zinc-300">
              No matching events found
            </p>
            <p className="text-xs text-zinc-500 mt-1">
              Try adjusting your filters or ingest a signed webhook to see live
              events here.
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
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">
                      Attempts
                    </th>
                    <th className="py-3 px-4 font-medium">Ingested</th>
                    <th className="py-3 px-5 font-medium text-right">
                      Actions
                    </th>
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
                        <p className="font-medium text-zinc-100">
                          {ev.eventType}
                        </p>
                        <p className="text-[11px] font-mono text-zinc-500 mt-0.5">
                          {ev.id}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-zinc-300">
                        {ev.endpoint ? (
                          <div>
                            <p className="font-medium">{ev.endpoint.name}</p>
                            <p className="text-[11px] font-mono text-zinc-500">
                              {ev.endpoint.ingestSlug}
                            </p>
                          </div>
                        ) : (
                          <span className="text-zinc-500 italic">Deleted</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={ev.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-nums text-zinc-300">
                        {ev.attemptCount}
                      </td>
                      <td className="py-3.5 px-4 text-zinc-400 tabular-nums whitespace-nowrap">
                        {new Date(ev.createdAt).toLocaleString()}
                      </td>
                      <td
                        className="py-3.5 px-5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={
                            replayingId === ev.id || ev.status === "PROCESSING"
                          }
                          onClick={() => void handleQuickReplay(ev.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 disabled:opacity-40 cursor-pointer"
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

            {/* Pagination Footer */}
            <div className="px-5 py-3 border-t border-zinc-800/80 bg-[#111113] flex items-center justify-between text-xs text-zinc-400">
              <span className="tabular-nums">
                Showing page <strong className="text-zinc-200">{pagination.page}</strong> of{" "}
                <strong className="text-zinc-200">{pagination.totalPages}</strong>{" "}
                ({pagination.total} events)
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