import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "../db.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const sql = fs.readFileSync(path.resolve(here, "../../../database/schema.sql"), "utf8");
await pool.query(sql);
console.log("Schéma appliqué.");
await pool.end();
