import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { api, getToken, setToken } from "./api";
import { STATUS_LABELS } from "./money";
import { hasPi, piLogin } from "./pi";
import { useT } from "./i18n";

export function Logo({ size = 36 }: { size?: number }) {
  return <img src="/logo.webp" alt="SERVICESPLUS ELECTRIC" height={size} style={{ height: size, width: "auto" }} className="rounded-lg bg-white object-contain p-0.5" />;
}

/** Prix d'une prestation : mention discrète « À partir de » et montant en or avec le symbole π. */
export function PriceTag({ value }: { value: string | number | null | undefined }) {
  const t = useT();
  if (value === null || value === undefined || value === "") return <span className="text-xs font-semibold text-slate-500">{t("Prix sur devis")}</span>;
  const [w, f = ""] = String(value).split(".");
  const frac = f.replace(/0+$/, "");
  return (
    <span className="leading-tight">
      <span className="block text-[10px] uppercase tracking-wide text-slate-500">{t("À partir de")}</span>
      <span className="text-base font-extrabold text-gold">π {w}{frac ? "," + frac : ""}</span>
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const t = useT();
  const color: Record<string, string> = {
    done: "bg-green-100 text-green-700", cancelled: "bg-red-100 text-red-700",
    in_progress: "bg-blue-100 text-blue-700", scheduled: "bg-indigo-100 text-indigo-700",
    quote_accepted: "bg-green-100 text-green-700", quote_sent: "bg-yellow-100 text-yellow-800",
  };
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${color[status] ?? "bg-slate-100 text-slate-700"}`}>{t(STATUS_LABELS[status] ?? status)}</span>;
}

export function Spinner() {
  const t = useT();
  return <div className="p-8 text-center text-sm text-slate-500">{t("Chargement…")}</div>;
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
  const login = async () => {
    const u = await piLogin();
    setUser({ id: u.id, piUsername: u.piUsername });
    if (u.admin) window.location.assign("/admin"); // administrateur reconnu : accès direct à son espace
  };
  const logout = () => { setToken("customer", null); setUser(null); };
  return <AuthCtx.Provider value={{ user, login, logout, loading }}>{children}</AuthCtx.Provider>;
}

export const DISCLAIMER = "Application indépendante, non affiliée à Pi Network ni approuvée par lui.";

export interface TestnetStatus { closed: boolean; received: boolean; payoutAvailable: boolean; paymentTestVisible: boolean; amount: string; maxPioneers: number }
/** État des tests Testnet (blocs, bouton, bannière) : uniquement pour un client connecté. */
export function useTestnetStatus() {
  const { user } = useAuth();
  return useLoad<TestnetStatus>(user ? "/testnet/status" : null, "customer", [user?.id]);
}

export function LoginPrompt({ why }: { why: string }) {
  const t = useT();
  const { login } = useAuth();
  const [err, setErr] = useState("");
  return (
    <div className="card mx-auto mt-10 max-w-sm text-center">
      <Logo size={56} />
      <p className="mt-3 text-sm text-slate-600">{t(why)}</p>
      {!hasPi() && <p className="mt-2 text-xs text-amber-700">{t("Pi Browser est requis pour la connexion.")}</p>}
      {err && <div className="mt-2"><ErrorBox message={err} /></div>}
      <button className="btn-primary mt-4 w-full" onClick={() => login().catch((e) => setErr(e.message))}>{t("Se connecter avec Pi Network")}</button>
      <p className="mt-2 text-xs text-slate-500">{t("Votre phrase secrète ne vous est jamais demandée.")}</p>
      <p className="mt-2 text-[11px] text-slate-400">{t(DISCLAIMER)}</p>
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

function HeaderAccount() {
  const t = useT();
  const { user, login, loading } = useAuth();
  if (loading) return null;
  if (user)
    return <Link to="/compte" className="flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold ring-1 ring-white/25">👤 π {user.piUsername}</Link>;
  return (
    <button onClick={() => login().catch(() => undefined)} className="shrink-0 rounded-full bg-volt px-3 py-1.5 text-xs font-bold text-navy shadow">{t("π Connexion")}</button>
  );
}

/** Barre du bas : se cache pendant le défilement vers le bas, revient en remontant ou dès que le défilement s'arrête. */
function useHideOnScroll() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    let idle: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - last;
      if (Math.abs(delta) > 6) {
        setHidden(delta > 0 && y > 60); // cachée en descendant, visible en remontant ou tout en haut
        last = y;
      }
      clearTimeout(idle);
      idle = setTimeout(() => setHidden(false), 900); // réapparaît quand le défilement s'arrête
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); clearTimeout(idle); };
  }, []);
  return hidden;
}

export function CustomerLayout() {
  const t = useT();
  const hideNav = useHideOnScroll();
  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col">
      <header className="sticky top-0 z-10 flex items-center gap-3 bg-gradient-to-r from-navy to-blue-900 px-3 py-2 text-white shadow-md">
        <Link to="/" aria-label="Accueil"><Logo size={46} /></Link>
        <div className="min-w-0 flex-1 border-l border-white/20 pl-3">
          <div className="text-[13px] font-extrabold leading-tight tracking-wide">SERVICESPLUS <span className="text-volt">ELECTRIC</span></div>
          <div className="text-[10px] leading-tight text-blue-200">{t("Votre partenaire en électricité générale")}</div>
        </div>
        <HeaderAccount />
      </header>
      <main className="flex-1 p-4 pb-24"><Outlet /><p className="mt-8 text-center text-[11px] text-slate-400">{t(DISCLAIMER)}<br /><Link to="/mentions-legales" className="underline">{t("Mentions légales")}</Link> · <Link to="/confidentialite" className="underline">{t("Confidentialité")}</Link> · <Link to="/conditions" className="underline">{t("Conditions")}</Link><br /><Link to="/admin/connexion" className="underline">{t("Espace prestataire")}</Link></p></main>
      <nav className={`fixed inset-x-0 bottom-0 z-10 mx-auto flex max-w-2xl border-t bg-white transition-transform duration-300 ${hideNav ? "translate-y-full" : "translate-y-0"}`}>
        {NAV.map(([to, label, icon]) => (
          <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => `flex flex-1 flex-col items-center py-2 text-[11px] ${isActive ? "font-bold text-navy" : "text-slate-500"}`}>
            <span className="text-lg leading-none">{icon}</span>{t(label)}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

// ---------- Mise en page admin ----------
const ADMIN_NAV = [
  ["/admin", "Tableau de bord"], ["/admin/demandes", "Demandes"], ["/admin/clients", "Clients"],
  ["/admin/techniciens", "Techniciens"], ["/admin/prestations", "Prestations"], ["/admin/finance", "Finance Pi"], ["/admin/testnet", "Tests Testnet"],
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
