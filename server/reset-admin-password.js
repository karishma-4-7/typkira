import "./env.js";
import { randomBytes } from "node:crypto";
import { db } from "./db.js";
import { hashPassword } from "./security.js";

const email = (process.argv[2] || "").trim().toLowerCase();
const primaryEmail = (process.env.PRIMARY_ADMIN_EMAIL || "").trim().toLowerCase();
const secondaryEmail = (process.env.SECONDARY_ADMIN_EMAIL || "").trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Usage: npm run admin:reset-password -- admin@example.com");
  process.exit(1);
}

const user = db.prepare("SELECT id, email, role, status FROM users WHERE email = ?").get(email);
const configuredRole = email === primaryEmail ? "super_admin" : email === secondaryEmail ? "admin" : "user";
if (!user || user.status !== "active" || (user.role !== "super_admin" && configuredRole === "user")) {
  console.error("An active administrator account was not found. A configured primary or secondary administrator email is also eligible.");
  process.exit(1);
}

const password = randomBytes(24).toString("base64url");
const { salt, hash } = await hashPassword(password);
const reset = db.transaction(() => {
  const nextRole = configuredRole === "user" ? user.role : configuredRole;
  db.prepare("UPDATE users SET password_salt = ?, password_hash = ?, role = ? WHERE id = ?").run(salt, hash, nextRole, user.id);
  if (nextRole === "super_admin") {
    const previousOwners = db.prepare("SELECT id FROM users WHERE role = 'super_admin' AND id <> ?").all(user.id);
    db.prepare("UPDATE users SET role = 'user' WHERE role = 'super_admin' AND id <> ?").run(user.id);
    const removePreviousSession = db.prepare("DELETE FROM auth_sessions WHERE user_id = ?");
    const transferAudit = db.prepare(`INSERT INTO audit_log (id, actor_id, action, entity_type, entity_id, details, created_at)
      VALUES (?, ?, 'admin.primary_owner_transferred', 'user', ?, '{}', ?)`);
    for (const previousOwner of previousOwners) {
      removePreviousSession.run(previousOwner.id);
      transferAudit.run(randomBytes(16).toString("hex"), user.id, previousOwner.id, new Date().toISOString());
    }
  }
  db.prepare("DELETE FROM auth_sessions WHERE user_id = ?").run(user.id);
  db.prepare(`INSERT INTO audit_log (id, actor_id, action, entity_type, entity_id, details, created_at)
    VALUES (?, ?, 'admin.password_reset', 'user', ?, '{}', ?)`)
    .run(randomBytes(16).toString("hex"), user.id, user.id, new Date().toISOString());
});
reset();

console.log("Administrator password reset. Save this generated password now; it cannot be recovered.");
console.log("Administrator sign-in still requires the email security code.");
console.log(`Email: ${user.email}`);
console.log(`Password: ${password}`);
db.close();
