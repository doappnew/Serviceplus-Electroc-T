import { useState, type ReactNode } from "react";
import { Logo } from "./ui";
import { useLang } from "./i18n";

const KEY = "sp_splash_seen";
const seen = () => { try { return sessionStorage.getItem(KEY) === "1"; } catch { return false; } };

// Page de bienvenue : le visiteur choisit sa langue, puis accède à l'accueil.
export default function Splash({ children }: { children: ReactNode }) {
  const { lang, setLang } = useLang();
  const [phase, setPhase] = useState<"show" | "fade" | "done">(seen() ? "done" : "show");
  function choose(l: "fr" | "en") {
    setLang(l);
    setPhase("fade");
    setTimeout(() => { setPhase("done"); try { sessionStorage.setItem(KEY, "1"); } catch { /* ignoré */ } }, 450);
  }
  const btn = "w-full rounded-xl px-4 py-3 text-base font-bold shadow";
  return (
    <>
      {children}
      {phase !== "done" && (
        <div className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-br from-navy to-blue-900 px-6 text-center text-white transition-opacity duration-500 ${phase === "fade" ? "opacity-0" : "opacity-100"}`}>
          <Logo size={150} />
          <h1 className="mt-6 text-xl font-extrabold">Bienvenue · Welcome</h1>
          <p className="mt-6 text-sm text-blue-200">Choisissez votre langue · Choose your language</p>
          <div className="mt-4 w-full max-w-xs space-y-3">
            <button onClick={() => choose("fr")} className={`${btn} ${lang === "fr" ? "bg-volt text-navy" : "bg-white text-navy"}`}>Continuer en français</button>
            <button onClick={() => choose("en")} className={`${btn} ${lang === "en" ? "bg-volt text-navy" : "bg-white text-navy"}`}>Continue in English</button>
          </div>
          <p className="mt-6 text-xs text-blue-200">π</p>
        </div>
      )}
    </>
  );
}
