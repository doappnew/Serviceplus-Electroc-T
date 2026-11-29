export type Role = "customer" | "admin";
const KEY: Record<Role, string> = { customer: "spe_token", admin: "spe_token" };

export const getToken = (role: Role) => {
  try { return localStorage.getItem(KEY[role]); } catch { return null; }
};
export const setToken = (role: Role, t: string | null) => {
  try { t ? localStorage.setItem(KEY[role], t) : localStorage.removeItem(KEY[role]); } catch { /* stockage indisponible */ }
};

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function raw(path: string, init: RequestInit, role: Role): Promise<Response> {
  const headers = new Headers(init.headers);
  const t = getToken(role);
  if (t) headers.set("Authorization", `Bearer ${t}`);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const res = await fetch(`/api${path}`, { ...init, headers });
  if (!res.ok) {
    let msg = "Une erreur est survenue";
    try { msg = (await res.json()).error ?? msg; } catch { /* corps vide */ }
    if (res.status === 401) setToken(role, null);
    throw new ApiError(res.status, msg);
  }
  return res;
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; role?: Role } = {}): Promise<T> {
  const body = opts.body instanceof FormData ? opts.body : opts.body !== undefined ? JSON.stringify(opts.body) : undefined;
  const res = await raw(path, { method: opts.method ?? (body ? "POST" : "GET"), body }, opts.role ?? "customer");
  return res.json();
}

/** Facture / reçu PDF : le serveur donne un lien temporaire, le navigateur le télécharge directement (fonctionne dans Pi Browser). */
export async function downloadInvoice(id: string, kind: "pdf" | "receipt", role: Role = "customer") {
  const { url } = await api<{ url: string }>(`/invoices/${id}/link`, { body: { kind }, role });
  window.location.assign(url);
}

/** Télécharge un fichier protégé (PDF, image) avec le jeton, puis l'ouvre. */
export async function openFile(path: string, role: Role = "customer", download?: string) {
  const res = await raw(path, {}, role);
  const url = URL.createObjectURL(await res.blob());
  if (download) {
    const a = document.createElement("a");
    a.href = url; a.download = download; a.click();
  } else window.open(url, "_blank");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function blobUrl(path: string, role: Role = "customer"): Promise<string> {
  return URL.createObjectURL(await (await raw(path, {}, role)).blob());
}
