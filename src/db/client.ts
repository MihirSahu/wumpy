import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";

import * as schema from "./schema";

export type AppDatabase = BetterSQLite3Database<typeof schema>;

export function createDatabase(databasePath: string): {
  sqlite: Database.Database;
  db: AppDatabase;
} {
  const sqlite = new Database(databasePath);
  sqlite.pragma("journal_mode = WAL");

  return {
    sqlite,
    db: drizzle(sqlite, { schema }),
  };
}
