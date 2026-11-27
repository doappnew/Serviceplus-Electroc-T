import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { pi } from "../../money";
import { ErrorBox, Spinner, StatusBadge, useLoad } from "../../ui";

// ---------- Clients ----------
export function AdminCustomers() {
  const { data, error } = useLoad<any[]>("/admin/customers", "admin");
  const [open, setOpen] = useState<string | null>(null);
  const detail = useLoad<any>(open ? `/admin/customers/${open}` : null, "admin", [open]);
  return (
    <div>
      <h1 className="mb-3 text-xl font-bold">Clients</h1>
      {error && <ErrorBox message={error} />}
      {!data ? <Spinner /> : (
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="space-y-2">
            {data.map((c) => (
              <button key={c.id} onClick={() => setOpen(c.id)} className={`card block w-full text-left ${open === c.id ? "ring-2 ring-navy" : ""}`}>
                <div className="font-semibold">{c.full_name || "(profil non renseigné)"} <span className="text-xs text-slate-500">π {c.pi_username}</span></div>
                <div className="text-xs text-slate-500">{c.phone ?? "—"} · {c.city ?? "—"} · {c.requests} demande(s)</div>
              </button>
            ))}
            {data.length === 0 && <p className="text-sm text-slate-500">Aucun client.</p>}
          </div>
          {open && detail.data && (
            <div className="card h-fit">
              <h2 className="font-bold">{detail.data.customer.full_name || detail.data.customer.pi_username}</h2>
              <p className="text-sm text-slate-600">{detail.data.customer.phone} · {detail.data.customer.address} {detail.data.customer.district} {detail.data.customer.city}</p>
              <h3 className="mt-3 text-sm font-bold">Historique des commandes</h3>
              {detail.data.requests.map((r: any) => <Link key={r.id} to={`/admin/demandes/${r.id}`} className="flex justify-between py-1 text-sm"><span className="font-mono text-navy underline">{r.reference}</span><StatusBadge status={r.status} /></Link>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------- Techniciens ----------
export function AdminTechnicians() {
  const { data, error, reload } = useLoad<any[]>("/admin/technicians", "admin");
  const [edit, setEdit] = useState<any | null>(null);
  const [err, setErr] = useState("");
  const [hist, setHist] = useState<{ id: string; rows: any[] } | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault(); setErr("");
    const body = { fullName: edit.full_name, phone: edit.phone, specialties: String(edit.specialties_text ?? edit.specialties?.join(", ") ?? "").split(",").map((s: string) => s.trim()).filter(Boolean), available: !!edit.available };
    try { await api(edit.id ? `/admin/technicians/${edit.id}` : "/admin/technicians", { method: edit.id ? "PUT" : "POST", body, role: "admin" }); setEdit(null); reload(); } catch (e: any) { setErr(e.message); }
  }
  async function showHistory(id: string) { setHist({ id, rows: await api(`/admin/technicians/${id}/history`, { role: "admin" }) }); }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between"><h1 className="text-xl font-bold">Techniciens</h1><button className="btn-primary" onClick={() => setEdit({ full_name: "", phone: "", specialties: [], available: true })}>+ Nouveau</button></div>
      {error && <ErrorBox message={error} />}
      {edit && (
        <form onSubmit={save} className="card mb-3 space-y-2">
          {err && <ErrorBox message={err} />}
          <input required className="input" placeholder="Nom complet" value={edit.full_name} onChange={(e) => setEdit({ ...edit, full_name: e.target.value })} />
          <input required className="input" placeholder="Téléphone" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
          <input className="input" placeholder="Spécialités (séparées par des virgules)" value={edit.specialties_text ?? edit.specialties.join(", ")} onChange={(e) => setEdit({ ...edit, specialties_text: e.target.value })} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.available} onChange={(e) => setEdit({ ...edit, available: e.target.checked })} /> Disponible</label>
          <div className="flex gap-2"><button className="btn-navy">Enregistrer</button><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Annuler</button></div>
        </form>
      )}
      {!data ? <Spinner /> : (
        <div className="grid gap-2 md:grid-cols-2">
          {data.map((t) => (
            <div key={t.id} className="card">
              <div className="flex justify-between"><b>{t.full_name}</b><span className={`text-xs font-semibold ${t.available ? "text-ok" : "text-slate-400"}`}>{t.available ? "Disponible" : "Indisponible"}</span></div>
              <div className="text-sm text-slate-600">{t.phone} · {t.specialties.join(", ") || "—"}</div>
              <div className="text-xs text-slate-500">{t.jobs_done} travaux terminés</div>
              <div className="mt-2 flex gap-2"><button className="btn-ghost" onClick={() => setEdit(t)}>Modifier</button><button className="btn-ghost" onClick={() => showHistory(t.id)}>Historique</button></div>
              {hist && hist.id === t.id && <div className="mt-2 border-t pt-2">{hist.rows.length === 0 ? <span className="text-sm text-slate-500">Aucun travail.</span> : hist.rows.map((r) => <Link key={r.id} to={`/admin/demandes/${r.id}`} className="flex justify-between py-0.5 text-sm"><span className="font-mono text-navy underline">{r.reference}</span><StatusBadge status={r.status} /></Link>)}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- Prestations ----------
export function AdminServices() {
  const { data, error, reload } = useLoad<any[]>("/admin/services", "admin");
  const cats = useLoad<any[]>("/categories");
  const [edit, setEdit] = useState<any | null>(null);
  const [err, setErr] = useState("");

  async function save(e: FormEvent) {
    e.preventDefault(); setErr("");
    const body = { categoryId: edit.category_id, name: edit.name, description: edit.description, imageUrl: edit.image_url || null, indicativePrice: edit.price ?? (edit.indicative_price_pi ? String(edit.indicative_price_pi).replace(/0+$/, "").replace(/\.$/, "") : null), popular: !!edit.popular, active: edit.active !== false };
    try { await api(edit.id ? `/admin/services/${edit.id}` : "/admin/services", { method: edit.id ? "PUT" : "POST", body, role: "admin" }); setEdit(null); reload(); } catch (e: any) { setErr(e.message); }
  }
  async function remove(s: any) {
    if (!confirm(`Supprimer « ${s.name} » ?`)) return;
    try { await api(`/admin/services/${s.id}`, { method: "DELETE", role: "admin" }); reload(); } catch (e: any) { setErr(e.message); }
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between"><h1 className="text-xl font-bold">Prestations</h1><button className="btn-primary" onClick={() => setEdit({ category_id: cats.data?.[0]?.id ?? "", name: "", description: "", image_url: "", price: "", popular: false, active: true })}>+ Nouvelle</button></div>
      {(error || err) && <ErrorBox message={error || err} />}
      {edit && (
        <form onSubmit={save} className="card mb-3 space-y-2">
          <select required className="input" value={edit.category_id} onChange={(e) => setEdit({ ...edit, category_id: e.target.value })}>{cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <input required className="input" placeholder="Nom" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
          <textarea className="input" rows={2} placeholder="Description" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
          <input className="input" placeholder="URL de l'image (https://…)" value={edit.image_url ?? ""} onChange={(e) => setEdit({ ...edit, image_url: e.target.value })} />
          <input className="input" inputMode="decimal" placeholder="Prix indicatif en Pi (vide = sur devis)" value={edit.price ?? (edit.indicative_price_pi ? String(edit.indicative_price_pi).replace(/0+$/, "").replace(/\.$/, "") : "")} onChange={(e) => setEdit({ ...edit, price: e.target.value })} />
          <div className="flex gap-4 text-sm">
            <label className="flex items-center gap-1"><input type="checkbox" checked={!!edit.popular} onChange={(e) => setEdit({ ...edit, popular: e.target.checked })} /> Populaire</label>
            <label className="flex items-center gap-1"><input type="checkbox" checked={edit.active !== false} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Active</label>
          </div>
          <div className="flex gap-2"><button className="btn-navy">Enregistrer</button><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Annuler</button></div>
        </form>
      )}
      {!data ? <Spinner /> : (
        <div className="space-y-2">
          {data.map((s) => (
            <div key={s.id} className={`card flex items-center justify-between gap-2 ${s.active ? "" : "opacity-50"}`}>
              <div><div className="font-semibold">{s.name}{s.popular && " ⭐"}</div><div className="text-xs text-slate-500">{s.category_name} · {s.indicative_price_pi ? pi(s.indicative_price_pi) : "Sur devis"}{!s.active && " · inactive"}</div></div>
              <div className="flex gap-2"><button className="btn-ghost" onClick={() => setEdit(s)}>Modifier</button><button className="btn-danger" onClick={() => remove(s)}>Supprimer</button></div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
