import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ErrorBox, Logo, PriceTag, Spinner, useAuth, useLoad, useTestnetStatus } from "../ui";
import { hasPi } from "../pi";

const SLIDES = [
  "poste-exterieur", "rebobinage-stator-bobines", "groupe-capot", "solaire-installation",
  "cellules-sm6", "instrumentation-modules", "armoires-controle", "telecom-pylone",
  "camera-installation", "chemin-cables",
];

function LoginBar() {
  const { user, login, loading } = useAuth();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  if (loading) return null;
  if (user) return <div className="card flex items-center justify-between text-sm"><span>Connecté : <b>π {user.piUsername}</b></span><Link to="/commandes" className="font-semibold text-navy underline">Mes commandes</Link></div>;
  return (
    <div className="space-y-2">
      <button className="btn-primary w-full" disabled={busy} onClick={() => { setErr(""); setBusy(true); login().catch((e) => setErr(e.message)).finally(() => setBusy(false)); }}>
        π Se connecter avec le compte Pi
      </button>
      {!hasPi() && <p className="text-center text-xs text-amber-700">Ouvrez l'application dans Pi Browser pour vous connecter.</p>}
      {err && <ErrorBox message={err} />}
    </div>
  );
}

function TestnetBanner() {
  const st = useTestnetStatus();
  if (!st.data?.payoutAvailable) return null;
  return (
    <Link to="/compte" className="card block border-l-4 border-volt text-sm">
      <div className="font-semibold text-navy">Test Testnet : recevez un envoi de test</div>
      <div className="text-slate-600">Cinq pionniers peuvent recevoir un petit envoi. Ouvrez Compte pour participer. Aucun Pi réel n'est utilisé.</div>
    </Link>
  );
}

function Hero() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % SLIDES.length), 2000);
    return () => clearInterval(t);
  }, []);
  return (
    <section className="relative h-60 overflow-hidden rounded-2xl bg-navy text-white">
      {SLIDES.map((f, k) => (
        <img key={f} src={`/img/${f}.jpg`} alt="" aria-hidden="true" loading={k === 0 ? "eager" : "lazy"}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${k === i ? "opacity-100" : "opacity-0"}`} />
      ))}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy/90 via-navy/60 to-transparent px-4 pb-4 pt-12">
        <h1 className="text-lg font-extrabold leading-tight">Votre partenaire en électricité générale</h1>
        <p className="mt-0.5 text-xs text-blue-100">Devis et paiements en Pi.</p>
        <Link to="/demande" className="btn-primary mt-3">⚡ Demander une intervention</Link>
      </div>
    </section>
  );
}

export default function Home() {
  const cats = useLoad<any[]>("/categories");
  const services = useLoad<any[]>("/services");
  const promos = useLoad<any[]>("/promotions");
  const reviews = useLoad<any[]>("/reviews");
  const byCat = (cats.data ?? []).map((c) => ({ c, items: (services.data ?? []).filter((s) => s.category_id === c.id) })).filter((g) => g.items.length > 0);

  return (
    <div className="space-y-6">
      <LoginBar />
      <TestnetBanner />
      <Hero />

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
            {cats.data.map((c) => <a key={c.id} href={`#cat-${c.slug}`} className="card text-sm font-semibold text-navy">{c.name}</a>)}
          </div>
        )}
      </section>

      {!services.data ? <Spinner /> : byCat.map(({ c, items }) => (
        <section key={c.id} id={`cat-${c.slug}`} className="scroll-mt-4">
          <h2 className="mb-2 border-l-4 border-volt pl-2 text-lg font-extrabold text-navy">{c.name}</h2>
          <div className="space-y-3">
            {items.map((s) => (
              <div key={s.id} className="card">
                {s.image_url && <img src={s.image_url} alt={s.name} className="mb-3 h-36 w-full rounded-xl object-cover" loading="lazy" />}
                <div className="font-bold">{s.name}</div>
                {s.description && <p className="my-1 text-sm text-slate-600">{s.description}</p>}
                <div className="mt-2 flex items-center justify-between gap-2">
                  <PriceTag value={s.indicative_price_pi} />
                  <Link to={`/demande?service=${s.id}`} className="btn-primary">Demander</Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}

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
