import { api, setToken } from "./api";

declare global {
  interface Window {
    Pi?: any;
  }
}

let initialised = false;
export const hasPi = () => typeof window !== "undefined" && !!window.Pi;

function init() {
  if (!hasPi()) throw new Error("Ouvrez cette application dans Pi Browser pour vous connecter et payer.");
  if (!initialised) {
    // Le mode (Testnet/Mainnet) dépend de l'application enregistrée dans le Pi Developer Portal.
    window.Pi.init({ version: "2.0" });
    initialised = true;
  }
}

/** Connexion Pi : seul l'accessToken part vers le serveur, qui le vérifie auprès de Pi. */
export async function piLogin(): Promise<{ id: string; piUsername: string; admin?: boolean }> {
  init();
  let incompleteId: string | null = null;
  // Connexion : "username" seulement. Le droit "payments" n'est demandé qu'au moment de payer.
  const auth = await window.Pi.authenticate(["username"], (payment: any) => {
    incompleteId = payment?.identifier ?? null;
  });
  const out = await api<{ token: string; adminToken?: string; user: { id: string; piUsername: string } }>("/auth/pi", {
    body: { accessToken: auth.accessToken },
  });
  setToken("customer", out.token);
  if (out.adminToken) setToken("admin", out.adminToken);
  // Paiement interrompu : le serveur le vérifie et le finalise ou l'annule.
  if (incompleteId) await api("/payments/incomplete", { body: { piPaymentId: incompleteId } }).catch(() => undefined);
  return { ...out.user, admin: !!out.adminToken };
}

/** Exécute un paiement Pi : le serveur fixe le montant, approuve, puis vérifie et confirme. */
async function runPayment(prepare: () => Promise<{ paymentId: string; amount: number; memo: string }>): Promise<void> {
  init();
  try {
    // Droit de paiement demandé juste avant le paiement.
    await window.Pi.authenticate(["username", "payments"], (payment: any) => {
      const id = payment?.identifier;
      if (id) api("/payments/incomplete", { body: { piPaymentId: id } }).catch(() => undefined);
    });
  } catch {
    throw new Error("Les paiements Pi ne sont pas activés pour votre compte ou ont été refusés. Autorisez « paiements » puis réessayez.");
  }
  const prep = await prepare();
  await new Promise<void>((resolve, reject) => {
    window.Pi.createPayment(
      { amount: prep.amount, memo: prep.memo, metadata: { paymentId: prep.paymentId } },
      {
        onReadyForServerApproval: (piPaymentId: string) => {
          api("/payments/approve", { body: { paymentId: prep.paymentId, piPaymentId } }).catch((e) => reject(e));
        },
        onReadyForServerCompletion: (piPaymentId: string, txid: string) => {
          api("/payments/complete", { body: { paymentId: prep.paymentId, piPaymentId, txid } })
            .then(() => resolve())
            .catch((e) => reject(e));
        },
        onCancel: () => {
          api("/payments/cancel", { body: { paymentId: prep.paymentId } }).catch(() => undefined);
          reject(new Error("Paiement annulé"));
        },
        onError: (error: Error) => reject(error),
      },
    );
  });
}

/** Paiement d'un devis accepté (acompte, solde ou totalité). */
export const payWithPi = (quoteId: string, kind: "deposit" | "balance" | "full") =>
  runPayment(() => api("/payments/prepare", { body: { quoteId, kind } }));

/** Paiement des frais de demande de devis, avant l'envoi de la demande. */
export const payRequestFee = (requestId: string) =>
  runPayment(() => api("/payments/prepare-request-fee", { body: { requestId } }));

/** Test de réception Testnet : le droit "wallet_address" n'est demandé qu'au clic sur le bouton. */
export async function requestTestnetPayout(): Promise<{ amount: string }> {
  init();
  try {
    await window.Pi.authenticate(["username", "payments", "wallet_address"], () => undefined);
  } catch {
    throw new Error("Autorisation refusée : l'adresse du portefeuille est nécessaire pour recevoir l'envoi de test.");
  }
  return api<{ amount: string }>("/testnet-payout", { method: "POST" });
}
