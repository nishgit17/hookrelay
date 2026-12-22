import { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  RotateCcw,
  X,
  XCircle,
} from "lucide-react";
import { api, ApiClientError } from "../lib/api";
import type { DeliveryAttempt, EventDetail } from "../types/controlPlane";
import { StatusBadge } from "./StatusBadge";

interface EventInspectorDrawerProps {
  eventId: string | null;
  onClose: () => void;
  onReplayed: () => void;
}

type InspectorTab = "payload" | "headers" | "raw";

export function EventInspectorDrawer({
  eventId,
  onClose,
  onReplayed,
}: EventInspectorDrawerProps) {
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [attempts, setAttempts] = useState<DeliveryAttempt[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<InspectorTab>("payload");
  const [replaying, setReplaying] = useState(false);
  const [replayMessage, setReplayMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!eventId) return;

    const controller = new AbortController();
    setIsLoading(true);
    setError(null);
    setReplayMessage(null);
    setActiveTab("payload");

    Promise.all([
      api.get<{ event: EventDetail }>(`/api/v1/events/${eventId}`, {
        signal: controller.signal,
      }),
      api.get<{ attempts: DeliveryAttempt[] }>(
        `/api/v1/events/${eventId}/attempts`,
        { signal: controller.signal }
      ),
    ])
      .then(([eventRes, attemptsRes]) => {
        setEvent(eventRes.data.event);
        setAttempts(attemptsRes.data.attempts);
      })
      .catch((err) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Failed to load event details."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [eventId]);

  if (!eventId) return null;

  const handleReplay = async () => {
    if (!event) return;
    setReplaying(true);
    setError(null);
    setReplayMessage(null);

    try {
      const res = await api.post<{ event: EventDetail }>(
        `/api/v1/events/${event.id}/replay`
      );
      setEvent((prev) => (prev ? { ...prev, ...res.data.event } : prev));
      setReplayMessage("Event queued for immediate worker redelivery.");
      onReplayed();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Failed to replay event."
      );
    } finally {
      setReplaying(false);
    }
  };

  const getActiveTabText = (): string => {
    if (!event) return "";
    if (activeTab === "payload") return JSON.stringify(event.payload, null, 2);
    if (activeTab === "headers") return JSON.stringify(event.headers, null, 2);
    return event.rawBody;
  };

  const handleCopyContent = async () => {
    try {
      await navigator.clipboard.writeText(getActiveTabText());
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard permission failure
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70">
      <div className="w-full max-w-2xl bg-[#111113] border-l border-zinc-800 h-full flex flex-col shadow-2xl">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-zinc-100 truncate">
              {event ? event.eventType : "Inspect Event"}
            </h2>
            <p className="text-xs font-mono text-zinc-500 mt-0.5 truncate">
              {eventId}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {event && (
              <button
                type="button"
                disabled={replaying || event.status === "PROCESSING"}
                onClick={() => void handleReplay()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-zinc-950 text-xs font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw
                  className={`h-3.5 w-3.5 ${replaying ? "animate-spin" : ""}`}
                />
                <span>{replaying ? "Queuing..." : "Replay"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="p-3 rounded-md bg-[#141416] border border-red-900/70 text-xs text-red-400">
              {error}
            </div>
          )}

          {replayMessage && (
            <div className="p-3 rounded-md bg-[#141416] border border-emerald-900/70 text-xs text-emerald-400">
              {replayMessage}
            </div>
          )}

          {isLoading ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-24 bg-[#141416] rounded-lg border border-zinc-800" />
              <div className="h-48 bg-[#141416] rounded-lg border border-zinc-800" />
              <div className="h-40 bg-[#141416] rounded-lg border border-zinc-800" />
            </div>
          ) : event ? (
            <>
              {/* Metadata Grid */}
              <div className="bg-[#141416] border border-zinc-800/90 rounded-lg p-4 grid grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="text-zinc-500">Status</p>
                  <div className="mt-1">
                    <StatusBadge status={event.status} />
                  </div>
                </div>
                <div>
                  <p className="text-zinc-500">Attempts</p>
                  <p className="text-zinc-100 font-medium mt-1 tabular-nums">
                    {event.attemptCount} used (budget: {event.maxRetries + 1})
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500">Endpoint</p>
                  <p className="text-zinc-200 font-medium mt-1 truncate">
                    {event.endpoint ? event.endpoint.name : "Deleted endpoint"}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500">Ingested At</p>
                  <p className="text-zinc-200 mt-1 tabular-nums">
                    {new Date(event.createdAt).toLocaleString()}
                  </p>
                </div>
                {event.lastError && (
                  <div className="col-span-2 pt-2 border-t border-zinc-800/80">
                    <p className="text-zinc-500">Last Error</p>
                    <p className="text-red-400 mt-1 font-mono break-words">
                      {event.lastError}
                    </p>
                  </div>
                )}
              </div>

              {/* Payload / Headers / Raw Body Viewer */}
              <div className="bg-[#141416] border border-zinc-800/90 rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 border-b border-zinc-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: "payload", label: "Payload" },
                        { id: "headers", label: "Headers" },
                        { id: "raw", label: "Raw Body" },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                          activeTab === tab.id
                            ? "bg-zinc-800 text-zinc-100"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCopyContent()}
                    className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100 cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-emerald-400">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                <pre className="p-4 text-xs font-mono text-zinc-300 bg-[#0d0d0f] overflow-x-auto max-h-64 whitespace-pre-wrap break-all">
                  {getActiveTabText()}
                </pre>
              </div>

              {/* Chronological Delivery Attempt Timeline */}
              <div>
                <h3 className="text-sm font-semibold text-zinc-100 mb-3">
                  Delivery Attempts ({attempts.length})
                </h3>

                {attempts.length === 0 ? (
                  <div className="bg-[#141416] border border-zinc-800/90 rounded-lg p-5 text-xs text-zinc-500 text-center">
                    No outbound attempts recorded yet. Waiting for worker pickup.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {attempts.map((attempt) => (
                      <div
                        key={attempt.id}
                        className="bg-[#141416] border border-zinc-800/90 rounded-lg p-4 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            {attempt.success ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                            ) : (
                              <XCircle className="h-4 w-4 text-red-400 shrink-0" />
                            )}
                            <span className="text-xs font-semibold text-zinc-100">
                              Attempt #{attempt.attemptNumber}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[11px] font-mono border ${
                                attempt.success
                                  ? "bg-zinc-900 text-emerald-400 border-emerald-900/70"
                                  : "bg-red-950/50 text-red-400 border-red-900/70"
                              }`}
                            >
                              {attempt.responseStatusCode !== null
                                ? `HTTP ${attempt.responseStatusCode}`
                                : "NETWORK / TIMEOUT"}
                            </span>
                          </div>

                          <div className="flex items-center gap-3 text-[11px] text-zinc-400 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3 text-zinc-500" />
                              {attempt.durationMs}ms
                            </span>
                            <span className="text-zinc-500">
                              {new Date(attempt.createdAt).toLocaleTimeString()}
                            </span>
                          </div>
                        </div>

                        <p className="text-[11px] font-mono text-zinc-500 break-all">
                          POST {attempt.requestUrl}
                        </p>

                        {attempt.errorMessage && (
                          <p className="text-xs text-red-400">
                            {attempt.errorMessage}
                          </p>
                        )}

                        {attempt.responseBody && (
                          <pre className="p-2.5 rounded bg-[#0d0d0f] border border-zinc-800/80 text-[11px] font-mono text-zinc-400 overflow-x-auto max-h-28 whitespace-pre-wrap break-all">
                            {attempt.responseBody}
                          </pre>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}