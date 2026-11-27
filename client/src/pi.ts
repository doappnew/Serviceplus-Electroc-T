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
export async function piLogin(): Promise<{ id: string; piUsername: string }> {
  init();
  let incompleteId: string | null = null;
  const auth = await window.Pi.authenticate(["username", "payments"], (payment: any) => {
    incompleteId = payment?.identifier ?? null;
  });
  const out = await api<{ token: string; user: { id: string; piUsername: string } }>("/auth/pi", {
    body: { accessToken: auth.accessToken },
  });
  setToken("customer", out.token);
  // Paiement interrompu : le serveur le vérifie et le finalise ou l'annule.
  if (incompleteId) await api("/payments/incomplete", { body: { piPaymentId: incompleteId } }).catch(() => undefined);
  return out.user;
}

/** Paiement Pi : le serveur fixe le montant, approuve, puis vérifie et confirme. */
export async function payWithPi(quoteId: string, kind: "deposit" | "balance" | "full"): Promise<void> {
  init();
  const prep = await api<{ paymentId: string; amount: number; memo: string }>("/payments/prepare", { body: { quoteId, kind } });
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
