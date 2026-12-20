import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Activity,
  Webhook,
  ListTree,
  AlertTriangle,
  LogOut,
  Terminal,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const navItems = [
  { to: "/", label: "Overview", icon: Activity, end: true },
  { to: "/endpoints", label: "Endpoints", icon: Webhook, end: false },
  { to: "/events", label: "Events", icon: ListTree, end: false },
  { to: "/dlq", label: "Dead Letter Queue", icon: AlertTriangle, end: false },
];

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#0a0a0b] text-zinc-200 flex">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 bg-[#111113] border-r border-zinc-800/80 flex flex-col">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-zinc-800/80">
          <div className="h-8 w-8 rounded-md bg-zinc-900 border border-zinc-700/80 flex items-center justify-center">
            <Terminal className="h-4 w-4 text-zinc-100" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-zinc-100 leading-none">
              HookRelay
            </p>
            <p className="text-[11px] text-zinc-500 mt-1 leading-none">
              Webhook Control Plane
            </p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-zinc-800/90 text-zinc-100 border border-zinc-700/70"
                    : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/70 border border-transparent"
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-zinc-800/80">
          <div className="px-3 py-2.5 rounded-md bg-[#161619] border border-zinc-800/80 mb-2">
            <p className="text-xs font-medium text-zinc-200 truncate">
              {user?.name}
            </p>
            <p className="text-[11px] text-zinc-500 truncate mt-0.5">
              {user?.email}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-md text-xs font-medium text-zinc-300 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 overflow-y-auto">
        <div className="max-w-6xl mx-auto px-8 py-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}