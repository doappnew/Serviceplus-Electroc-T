import { q1, withTx } from "./db.js";
import { config } from "./config.js";
import { notify } from "./notify.js";
import { payoutAmount, type PayoutContext } from "./testnet-rules.js";

export const CLOSED_KEY = "testnet_closed";
export const NOTICE_TITLE = "Tests Testnet";
export const NOTICE_BODY =
  "Deux tests Testnet : (1) facultatif, payez un petit montant d'essai ; (2) cinq pionniers peuvent recevoir un petit envoi de test. Ouvrez Compte pour y participer. Aucun Pi réel n'est utilisé.";

export async function testsClosed(): Promise<boolean> {
  return !!(await q1("SELECT 1 FROM company_settings WHERE key=$1 AND value='1'", [CLOSED_KEY]));
}

export async function servedCount(excludeUserId?: string): Promise<number> {
  const r = await q1("SELECT COUNT(*)::int AS n FROM testnet_payouts WHERE status<>'failed' AND ($1::uuid IS NULL OR customer_id<>$1)", [excludeUserId ?? null]);
  return r!.n;
}

export async function payoutContext(userId: string): Promise<PayoutContext & { servedTotal: number }> {
  const own = await q1("SELECT status FROM testnet_payouts WHERE customer_id=$1", [userId]);
  return {
    enabled: config.testnetPayout,
    hasApiKey: !!config.piApiKey,
    hasWalletSeed: !!config.piWalletSeed,
    closed: await testsClosed(),
    ownStatus: own?.status ?? null,
    servedOthers: await servedCount(userId),
    servedTotal: await servedCount(),
  };
}

/** Notification unique par compte, à la première connexion (aucune si les tests sont clos). */
export async function notifyTestnetOnce(userId: string): Promise<void> {
  try {
    if (await testsClosed()) return;
    await withTx(async (c) => {
      await c.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`testnet-notice-${userId}`]);
      const done = await c.query("SELECT 1 FROM notifications WHERE user_id=$1 AND title=$2", [userId, NOTICE_TITLE]);
      if (!done.rowCount) await notify(userId, NOTICE_TITLE, NOTICE_BODY, c);
    });
  } catch {
    /* une notification manquée ne doit jamais bloquer la connexion */
  }
}

export { payoutAmount };
