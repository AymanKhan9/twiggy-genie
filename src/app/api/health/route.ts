import { pool } from "@/lib/db";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  await pool.query("select 1");
  return { ok: true };
});
