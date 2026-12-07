import { and, asc, eq, exists, gt, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "../../db";
import { memberships, user, verifiedEntities } from "../../db/schema";

type Filters = { query?: string; status?: "active" | "suspended" | "revoked"; cursor?: string };
const actorMembership = alias(memberships, "directory_actor_membership");

/** Read-only membership directory. The actor must hold an active institute
 * membership for each returned row; do not expose credentials, contact data,
 * other global roles or unsupported permission controls. */
export async function getInstituteMembershipDirectory(
  actorUserId: string, instituteIds: readonly string[], filters: Filters = {},
) {
  if (!instituteIds.length) return { rows: [], nextCursor: null };
  const db = getDb();
  const result = await db.select({
    membershipId: memberships.id,
    name: user.name,
    instituteName: verifiedEntities.name,
    status: memberships.status,
  }).from(memberships)
    .innerJoin(user, eq(user.id, memberships.userId))
    .innerJoin(verifiedEntities, and(
      eq(verifiedEntities.id, memberships.instituteId),
      eq(verifiedEntities.role, "institute"),
    )).where(and(
      eq(memberships.role, "institute"),
      inArray(memberships.instituteId, [...instituteIds]),
      exists(db.select({ id: actorMembership.id }).from(actorMembership).where(and(
        eq(actorMembership.userId, actorUserId),
        eq(actorMembership.role, "institute"),
        eq(actorMembership.status, "active"),
        eq(actorMembership.instituteId, memberships.instituteId),
      ))),
      filters.query ? sql<boolean>`strpos(lower(${user.name}), lower(${filters.query})) > 0` : undefined,
      filters.status ? eq(memberships.status, filters.status) : undefined,
      filters.cursor ? gt(memberships.id, filters.cursor) : undefined,
    )).orderBy(asc(memberships.id)).limit(21);
  const rows = result.slice(0, 20);
  return { rows, nextCursor: result.length > 20 ? rows.at(-1)!.membershipId : null };
}
