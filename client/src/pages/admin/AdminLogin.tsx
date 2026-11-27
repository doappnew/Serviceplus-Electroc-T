import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api, setToken } from "../../api";
import { ErrorBox, Logo } from "../../ui";

export default function AdminLogin() {
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      const r = await api<{ token: string }>("/auth/admin", { body: { email, password }, role: "admin" });
      setToken("admin", r.token);
      nav("/admin");
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-navy p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-3">
        <div className="flex items-center gap-2"><Logo /><div><div className="font-bold">Espace administrateur</div><div className="text-xs text-slate-500">SERVICESPLUS ELECTRIC</div></div></div>
        {err && <ErrorBox message={err} />}
        <div><label className="label">E-mail</label><input required type="email" autoComplete="username" className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div><label className="label">Mot de passe</label><input required type="password" autoComplete="current-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <button disabled={busy} className="btn-primary w-full">{busy ? "Connexion…" : "Se connecter"}</button>
      </form>
    </div>
  );
}
