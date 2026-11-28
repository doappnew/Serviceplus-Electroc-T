import "dotenv/config";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variable d'environnement manquante : ${name}`);
  return v;
}

export const config = {
  port: Number(process.env.PORT ?? 3000),
  isProd: process.env.NODE_ENV === "production",
  databaseUrl: required("DATABASE_URL"),
  databaseSsl: process.env.DATABASE_SSL !== "false",
  jwtSecret: (() => {
    const s = required("JWT_SECRET");
    if (s.length < 32) throw new Error("JWT_SECRET doit contenir au moins 32 caractères");
    return s;
  })(),
  strictHeaders: process.env.STRICT_HEADERS === "1",
  // Plafond d'un paiement U2A pendant la phase de test (en Pi). Vide = pas de plafond.
  piMaxPayment: process.env.PI_MAX_PAYMENT?.trim() || "",
  // Test de réception A2U (Testnet) : fermé tant que TESTNET_PAYOUT != "1".
  testnetPayout: process.env.TESTNET_PAYOUT === "1",
  testnetPayoutAmount: process.env.TESTNET_PAYOUT_AMOUNT?.trim() || "0.1",
  piWalletSeed: process.env.PI_WALLET_SEED ?? "", // secret : variable Render uniquement, jamais journalisée
  // Frais de demande de devis en Pi (0 = désactivé). Payés avant l'envoi de la demande.
  requestFeePi: process.env.REQUEST_FEE_PI?.trim() || "0.5",
  // Noms d'utilisateur Pi (séparés par des virgules) reconnus comme administrateurs : accès direct à l'espace admin.
  adminPiUsernames: (process.env.ADMIN_PI_USERNAMES ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean),
  piApiKey: process.env.PI_API_KEY ?? "",
  piApiBase: process.env.PI_API_BASE ?? "https://api.minepi.com/v2",
  uploadDir: process.env.UPLOAD_DIR ?? "./uploads",
  clientOrigin: process.env.CLIENT_ORIGIN ?? "",
};
