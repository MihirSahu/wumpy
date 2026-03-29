import { desc, eq, inArray } from "drizzle-orm";
import type { InferInsertModel, InferSelectModel } from "drizzle-orm";

import type { AppDatabase } from "../client";
import { remoteSessions } from "../schema";

export type RemoteSessionRecord = InferSelectModel<typeof remoteSessions>;
export type NewRemoteSessionRecord = InferInsertModel<typeof remoteSessions>;

export async function insertRemoteSession(
  db: AppDatabase,
  values: NewRemoteSessionRecord,
): Promise<RemoteSessionRecord> {
  db.insert(remoteSessions).values(values).run();
  const session = await findRemoteSessionById(db, values.id);

  if (!session) {
    throw new Error("Failed to load remote session after insert.");
  }

  return session;
}

export async function findLatestRemoteSessionByProjectId(
  db: AppDatabase,
  projectId: string,
): Promise<RemoteSessionRecord | undefined> {
  return db.query.remoteSessions.findFirst({
    where: eq(remoteSessions.projectId, projectId),
    orderBy: desc(remoteSessions.createdAt),
  });
}

export async function findRemoteSessionById(
  db: AppDatabase,
  sessionId: string,
): Promise<RemoteSessionRecord | undefined> {
  return db.query.remoteSessions.findFirst({
    where: eq(remoteSessions.id, sessionId),
  });
}

export async function updateRemoteSession(
  db: AppDatabase,
  sessionId: string,
  values: Partial<NewRemoteSessionRecord>,
): Promise<RemoteSessionRecord> {
  db.update(remoteSessions).set(values).where(eq(remoteSessions.id, sessionId)).run();
  const session = await findRemoteSessionById(db, sessionId);

  if (!session) {
    throw new Error("Failed to load remote session after update.");
  }

  return session;
}

export async function listActiveRemoteSessions(
  db: AppDatabase,
): Promise<RemoteSessionRecord[]> {
  return db
    .select()
    .from(remoteSessions)
    .where(inArray(remoteSessions.status, ["starting", "active"]));
}
