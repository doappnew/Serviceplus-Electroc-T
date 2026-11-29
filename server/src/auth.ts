import jwt from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import { config } from "./config.js";
import { q1 } from "./db.js";

export interface AuthInfo {
  id: string;
  role: "customer" | "admin";
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthInfo;
    }
  }
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function signToken(info: AuthInfo): string {
  return jwt.sign(info, config.jwtSecret, { expiresIn: "7d" });
}

/** Lien de téléchargement signé, valable 2 minutes, lié à une facture et à un document précis. */
export function signFileToken(inv: string, mode: string, uid: string, role: "customer" | "admin"): string {
  return jwt.sign({ purpose: "file", inv, mode, uid, role }, config.jwtSecret, { expiresIn: "2m" });
}
export function readFileToken(t: string, inv: string, mode: string): AuthInfo | null {
  try {
    const p = jwt.verify(t, config.jwtSecret) as { purpose?: string; inv?: string; mode?: string; uid?: string; role?: string };
    if (p.purpose === "file" && p.inv === inv && p.mode === mode && p.uid) return { id: p.uid, role: p.role === "admin" ? "admin" : "customer" };
  } catch {
    /* lien invalide ou expiré */
  }
  return null;
}

function readToken(req: Request): AuthInfo | null {
  const h = req.headers.authorization;
  if (!h?.startsWith("Bearer ")) return null;
  try {
    const p = jwt.verify(h.slice(7), config.jwtSecret) as AuthInfo;
    if (p && typeof p.id === "string" && p.id) return { id: p.id, role: "customer" };
  } catch {
    /* jeton invalide ou expiré */
  }
  return null;
}

/** Client connecté via Pi (l'existence est revérifiée en base à chaque appel). */
export async function requireCustomer(req: Request, _res: Response, next: NextFunction) {
  const a = readToken(req);
  if (!a) throw new HttpError(401, "Connexion requise");
  if (!(await q1("SELECT 1 FROM users WHERE id=$1", [a.id]))) throw new HttpError(401, "Compte introuvable");
  req.auth = { id: a.id, role: "customer" };
  next();
}

/** Administrateur : connecté PUIS rôle « admin » relu en base à chaque appel (jamais lu depuis le navigateur). */
export async function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  const a = readToken(req);
  if (!a) throw new HttpError(401, "Connexion requise");
  const u = await q1("SELECT role FROM users WHERE id=$1", [a.id]);
  if (!u) throw new HttpError(401, "Compte introuvable");
  if (u.role !== "admin") throw new HttpError(403, "Accès administrateur requis");
  req.auth = { id: a.id, role: "admin" };
  next();
}

/** Client OU administrateur (ex. téléchargement de fichiers) : le rôle vient de la base. */
export async function requireAny(req: Request, _res: Response, next: NextFunction) {
  const a = readToken(req);
  if (!a) throw new HttpError(401, "Connexion requise");
  const u = await q1("SELECT role FROM users WHERE id=$1", [a.id]);
  if (!u) throw new HttpError(401, "Compte introuvable");
  req.auth = { id: a.id, role: u.role === "admin" ? "admin" : "customer" };
  next();
}
