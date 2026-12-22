import { Link } from "react-router-dom";
import type { EndpointHealthItem } from "../types/analytics";

interface EndpointHealthTableProps {
  items: EndpointHealthItem[];
}

export function EndpointHealthTable({ items }: EndpointHealthTableProps) {
  return (
    <div className="bg-[#141416] border border-zinc-800/90 rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-zinc-800/80 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Endpoint Health
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Success rate, latency, and active DLQ backlog per endpoint
          </p>
        </div>
        <Link
          to="/endpoints"
          className="text-xs font-medium text-zinc-300 hover:text-zinc-100 underline underline-offset-4"
        >
          Manage endpoints
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <p className="text-sm font-medium text-zinc-300">
            No endpoints configured yet
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Create your first webhook endpoint to start monitoring delivery
            health.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-800/80 bg-[#111113] text-[11px] uppercase tracking-wider text-zinc-500">
                <th className="py-3 px-5 font-medium">Endpoint</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Attempts</th>
                <th className="py-3 px-4 font-medium text-right">
                  Success Rate
                </th>
                <th className="py-3 px-4 font-medium text-right">
                  Avg Latency
                </th>
                <th className="py-3 px-5 font-medium text-right">DLQ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70 text-sm">
              {items.map((ep) => {
                const rateColor =
                  ep.totalAttempts === 0
                    ? "text-zinc-500"
                    : ep.successRate >= 95
                      ? "text-emerald-400"
                      : ep.successRate >= 70
                        ? "text-amber-400"
                        : "text-red-400";

                return (
                  <tr
                    key={ep.endpointId}
                    className="hover:bg-zinc-900/50 transition-colors"
                  >
                    <td className="py-3.5 px-5">
                      <p className="font-medium text-zinc-100">{ep.name}</p>
                      <p className="text-xs font-mono text-zinc-500 mt-0.5">
                        {ep.ingestSlug}
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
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
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums text-zinc-300">
                      {ep.totalAttempts}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right tabular-nums font-medium ${rateColor}`}
                    >
                      {ep.totalAttempts > 0 ? `${ep.successRate}%` : "—"}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums text-zinc-300">
                      {ep.totalAttempts > 0 ? `${ep.avgLatencyMs}ms` : "—"}
                    </td>
                    <td className="py-3.5 px-5 text-right tabular-nums">
                      {ep.dlqCount > 0 ? (
                        <Link
                          to="/dlq"
                          className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-950/50 text-red-400 border border-red-900/70 hover:bg-red-950 transition-colors"
                        >
                          {ep.dlqCount}
                        </Link>
                      ) : (
                        <span className="text-zinc-500">0</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}