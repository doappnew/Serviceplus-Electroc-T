import { config } from "./config.js";

export class PiApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    msg: string,
  ) {
    super(msg);
  }
}

export interface PiPayment {
  identifier: string;
  user_uid: string;
  amount: number;
  memo: string;
  metadata: Record<string, unknown> | null;
  to_address: string;
  status: {
    developer_approved: boolean;
    transaction_verified: boolean;
    developer_completed: boolean;
    cancelled: boolean;
    user_cancelled: boolean;
  };
  transaction: { txid: string; verified: boolean; _link?: string } | null;
}

async function piFetch(path: string, init: RequestInit, auth: string): Promise<any> {
  let res: Response;
  try {
    res = await fetch(`${config.piApiBase}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", Authorization: auth, ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    console.error(`pi: API Pi ${init.method ?? "GET"} ${path.split("?")[0]} réseau indisponible`);
    throw new PiApiError(502, "network", "API Pi injoignable");
  }
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    /* corps non JSON */
  }
  if (!res.ok) {
    // On journalise le statut et le code d'erreur, jamais les clés ni les jetons.
    const code = body?.error ?? body?.error_message ?? "unknown";
    console.error(`pi: API Pi ${init.method ?? "GET"} ${path.split("?")[0]} ${res.status} ${code}`);
    throw new PiApiError(res.status, String(code), `Erreur API Pi (${res.status})`);
  }
  return body;
}

/** Vérifie un accessToken côté serveur : renvoie l'identité Pi réelle. */
export async function verifyPiAccessToken(accessToken: string): Promise<{ uid: string; username: string }> {
  const me = await piFetch("/me", { method: "GET" }, `Bearer ${accessToken}`);
  if (!me?.uid || !me?.username) throw new PiApiError(401, "invalid_me", "Identité Pi introuvable");
  return { uid: String(me.uid), username: String(me.username) };
}

function keyAuth(): string {
  if (!config.piApiKey) throw new PiApiError(500, "missing_api_key", "PI_API_KEY non configurée");
  return `Key ${config.piApiKey}`;
}

export const getPiPayment = (id: string): Promise<PiPayment> =>
  piFetch(`/payments/${encodeURIComponent(id)}`, { method: "GET" }, keyAuth());

export const approvePiPayment = (id: string): Promise<PiPayment> =>
  piFetch(`/payments/${encodeURIComponent(id)}/approve`, { method: "POST", body: "{}" }, keyAuth());

export const completePiPayment = (id: string, txid: string): Promise<PiPayment> =>
  piFetch(
    `/payments/${encodeURIComponent(id)}/complete`,
    { method: "POST", body: JSON.stringify({ txid }) },
    keyAuth(),
  );

export const cancelPiPayment = (id: string): Promise<PiPayment> =>
  piFetch(`/payments/${encodeURIComponent(id)}/cancel`, { method: "POST", body: "{}" }, keyAuth());
