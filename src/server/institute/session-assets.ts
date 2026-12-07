import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import { getDb } from "../../db";
import { courses, memberships, privateMediaAssets, supervisionGrants } from "../../db/schema";

type Filters = { courseId?: string; query?: string; status?: "ready" | "withdrawn"; cursor?: string; assetId?: string };

/** Read-only metadata; approved current supervision and active actor membership
 * are enforced in the same statement. No media key, bytes, notes or answers. */
export async function getInstituteSessionAssets(
  actorUserId: string, instituteIds: readonly string[], filters: Filters = {},
) {
  if (!instituteIds.length) return { rows: [], nextCursor: null };
  const rows = await getDb().select({
    assetId: privateMediaAssets.id,
    title: privateMediaAssets.title,
    status: privateMediaAssets.status,
    createdAt: privateMediaAssets.createdAt,
    courseId: courses.id,
    courseTitle: courses.title,
  }).from(privateMediaAssets)
    .innerJoin(courses, eq(courses.id, privateMediaAssets.courseId))
    .innerJoin(supervisionGrants, and(
      eq(supervisionGrants.courseId, courses.id),
      eq(supervisionGrants.ownerType, courses.ownerType),
      eq(supervisionGrants.instituteId, courses.responsibleInstituteId),
      eq(supervisionGrants.status, "approved"),
      inArray(supervisionGrants.instituteId, [...instituteIds]),
    )).where(and(
      sql<boolean>`exists (select 1 from ${memberships}
        where ${memberships.userId} = ${actorUserId}
        and ${memberships.role} = 'institute'
        and ${memberships.status} = 'active'
        and ${memberships.instituteId} = ${supervisionGrants.instituteId})`,
      filters.courseId ? eq(courses.id, filters.courseId) : undefined,
      filters.assetId ? eq(privateMediaAssets.id, filters.assetId) : undefined,
      filters.status ? eq(privateMediaAssets.status, filters.status) : undefined,
      filters.query ? sql<boolean>`strpos(lower(${privateMediaAssets.title}), lower(${filters.query})) > 0` : undefined,
      filters.cursor ? gt(privateMediaAssets.id, filters.cursor) : undefined,
    )).orderBy(asc(privateMediaAssets.id)).limit(21);
  const visible = rows.slice(0, 20);
  return { rows: visible, nextCursor: rows.length > 20 ? visible.at(-1)!.assetId : null };
}
