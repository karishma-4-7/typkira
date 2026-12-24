import "./env.js";
import { randomBytes } from "node:crypto";
import { db } from "./db.js";
import { hashPassword, randomId } from "./security.js";

const email = (process.argv[2] || "").trim().toLowerCase();
const displayName = (process.argv[3] || "Site Administrator").trim().slice(0, 60);

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Usage: npm run admin:create -- admin@example.com \"Site Administrator\"");
  process.exit(1);
}

if (db.prepare("SELECT 1 FROM users WHERE role = 'super_admin' LIMIT 1").get()) {
  console.error("A super administrator already exists. Use the account page to change its password.");
  process.exit(1);
}

if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) {
  console.error("An account with this email already exists.");
  process.exit(1);
}

const password = randomBytes(24).toString("base64url");
const { salt, hash } = await hashPassword(password);
const id = randomId();
db.prepare(`INSERT INTO users (id, email, display_name, password_salt, password_hash, role, status, created_at)
  VALUES (?, ?, ?, ?, ?, 'super_admin', 'active', ?)`)
  .run(id, email, displayName || "Site Administrator", salt, hash, new Date().toISOString());

console.log("Super administrator created. Save this generated password now; it cannot be recovered.");
console.log(`Email: ${email}`);
console.log(`Password: ${password}`);
db.close();
