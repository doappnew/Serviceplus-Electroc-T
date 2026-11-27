import { Link } from "react-router-dom";
import { pi } from "../money";
import { Logo, Spinner, useLoad } from "../ui";

const GALLERY: [string, string][] = [
  ["rebobinage-stator-bobines", "Rebobinage de stator"],
  ["cellules-sm6", "Cellules moyenne tension"],
  ["poste-transformation", "Postes de transformation"],
  ["poste-exterieur", "Poste extérieur HT"],
  ["chemin-cables", "Chemins de câbles"],
  ["solaire-installation", "Onduleurs et batteries solaires"],
  ["baies-batteries", "Baies de batteries solaires"],
  ["armoires-controle", "Armoires de contrôle-commande"],
];

export default function Home() {
  const cats = useLoad<any[]>("/categories");
  const services = useLoad<any[]>("/services");
  const promos = useLoad<any[]>("/promotions");
  const reviews = useLoad<any[]>("/reviews");
  const popular = (services.data ?? []).filter((s) => s.popular);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-gradient-to-br from-navy to-blue-900 p-5 text-white">
        <Logo size={44} />
        <h1 className="mt-3 text-xl font-extrabold">Votre partenaire en électricité générale</h1>
        <p className="mt-1 text-sm text-blue-100">Électricité, instrumentation, télécoms, sécurité, groupes électrogènes, rebobinage, froid et BTP. Devis et paiements exclusivement en Pi.</p>
        <Link to="/demande" className="btn-primary mt-4">⚡ Demander une intervention</Link>
      </section>

      {(promos.data?.length ?? 0) > 0 && (
        <section>
          <h2 className="mb-2 font-bold">Promotions</h2>
          {promos.data!.map((p) => (
            <div key={p.id} className="card mb-2 border-l-4 border-volt"><div className="font-semibold">{p.title}</div><div className="text-sm text-slate-600">{p.description}</div></div>
          ))}
        </section>
      )}

      <section>
        <h2 className="mb-2 font-bold">Catégories de services</h2>
        {!cats.data ? <Spinner /> : (
          <div className="grid grid-cols-2 gap-2">
            {cats.data.map((c) => <Link key={c.id} to={`/services?c=${c.slug}`} className="card text-sm font-semibold text-navy">{c.name}</Link>)}
          </div>
        )}
      </section>

      {popular.length > 0 && (
        <section>
          <h2 className="mb-2 font-bold">Prestations populaires</h2>
          {popular.map((s) => (
            <Link key={s.id} to={`/demande?service=${s.id}`} className="card mb-2 flex items-center justify-between gap-3">
              <div><div className="font-semibold">{s.name}</div><div className="text-xs text-slate-500">{s.category_name}</div></div>
              <div className="text-sm font-bold text-navy">{s.indicative_price_pi ? `dès ${pi(s.indicative_price_pi)}` : "Sur devis"}</div>
            </Link>
          ))}
        </section>
      )}

      <section>
        <h2 className="mb-2 font-bold">Nos domaines d'expertise</h2>
        <div className="grid grid-cols-2 gap-2">
          {GALLERY.map(([file, caption]) => (
            <figure key={file} className="overflow-hidden rounded-xl bg-white ring-1 ring-slate-200">
              <img src={`/img/${file}.jpg`} alt={caption} loading="lazy" className="h-28 w-full object-cover" />
              <figcaption className="px-2 py-1.5 text-xs font-semibold text-slate-700">{caption}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      {(reviews.data?.length ?? 0) > 0 && (
        <section>
          <h2 className="mb-2 font-bold">Témoignages</h2>
          {reviews.data!.map((r, i) => (
            <div key={i} className="card mb-2"><div className="text-volt">{"★".repeat(r.rating)}<span className="text-slate-300">{"★".repeat(5 - r.rating)}</span></div><p className="text-sm">{r.comment}</p><p className="mt-1 text-xs text-slate-500">— {r.pi_username}</p></div>
          ))}
        </section>
      )}
    </div>
  );
}
