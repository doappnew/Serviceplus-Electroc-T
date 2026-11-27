import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { api, getToken, setToken } from "./api";
import { STATUS_LABELS } from "./money";
import { hasPi, piLogin } from "./pi";

export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-label="SERVICESPLUS ELECTRIC">
      <rect width="48" height="48" rx="12" fill="#0b1f4b" />
      <path d="M8 24 24 10l16 14v14H8z" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M26 14 18 27h6l-2 9 9-14h-6z" fill="#f5c400" />
    </svg>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const color: Record<string, string> = {
    done: "bg-green-100 text-green-700", cancelled: "bg-red-100 text-red-700",
    in_progress: "bg-blue-100 text-blue-700", scheduled: "bg-indigo-100 text-indigo-700",
    quote_accepted: "bg-green-100 text-green-700", quote_sent: "bg-yellow-100 text-yellow-800",
  };
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${color[status] ?? "bg-slate-100 text-slate-700"}`}>{STATUS_LABELS[status] ?? status}</span>;
}

export function Spinner() {
  return <div className="p-8 text-center text-sm text-slate-500">Chargement…</div>;
}
export function ErrorBox({ message }: { message: string }) {
  return <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{message}</div>;
}

export function useLoad<T>(path: string | null, role: "customer" | "admin" = "customer", deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    setError("");
    api<T>(path, { role }).then((d) => live && setData(d)).catch((e) => live && setError(e.message));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, role, tick, ...deps]);
  return { data, error, reload: () => setTick((t) => t + 1) };
}

// ---------- Contexte client ----------
interface Auth { user: { id: string; piUsername: string } | null; login: () => Promise<void>; logout: () => void; loading: boolean }
const AuthCtx = createContext<Auth>(null as unknown as Auth);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Auth["user"]>(null);
  const [loading, setLoading] = useState(!!getToken("customer"));
  useEffect(() => {
    if (!getToken("customer")) return;
    api("/me").then((m) => setUser({ id: m.id, piUsername: m.pi_username })).catch(() => setToken("customer", null)).finally(() => setLoading(false));
  }, []);
  const login = async () => setUser(await piLogin());
  const logout = () => { setToken("customer", null); setUser(null); };
  return <AuthCtx.Provider value={{ user, login, logout, loading }}>{children}</AuthCtx.Provider>;
}

export function LoginPrompt({ why }: { why: string }) {
  const { login } = useAuth();
  const [err, setErr] = useState("");
  return (
    <div className="card mx-auto mt-10 max-w-sm text-center">
      <Logo size={56} />
      <p className="mt-3 text-sm text-slate-600">{why}</p>
      {!hasPi() && <p className="mt-2 text-xs text-amber-700">Pi Browser est requis pour la connexion.</p>}
      {err && <div className="mt-2"><ErrorBox message={err} /></div>}
      <button className="btn-primary mt-4 w-full" onClick={() => login().catch((e) => setErr(e.message))}>Se connecter avec Pi Network</button>
      <p className="mt-2 text-xs text-slate-500">Votre phrase secrète ne vous est jamais demandée.</p>
    </div>
  );
}

export function RequireLogin({ why, children }: { why: string; children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  return user ? <>{children}</> : <LoginPrompt why={why} />;
}

// ---------- Mise en page client ----------
const NAV = [
  ["/", "Accueil", "🏠"], ["/services", "Services", "🔧"], ["/commandes", "Commandes", "📋"], ["/paiements", "Paiements", "π"], ["/compte", "Compte", "👤"],
] as const;

export function CustomerLayout() {
  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col">
      <header className="sticky top-0 z-10 flex items-center gap-3 bg-navy px-4 py-3 text-white">
        <Logo size={32} />
        <div><div className="text-sm font-bold leading-tight">SERVICESPLUS ELECTRIC</div><div className="text-[11px] text-volt">Votre partenaire en électricité générale</div></div>
      </header>
      <main className="flex-1 p-4 pb-24"><Outlet /></main>
      <nav className="fixed inset-x-0 bottom-0 z-10 mx-auto flex max-w-2xl border-t bg-white">
        {NAV.map(([to, label, icon]) => (
          <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => `flex flex-1 flex-col items-center py-2 text-[11px] ${isActive ? "font-bold text-navy" : "text-slate-500"}`}>
            <span className="text-lg leading-none">{icon}</span>{label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

// ---------- Mise en page admin ----------
const ADMIN_NAV = [
  ["/admin", "Tableau de bord"], ["/admin/demandes", "Demandes"], ["/admin/clients", "Clients"],
  ["/admin/techniciens", "Techniciens"], ["/admin/prestations", "Prestations"], ["/admin/finance", "Finance Pi"],
] as const;

export function AdminLayout() {
  const loc = useLocation();
  if (!getToken("admin")) return <Navigate to="/admin/connexion" replace state={{ from: loc.pathname }} />;
  return (
    <div className="min-h-screen md:flex">
      <aside className="bg-navy p-3 text-white md:w-56 md:shrink-0">
        <div className="mb-3 flex items-center gap-2"><Logo size={28} /><span className="text-sm font-bold">Administration</span></div>
        <nav className="flex gap-1 overflow-x-auto md:flex-col">
          {ADMIN_NAV.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === "/admin"} className={({ isActive }) => `whitespace-nowrap rounded-lg px-3 py-2 text-sm ${isActive ? "bg-volt font-semibold text-navy" : "hover:bg-white/10"}`}>{label}</NavLink>
          ))}
          <button className="rounded-lg px-3 py-2 text-left text-sm text-slate-300 hover:bg-white/10" onClick={() => { setToken("admin", null); location.href = "/admin/connexion"; }}>Déconnexion</button>
        </nav>
      </aside>
      <main className="flex-1 p-4"><Outlet /></main>
    </div>
  );
}
