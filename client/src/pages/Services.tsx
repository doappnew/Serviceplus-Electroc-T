import { Link, useSearchParams } from "react-router-dom";
import { pi } from "../money";
import { ErrorBox, Spinner, useLoad } from "../ui";

export default function Services() {
  const [params, setParams] = useSearchParams();
  const cat = params.get("c");
  const cats = useLoad<any[]>("/categories");
  const services = useLoad<any[]>(`/services${cat ? `?category=${cat}` : ""}`);

  return (
    <div>
      <h1 className="mb-3 text-lg font-bold">Nos prestations</h1>
      <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
        <button onClick={() => setParams({})} className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${!cat ? "bg-navy text-white" : "bg-white ring-1 ring-slate-300"}`}>Toutes</button>
        {cats.data?.map((c) => (
          <button key={c.id} onClick={() => setParams({ c: c.slug })} className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${cat === c.slug ? "bg-navy text-white" : "bg-white ring-1 ring-slate-300"}`}>{c.name}</button>
        ))}
      </div>
      {services.error && <ErrorBox message={services.error} />}
      {!services.data ? <Spinner /> : services.data.length === 0 ? <p className="text-sm text-slate-500">Aucune prestation dans cette catégorie.</p> : (
        <div className="space-y-3">
          {services.data.map((s) => (
            <div key={s.id} className="card">
              {s.image_url && <img src={s.image_url} alt={s.name} className="mb-3 h-36 w-full rounded-xl object-cover" loading="lazy" />}
              <div className="text-xs font-semibold text-slate-500">{s.category_name}</div>
              <div className="font-bold">{s.name}</div>
              <p className="my-1 text-sm text-slate-600">{s.description}</p>
              <div className="mt-2 flex items-center justify-between">
                <span className="font-bold text-navy">{s.indicative_price_pi ? `Prix indicatif : ${pi(s.indicative_price_pi)}` : "Prix sur devis"}</span>
                <Link to={`/demande?service=${s.id}`} className="btn-primary">Demander une intervention</Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
