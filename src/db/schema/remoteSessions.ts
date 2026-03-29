import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { projects } from "./projects";

export const remoteSessions = sqliteTable("remote_sessions", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  status: text("status").notNull(),
  processPid: integer("process_pid"),
  connectionUrl: text("connection_url"),
  startedAt: text("started_at").notNull(),
  endedAt: text("ended_at"),
  createdAt: text("created_at").notNull(),
});
