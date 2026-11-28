import { useEffect, useState, type ReactNode } from "react";
import { Logo } from "./ui";

const KEY = "sp_splash_seen";
const seen = () => { try { return sessionStorage.getItem(KEY) === "1"; } catch { return false; } };

// Page de bienvenue : affichée quelques secondes à l'ouverture, puis elle disparaît.
export default function Splash({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<"show" | "fade" | "done">(seen() ? "done" : "show");
  useEffect(() => {
    if (phase === "done") return;
    const t1 = setTimeout(() => setPhase("fade"), 2500);
    const t2 = setTimeout(() => { setPhase("done"); try { sessionStorage.setItem(KEY, "1"); } catch { /* ignoré */ } }, 3100);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [phase === "done"]);
  return (
    <>
      {children}
      {phase !== "done" && (
        <div className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-br from-navy to-blue-900 px-6 text-center text-white transition-opacity duration-500 ${phase === "fade" ? "opacity-0" : "opacity-100"}`}>
          <Logo size={88} />
          <h1 className="mt-5 text-2xl font-extrabold">Bienvenue chez SERVICESPLUS ELECTRIC</h1>
          <p className="mt-2 text-volt">Votre partenaire en électricité générale</p>
          <p className="mt-6 text-sm text-blue-200">Devis et paiements exclusivement en Pi (π)</p>
          <div className="mt-8 h-1 w-40 overflow-hidden rounded bg-white/20"><div className="h-full w-full origin-left animate-[splash_2.5s_linear_forwards] bg-volt" /></div>
        </div>
      )}
    </>
  );
}
