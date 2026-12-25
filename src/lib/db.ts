import { attachDatabasePool } from "@vercel/functions";
import { Pool, type PoolClient } from "pg";

const shared = globalThis as unknown as { twiggyPool?: Pool };

function createPool() {
  const created = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
    connectionTimeoutMillis: 10_000,
    query_timeout: 10_000,
    idleTimeoutMillis: 5_000,
    keepAlive: true,
  });
  created.on("error", (error) => console.warn(`Idle database connection dropped: ${error.message}`));
  attachDatabasePool(created);
  return created;
}

export const pool = (shared.twiggyPool ??= createPool());

export async function transaction<T>(work: (tx: PoolClient) => Promise<T>): Promise<T> {
  const tx = await pool.connect();
  let broken = false;
  try {
    await tx.query("begin");
    const result = await work(tx);
    await tx.query("commit");
    return result;
  } catch (error) {
    await tx.query("rollback").catch(() => {
      broken = true;
    });
    throw error;
  } finally {
    tx.release(broken);
  }
}
