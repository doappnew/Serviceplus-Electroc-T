import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { ZodError } from "zod";
import { config } from "./config.js";
import { HttpError } from "./auth.js";
import { authRouter } from "./routes/auth.js";
import { publicRouter } from "./routes/public.js";
import { customerRouter } from "./routes/customer.js";
import { paymentsRouter } from "./routes/payments.js";
import { adminRouter } from "./routes/admin.js";
import { testnetRouter } from "./routes/testnet.js";

const app = express();
app.set("trust proxy", 1);
// helmet (CSP, COOP, CORP) peut bloquer le SDK Pi dans le Pi Browser : actif seulement si STRICT_HEADERS=1.
if (config.strictHeaders) {
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "https://sdk.minepi.com"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "https:"],
          connectSrc: ["'self'", "https://api.minepi.com", "https://sdk.minepi.com"],
          frameSrc: ["https://app-cdn.minepi.com", "https://sdk.minepi.com"],
          frameAncestors: ["*"], // Pi Browser intègre l'application
        },
      },
      frameguard: false,
      crossOriginEmbedderPolicy: false,
    }),
  );
}
if (config.clientOrigin) app.use(cors({ origin: config.clientOrigin }));
app.use(express.json({ limit: "200kb" }));

app.get("/health", (_req, res) => res.json({ ok: true }));

app.use("/api/auth", rateLimit({ windowMs: 15 * 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }));
app.use("/api/admin", rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }));
app.use("/api", rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: true, legacyHeaders: false }));
app.use("/api", publicRouter, authRouter, customerRouter, paymentsRouter, testnetRouter, adminRouter);

// Front compilé (validation-key.txt est servi depuis la racine du dossier public)
const here = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(here, "../../client/dist");
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(clientDist, "index.html")));
}

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err instanceof ZodError) return res.status(400).json({ error: "Données invalides", details: err.flatten().fieldErrors });
  console.error("erreur:", (err as Error)?.message);
  res.status(500).json({ error: "Erreur interne" });
});

app.listen(config.port, () => console.log(`SERVICESPLUS ELECTRIC en écoute sur :${config.port}`));
