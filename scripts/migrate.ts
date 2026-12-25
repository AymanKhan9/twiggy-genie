import { readFileSync } from "node:fs";
import { getMigrations } from "better-auth/db/migration";
import { saveProfile } from "../src/lib/accounts";
import { auth } from "../src/lib/auth";
import { pool } from "../src/lib/db";
import { personas } from "../src/lib/personas";

const DEMO_PASSWORD = "twiggy-demo-2026";

const { runMigrations } = await getMigrations(auth.options);
await runMigrations();
await pool.query(readFileSync(new URL("../src/lib/schema.sql", import.meta.url), "utf8"));

for (const [key, persona] of Object.entries(personas)) {
  const email = `${key}@demo.twiggy.example`;
  const existing = await pool.query('select id from "user" where email = $1', [email]);
  const userId =
    existing.rows[0]?.id ??
    (await auth.api.signUpEmail({ body: { name: persona.name, email, password: DEMO_PASSWORD } })).user.id;
  await saveProfile(userId, persona);
}
await pool.end();
console.log("Database is ready.");
