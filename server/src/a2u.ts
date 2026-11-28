// Envoi App → Utilisateur (A2U) via le SDK serveur officiel « pi-backend ».
// PI_WALLET_SEED n'est lue qu'ici et n'est jamais journalisée.
import { config } from "./config.js";

export interface A2UClient {
  createPayment(p: { amount: number; memo: string; metadata: Record<string, unknown>; uid: string }): Promise<string>;
  getPayment(id: string): Promise<{ network?: string }>;
  submitPayment(id: string): Promise<string>; // renvoie le txid
  completePayment(id: string, txid: string): Promise<unknown>;
  cancelPayment(id: string): Promise<unknown>;
}

let override: A2UClient | null = null;
/** Pour les tests : injecte un faux client. */
export const setA2UClient = (c: A2UClient | null) => { override = c; };

export async function getA2UClient(): Promise<A2UClient> {
  if (override) return override;
  // Import dynamique : le module n'est chargé que si le test de réception est activé.
  const spec = "pi-backend";
  const mod: any = await import(spec);
  // pi-backend (CommonJS) est exporté en « default.default » : on déballe jusqu'à la classe.
  let PiNetwork: any = mod;
  for (let i = 0; i < 3 && typeof PiNetwork !== "function"; i++) PiNetwork = PiNetwork?.default ?? PiNetwork?.PiNetwork;
  if (typeof PiNetwork !== "function") throw new Error("pi-backend: classe PiNetwork introuvable");
  return new PiNetwork(config.piApiKey, config.piWalletSeed) as A2UClient;
}
