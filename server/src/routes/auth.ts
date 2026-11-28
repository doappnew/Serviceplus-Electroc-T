import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { q, q1 } from "../db.js";
import { HttpError, requireCustomer, signToken } from "../auth.js";
import { PiApiError, verifyPiAccessToken } from "../pi.js";
import { notifyTestnetOnce } from "../testnet.js";

export const authRouter = Router();

// Connexion Pi : seul l'accessToken est envoyé ; l'identité est vérifiée auprès de Pi.
authRouter.post("/auth/pi", async (req, res) => {
  const { accessToken } = z.object({ accessToken: z.string().min(10) }).parse(req.body);
  let me;
  try {
    me = await verifyPiAccessToken(accessToken);
  } catch (e) {
    if (e instanceof PiApiError) throw new HttpError(401, "Vérification Pi impossible");
    throw e;
  }
  const user = await q1(
    `INSERT INTO users (pi_uid, pi_username) VALUES ($1,$2)
     ON CONFLICT (pi_uid) DO UPDATE SET pi_username=EXCLUDED.pi_username
     RETURNING id, pi_username`,
    [me.uid, me.username],
  );
  await q("INSERT INTO customer_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING", [user.id]);
  await notifyTestnetOnce(user.id);
  res.json({ token: signToken({ id: user.id, role: "customer" }), user: { id: user.id, piUsername: user.pi_username } });
});

authRouter.post("/auth/admin", async (req, res) => {
  const { email, password } = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
  const admin = await q1("SELECT * FROM admin_users WHERE email=$1", [email.toLowerCase()]);
  const ok = admin && (await bcrypt.compare(password, admin.password_hash));
  if (!ok) throw new HttpError(401, "Identifiants incorrects");
  res.json({ token: signToken({ id: admin.id, role: "admin" }), admin: { id: admin.id, fullName: admin.full_name } });
});

authRouter.get("/me", requireCustomer, async (req, res) => {
  const me = await q1(
    `SELECT u.id, u.pi_username, p.full_name, p.phone, p.city, p.district, p.address
       FROM users u LEFT JOIN customer_profiles p ON p.user_id=u.id WHERE u.id=$1`,
    [req.auth!.id],
  );
  res.json(me);
});

authRouter.put("/me", requireCustomer, async (req, res) => {
  const b = z
    .object({
      fullName: z.string().max(120),
      phone: z.string().max(30),
      city: z.string().max(80),
      district: z.string().max(80),
      address: z.string().max(200),
    })
    .parse(req.body);
  await q(
    `INSERT INTO customer_profiles (user_id,full_name,phone,city,district,address) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (user_id) DO UPDATE SET full_name=$2, phone=$3, city=$4, district=$5, address=$6, updated_at=now()`,
    [req.auth!.id, b.fullName, b.phone, b.city, b.district, b.address],
  );
  res.json({ ok: true });
});
