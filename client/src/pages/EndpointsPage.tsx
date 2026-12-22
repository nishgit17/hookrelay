import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Webhook,
} from "lucide-react";
import { api, ApiClientError } from "../lib/api";
import type { Endpoint } from "../types/controlPlane";
import { EndpointFormModal } from "../components/EndpointFormModal";

export function EndpointsPage() {
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEndpoint, setEditingEndpoint] = useState<Endpoint | null>(null);

  // Per-endpoint interactive state
  const [revealedSecrets, setRevealedSecrets] = useState<
    Record<string, string>
  >({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRotateId, setConfirmRotateId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadEndpoints = useCallback(async () => {
    setError(null);
    try {
      const res = await api.get<{ endpoints: Endpoint[] }>("/api/v1/endpoints");
      setEndpoints(res.data.endpoints);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to load endpoints."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEndpoints();
  }, [loadEndpoints]);

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      setError("Clipboard access was denied by the browser.");
    }
  };

  const handleRevealSecret = async (endpointId: string) => {
    if (revealedSecrets[endpointId]) {
      setRevealedSecrets((prev) => {
        const next = { ...prev };
        delete next[endpointId];
        return next;
      });
      return;
    }

    setBusyId(endpointId);
    setError(null);
    try {
      const res = await api.get<{ endpoint: Endpoint }>(
        `/api/v1/endpoints/${endpointId}`
      );
      setRevealedSecrets((prev) => ({
        ...prev,
        [endpointId]: res.data.endpoint.signingSecret,
      }));
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to fetch signing secret."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRotateSecret = async (endpointId: string) => {
    setBusyId(endpointId);
    setError(null);
    setNotice(null);
    try {
      const res = await api.post<{ endpoint: Endpoint }>(
        `/api/v1/endpoints/${endpointId}/rotate-secret`
      );
      const updated = res.data.endpoint;
      setEndpoints((prev) =>
        prev.map((ep) => (ep.id === endpointId ? updated : ep))
      );
      setRevealedSecrets((prev) => ({
        ...prev,
        [endpointId]: updated.signingSecret,
      }));
      setConfirmRotateId(null);
      setNotice(
        `Signing secret rotated for "${updated.name}". Update your sender with the new secret below.`
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to rotate signing secret."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleStatus = async (endpoint: Endpoint) => {
    setBusyId(endpoint.id);
    setError(null);
    setNotice(null);
    try {
      const res = await api.patch<{ endpoint: Endpoint }>(
        `/api/v1/endpoints/${endpoint.id}/toggle`,
        { isActive: !endpoint.isActive }
      );
      const updated = res.data.endpoint;
      setEndpoints((prev) =>
        prev.map((ep) => (ep.id === endpoint.id ? updated : ep))
      );
      setNotice(
        `Endpoint "${updated.name}" is now ${updated.isActive ? "active" : "paused"}.`
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update endpoint status."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (endpoint: Endpoint) => {
    setBusyId(endpoint.id);
    setError(null);
    setNotice(null);
    try {
      await api.delete(`/api/v1/endpoints/${endpoint.id}`);
      setEndpoints((prev) => prev.filter((ep) => ep.id !== endpoint.id));
      setConfirmDeleteId(null);
      setNotice(`Endpoint "${endpoint.name}" deleted.`);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to delete endpoint."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSaved = (saved: Endpoint, isNew: boolean) => {
    if (isNew) {
      setEndpoints((prev) => [saved, ...prev]);
      setRevealedSecrets((prev) => ({
        ...prev,
        [saved.id]: saved.signingSecret,
      }));
      setNotice(
        `Endpoint "${saved.name}" created. Copy your ingest URL and signing secret below.`
      );
    } else {
      setEndpoints((prev) =>
        prev.map((ep) => (ep.id === saved.id ? saved : ep))
      );
      setNotice(`Endpoint "${saved.name}" updated.`);
    }
    setModalOpen(false);
    setEditingEndpoint(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-zinc-100 tracking-tight">
            Endpoints
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Create ingest URLs, manage HMAC secrets, and control delivery
            behavior.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadEndpoints()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#141416] hover:bg-zinc-800/80 border border-zinc-800 text-xs font-medium text-zinc-300 transition-colors cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingEndpoint(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-zinc-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Endpoint</span>
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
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

      {/* List */}
      {isLoading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-44 bg-[#141416] border border-zinc-800/80 rounded-lg"
            />
          ))}
        </div>
      ) : endpoints.length === 0 ? (
        <div className="bg-[#141416] border border-zinc-800/90 rounded-lg p-12 text-center">
          <div className="h-10 w-10 mx-auto rounded-md bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400 mb-3">
            <Webhook className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium text-zinc-200">No endpoints yet</p>
          <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
            Create your first webhook endpoint to get a public ingest URL and
            HMAC-SHA256 signing key.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingEndpoint(null);
              setModalOpen(true);
            }}
            className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-orange-500 hover:bg-orange-600 text-zinc-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Endpoint</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {endpoints.map((ep) => {
            const revealedSecret = revealedSecrets[ep.id];
            const displaySecret = revealedSecret ?? ep.signingSecret;
            const isBusy = busyId === ep.id;

            return (
              <div
                key={ep.id}
                className="bg-[#141416] border border-zinc-800/90 rounded-lg p-5 space-y-4"
              >
                {/* Top Row: Identity + Action Buttons */}
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-base font-semibold text-zinc-100">
                        {ep.name}
                      </h2>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium border ${
                          ep.isActive
                            ? "bg-zinc-900 text-emerald-400 border-emerald-900/70"
                            : "bg-zinc-900 text-zinc-400 border-zinc-800"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            ep.isActive ? "bg-emerald-400" : "bg-zinc-500"
                          }`}
                        />
                        {ep.isActive ? "Active" : "Paused"}
                      </span>
                    </div>
                    {ep.description && (
                      <p className="text-xs text-zinc-400 mt-1">
                        {ep.description}
                      </p>
                    )}
                    <p className="text-xs font-mono text-zinc-500 mt-1.5 break-all">
                      Target: <span className="text-zinc-300">{ep.targetUrl}</span>
                    </p>
                  </div>

                  {/* Operational Controls */}
                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <Link
                      to={`/events?endpointId=${ep.id}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 transition-colors"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Events</span>
                    </Link>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleStatus(ep)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {ep.isActive ? (
                        <>
                          <Pause className="h-3.5 w-3.5" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" />
                          <span>Resume</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setEditingEndpoint(ep);
                        setModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>

                    {confirmDeleteId === ep.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(ep)}
                          className="px-2.5 py-1.5 rounded-md bg-red-600 hover:bg-red-700 text-xs font-medium text-white cursor-pointer"
                        >
                          Confirm delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setConfirmRotateId(null);
                          setConfirmDeleteId(ep.id);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-900 hover:bg-red-950/60 border border-zinc-800 hover:border-red-900/70 text-xs text-zinc-400 hover:text-red-400 disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Ingest URL + Signing Secret Row */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {/* Ingest URL */}
                  <div className="p-3 rounded-md bg-[#0d0d0f] border border-zinc-800/80">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">
                        Ingest URL (POST)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(`url-${ep.id}`, ep.ingestUrl)
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
                      >
                        {copiedKey === `url-${ep.id}` ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            <span className="text-emerald-400">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-xs font-mono text-zinc-200 truncate">
                      {ep.ingestUrl}
                    </p>
                  </div>

                  {/* Signing Secret */}
                  <div className="p-3 rounded-md bg-[#0d0d0f] border border-zinc-800/80">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">
                        HMAC Signing Secret
                      </span>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleRevealSecret(ep.id)}
                          className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
                        >
                          {revealedSecret ? (
                            <>
                              <EyeOff className="h-3 w-3" />
                              <span>Hide</span>
                            </>
                          ) : (
                            <>
                              <Eye className="h-3 w-3" />
                              <span>Reveal</span>
                            </>
                          )}
                        </button>

                        {revealedSecret && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(`sec-${ep.id}`, revealedSecret)
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
                          >
                            {copiedKey === `sec-${ep.id}` ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-400" />
                                <span className="text-emerald-400">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        )}

                        {confirmRotateId === ep.id ? (
                          <span className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleRotateSecret(ep.id)}
                              className="text-[11px] font-medium text-amber-400 hover:text-amber-300 cursor-pointer"
                            >
                              Confirm rotate
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRotateId(null)}
                              className="text-[11px] text-zinc-500 hover:text-zinc-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setConfirmDeleteId(null);
                              setConfirmRotateId(ep.id);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-amber-400 cursor-pointer"
                          >
                            <KeyRound className="h-3 w-3" />
                            <span>Rotate</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs font-mono text-zinc-200 truncate">
                      {displaySecret}
                    </p>
                  </div>
                </div>

                {/* Config Metadata Strip */}
                <div className="flex items-center flex-wrap gap-x-6 gap-y-1 text-xs text-zinc-500 pt-1">
                  <span>
                    Max retries:{" "}
                    <strong className="text-zinc-300 font-medium tabular-nums">
                      {ep.maxRetries}
                    </strong>
                  </span>
                  <span>
                    Rate limit:{" "}
                    <strong className="text-zinc-300 font-medium tabular-nums">
                      {ep.rateLimitPerMin}/min
                    </strong>
                  </span>
                  <span>
                    Timeout:{" "}
                    <strong className="text-zinc-300 font-medium tabular-nums">
                      {ep.timeoutMs}ms
                    </strong>
                  </span>
                  <span className="ml-auto text-[11px]">
                    Created {new Date(ep.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <EndpointFormModal
          endpoint={editingEndpoint}
          onClose={() => {
            setModalOpen(false);
            setEditingEndpoint(null);
          }}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}