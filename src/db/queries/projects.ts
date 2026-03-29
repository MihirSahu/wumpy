import { and, eq, ne } from "drizzle-orm";
import type { InferInsertModel, InferSelectModel } from "drizzle-orm";

import type { AppDatabase } from "../client";
import { projects } from "../schema";

export type ProjectRecord = InferSelectModel<typeof projects>;
export type NewProjectRecord = InferInsertModel<typeof projects>;

export async function findProjectByChannelId(
  db: AppDatabase,
  discordChannelId: string,
): Promise<ProjectRecord | undefined> {
  return db.query.projects.findFirst({
    where: eq(projects.discordChannelId, discordChannelId),
  });
}

export async function insertProject(
  db: AppDatabase,
  values: NewProjectRecord,
): Promise<ProjectRecord> {
  db.insert(projects).values(values).run();
  const project = await findProjectByChannelId(db, values.discordChannelId);

  if (!project) {
    throw new Error("Failed to load project after insert.");
  }

  return project;
}

export async function updateProject(
  db: AppDatabase,
  projectId: string,
  values: Partial<NewProjectRecord>,
): Promise<ProjectRecord> {
  db.update(projects).set(values).where(eq(projects.id, projectId)).run();
  const project = await findProjectById(db, projectId);

  if (!project) {
    throw new Error("Failed to load project after update.");
  }

  return project;
}

export async function findProjectById(
  db: AppDatabase,
  projectId: string,
): Promise<ProjectRecord | undefined> {
  return db.query.projects.findFirst({
    where: eq(projects.id, projectId),
  });
}

export async function isSlugTaken(
  db: AppDatabase,
  slug: string,
  excludeProjectId?: string,
): Promise<boolean> {
  const existing = await db.query.projects.findFirst({
    where: excludeProjectId
      ? and(eq(projects.slug, slug), ne(projects.id, excludeProjectId))
      : eq(projects.slug, slug),
  });

  return existing !== undefined;
}

export async function listRemoteActiveProjects(
  db: AppDatabase,
): Promise<ProjectRecord[]> {
  return db.select().from(projects).where(eq(projects.status, "remote_active"));
}
