import { textOf, type ChatMessage } from "./agent";
import { pool } from "./db";
import { RuleError } from "./errors";

const LISTED = 50;
const TITLE_LENGTH = 60;

export type ChatSummary = { id: string; title: string; updatedAt: string };

const withoutConfirmations = (key: string, value: unknown) => (key === "confirmation_id" ? undefined : value);

const missing = () => new RuleError("NOT_FOUND", "That chat does not exist.");

export async function listChats(userId: string): Promise<ChatSummary[]> {
  const { rows } = await pool.query(
    `select id, title, updated_at from chats where user_id = $1 order by updated_at desc limit ${LISTED}`,
    [userId],
  );
  return rows.map((row) => ({ id: row.id, title: row.title, updatedAt: row.updated_at.toISOString() }));
}

export async function getChat(userId: string, id: string) {
  const { rows } = await pool.query("select id, messages from chats where id = $1 and user_id = $2", [id, userId]);
  if (!rows[0]) throw missing();
  return rows[0] as { id: string; messages: ChatMessage[] };
}

export async function saveChat(userId: string, id: string, messages: ChatMessage[]): Promise<ChatSummary> {
  const opening = messages.find((message) => message.role === "user");
  const title = (opening && textOf(opening).trim().slice(0, TITLE_LENGTH)) || "Order from the cart";
  const { rows } = await pool.query(
    `insert into chats (id, user_id, title, messages) values ($1, $2, $3, $4)
     on conflict (id) do update set messages = excluded.messages, updated_at = now()
     where chats.user_id = excluded.user_id
     returning id, title, updated_at`,
    [id, userId, title, JSON.stringify(messages, withoutConfirmations)],
  );
  if (!rows[0]) throw missing();
  return { id, title: rows[0].title, updatedAt: rows[0].updated_at.toISOString() };
}

export async function deleteChat(userId: string, id: string) {
  const { rowCount } = await pool.query("delete from chats where id = $1 and user_id = $2", [id, userId]);
  if (!rowCount) throw missing();
  return { deleted: id };
}
