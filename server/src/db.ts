import fs from "node:fs/promises";
import path from "node:path";
import initSqlJs, { type Database } from "sql.js";
import { seedDatabase } from "./data/seed.js";

let dbPromise: Promise<Database> | undefined;

const FORBIDDEN_SQL = /\b(insert|update|delete|drop|alter|create|replace|pragma|attach|detach|vacuum|reindex)\b/i;

async function createDatabase(): Promise<Database> {
  const SQL = await initSqlJs({
    locateFile: (file) =>
      path.join(process.cwd(), "node_modules", "sql.js", "dist", file)
  });
  const db = new SQL.Database();
  const schema = await fs.readFile(
    path.join(process.cwd(), "server", "src", "data", "schema.sql"),
    "utf8"
  );
  db.run(schema);
  seedDatabase(db);
  return db;
}

export function getDb(): Promise<Database> {
  dbPromise ??= createDatabase();
  return dbPromise;
}

export async function queryRows<T extends object>(
  sql: string,
  params: Record<string, string | number | null> = {}
): Promise<T[]> {
  const trimmed = sql.trim();
  if (!/^(select|with)\b/i.test(trimmed) || FORBIDDEN_SQL.test(trimmed)) {
    throw new Error("Only read-only SELECT statements are allowed.");
  }

  const db = await getDb();
  const statement = db.prepare(trimmed);
  const rows: T[] = [];

  try {
    statement.bind(params);
    while (statement.step()) {
      rows.push(statement.getAsObject() as T);
    }
  } finally {
    statement.free();
  }

  return rows;
}

export async function runSql(
  sql: string,
  params: Record<string, string | number | null> = {}
): Promise<void> {
  const db = await getDb();
  const statement = db.prepare(sql.trim());

  try {
    statement.run(params);
  } finally {
    statement.free();
  }
}
