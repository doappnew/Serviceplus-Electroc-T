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
  return jwt.sign(info, config.jwtSecret, { expiresIn: info.role === "admin" ? "8h" : "7d" });
}

function readToken(req: Request): AuthInfo | null {
  const h = req.headers.authorization;
  if (!h?.startsWith("Bearer ")) return null;
  try {
    const p = jwt.verify(h.slice(7), config.jwtSecret) as AuthInfo;
    if (p && (p.role === "customer" || p.role === "admin") && p.id) return { id: p.id, role: p.role };
  } catch {
    /* jeton invalide ou expiré */
  }
  return null;
}

/** Client connecté via Pi (l'existence est revérifiée en base à chaque appel). */
export async function requireCustomer(req: Request, _res: Response, next: NextFunction) {
  const a = readToken(req);
  if (!a || a.role !== "customer") throw new HttpError(401, "Connexion requise");
  if (!(await q1("SELECT 1 FROM users WHERE id=$1", [a.id]))) throw new HttpError(401, "Compte introuvable");
  req.auth = a;
  next();
}

/** Administrateur : le rôle est relu en base à chaque appel. */
export async function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  const a = readToken(req);
  if (!a || a.role !== "admin") throw new HttpError(401, "Accès administrateur requis");
  if (!(await q1("SELECT 1 FROM admin_users WHERE id=$1", [a.id]))) throw new HttpError(403, "Accès refusé");
  req.auth = a;
  next();
}

/** Client OU administrateur (ex. téléchargement de fichiers). */
export async function requireAny(req: Request, res: Response, next: NextFunction) {
  const a = readToken(req);
  if (!a) throw new HttpError(401, "Connexion requise");
  return a.role === "admin" ? requireAdmin(req, res, next) : requireCustomer(req, res, next);
}
