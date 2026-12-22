import { useState } from "react";
import type { FormEvent } from "react";
import { X } from "lucide-react";
import { api, ApiClientError } from "../lib/api";
import type { Endpoint, EndpointFormInput } from "../types/controlPlane";

interface EndpointFormModalProps {
  endpoint: Endpoint | null;
  onClose: () => void;
  onSaved: (saved: Endpoint, isNew: boolean) => void;
}

export function EndpointFormModal({
  endpoint,
  onClose,
  onSaved,
}: EndpointFormModalProps) {
  const isEditing = Boolean(endpoint);

  const [name, setName] = useState(endpoint?.name ?? "");
  const [description, setDescription] = useState(endpoint?.description ?? "");
  const [targetUrl, setTargetUrl] = useState(endpoint?.targetUrl ?? "");
  const [maxRetries, setMaxRetries] = useState(
    String(endpoint?.maxRetries ?? 5)
  );
  const [rateLimitPerMin, setRateLimitPerMin] = useState(
    String(endpoint?.rateLimitPerMin ?? 60)
  );
  const [timeoutMs, setTimeoutMs] = useState(
    String(endpoint?.timeoutMs ?? 5000)
  );

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors([]);
    setSubmitting(true);

    const payload: EndpointFormInput = {
      name: name.trim(),
      description: description.trim(),
      targetUrl: targetUrl.trim(),
      maxRetries: Number(maxRetries),
      rateLimitPerMin: Number(rateLimitPerMin),
      timeoutMs: Number(timeoutMs),
    };

    try {
      if (endpoint) {
        const res = await api.patch<{ endpoint: Endpoint }>(
          `/api/v1/endpoints/${endpoint.id}`,
          payload
        );
        onSaved(res.data.endpoint, false);
      } else {
        const res = await api.post<{ endpoint: Endpoint }>(
          "/api/v1/endpoints",
          payload
        );
        onSaved(res.data.endpoint, true);
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
        setFieldErrors(err.errors);
      } else {
        setErrorMessage("Failed to save endpoint.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4">
      <div className="w-full max-w-lg bg-[#141416] border border-zinc-800 rounded-lg shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              {isEditing ? "Edit Endpoint" : "Create Endpoint"}
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              {isEditing
                ? "Update forwarding URL, retry budget, or rate limits."
                : "Generate a dedicated ingest URL and 256-bit HMAC signing secret."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/80 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMessage && (
            <div className="p-3 rounded-md bg-zinc-900 border border-red-900/70 text-xs text-red-400">
              <p className="font-medium">{errorMessage}</p>
              {fieldErrors.length > 0 && (
                <ul className="list-disc list-inside mt-1 space-y-0.5 text-red-400/90">
                  {fieldErrors.map((msg) => (
                    <li key={msg}>{msg}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div>
            <label
              htmlFor="ep-name"
              className="block text-xs font-medium text-zinc-300 mb-1.5"
            >
              Name
            </label>
            <input
              id="ep-name"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Stripe Billing Events"
              className="w-full px-3.5 py-2 rounded-md bg-[#0d0d0f] border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
            />
          </div>

          <div>
            <label
              htmlFor="ep-target"
              className="block text-xs font-medium text-zinc-300 mb-1.5"
            >
              Target URL
            </label>
            <input
              id="ep-target"
              type="url"
              required
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="https://api.example.com/webhooks/receive"
              className="w-full px-3.5 py-2 rounded-md bg-[#0d0d0f] border border-zinc-800 text-sm font-mono text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
            />
            <p className="text-[11px] text-zinc-500 mt-1">
              Validated against SSRF rules (private networks and cloud metadata
              IPs are blocked).
            </p>
          </div>

          <div>
            <label
              htmlFor="ep-desc"
              className="block text-xs font-medium text-zinc-300 mb-1.5"
            >
              Description <span className="text-zinc-500">(optional)</span>
            </label>
            <input
              id="ep-desc"
              type="text"
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Production checkout notifications"
              className="w-full px-3.5 py-2 rounded-md bg-[#0d0d0f] border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
            />
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1">
            <div>
              <label
                htmlFor="ep-retries"
                className="block text-xs font-medium text-zinc-300 mb-1.5"
              >
                Max Retries
              </label>
              <input
                id="ep-retries"
                type="number"
                required
                min={0}
                max={10}
                value={maxRetries}
                onChange={(e) => setMaxRetries(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#0d0d0f] border border-zinc-800 text-sm text-zinc-100 tabular-nums focus:outline-none focus:border-zinc-500"
              />
            </div>

            <div>
              <label
                htmlFor="ep-rate"
                className="block text-xs font-medium text-zinc-300 mb-1.5"
              >
                Rate / Min
              </label>
              <input
                id="ep-rate"
                type="number"
                required
                min={1}
                max={1000}
                value={rateLimitPerMin}
                onChange={(e) => setRateLimitPerMin(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#0d0d0f] border border-zinc-800 text-sm text-zinc-100 tabular-nums focus:outline-none focus:border-zinc-500"
              />
            </div>

            <div>
              <label
                htmlFor="ep-timeout"
                className="block text-xs font-medium text-zinc-300 mb-1.5"
              >
                Timeout (ms)
              </label>
              <input
                id="ep-timeout"
                type="number"
                required
                min={1000}
                max={30000}
                step={500}
                value={timeoutMs}
                onChange={(e) => setTimeoutMs(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#0d0d0f] border border-zinc-800 text-sm text-zinc-100 tabular-nums focus:outline-none focus:border-zinc-500"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-800/80 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-300 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-md bg-orange-500 hover:bg-orange-600 active:bg-orange-700 disabled:opacity-50 text-zinc-950 text-xs font-semibold transition-colors cursor-pointer"
            >
              {submitting
                ? "Saving..."
                : isEditing
                  ? "Save changes"
                  : "Create endpoint"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}