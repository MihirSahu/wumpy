import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const projects = sqliteTable("projects", {
  id: text("id").primaryKey(),
  discordGuildId: text("discord_guild_id").notNull(),
  discordChannelId: text("discord_channel_id").notNull().unique(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  summary: text("summary").notNull(),
  localPath: text("local_path").notNull().unique(),
  isInitialized: integer("is_initialized", { mode: "boolean" })
    .notNull()
    .default(false),
  status: text("status").notNull(),
  githubRepoName: text("github_repo_name"),
  githubRepoUrl: text("github_repo_url"),
  isPrivateRepo: integer("is_private_repo", { mode: "boolean" })
    .notNull()
    .default(true),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});
