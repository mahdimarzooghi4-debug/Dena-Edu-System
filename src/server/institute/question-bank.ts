import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../db";
import {
  assessmentExamQuestions, assessmentQuestionBankQuestions, assessmentQuestionBanks, auditLogs,
  courses, memberships,
  privateMediaAssets, supervisionGrants, verifiedEntities,
} from "../../db/schema";
import { auditLogRecord } from "../admin/audit";
import { getInstituteScopes } from "./scopes";

const controlChars = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u;
const option = z.string().trim().min(1).max(160)
  .refine((value) => !controlChars.test(value));
export const instituteQuestionInput = z.object({
  courseId: z.uuid(),
  lessonAssetId: z.uuid(),
  prompt: z.string().trim().min(10).max(500)
    .refine((value) => !controlChars.test(value)),
  options: z.tuple([option, option, option, option]).refine((values) =>
    new Set(values.map((value) => value.toLocaleLowerCase())).size === 4,
  ),
  correctOption: z.number().int().min(0).max(3),
}).strict();
export type InstituteQuestionInput = z.infer<typeof instituteQuestionInput>;

export class InstituteQuestionBankError extends Error {
  constructor(readonly kind: "scope_unavailable" | "lesson_unavailable" | "question_in_use") {
    super(kind);
  }
}

const questionPageSize = 100;

export async function getInstituteQuestionBank(userId: string, search?: string,
  filters: { courseId?: string; lessonId?: string } = {}, page?: { before?: string }) {
  const scopes = await getInstituteScopes(userId);
  if (!scopes.length) return { questions: [], courses: [], next: null };
  const db = getDb();
  const cleanSearch = search?.trim().slice(0, 120);
  const questionFields = {
      id: assessmentQuestionBankQuestions.id,
      prompt: assessmentQuestionBankQuestions.prompt,
      option0: assessmentQuestionBankQuestions.option0,
      option1: assessmentQuestionBankQuestions.option1,
      option2: assessmentQuestionBankQuestions.option2,
      option3: assessmentQuestionBankQuestions.option3,
      correctOption: assessmentQuestionBankQuestions.correctOption,
      createdAt: assessmentQuestionBankQuestions.createdAt,
      instituteId: assessmentQuestionBankQuestions.ownerId,
      courseId: courses.id,
      courseTitle: courses.title,
      lessonAssetId: privateMediaAssets.id,
      lessonTitle: privateMediaAssets.title,
    };
  const bankMatches = and(
    eq(assessmentQuestionBanks.id, assessmentQuestionBankQuestions.bankId),
    eq(assessmentQuestionBanks.ownerType, "institute"),
    eq(assessmentQuestionBanks.ownerId, assessmentQuestionBankQuestions.ownerId),
  );
  const courseMatches = and(
    eq(courses.id, assessmentQuestionBankQuestions.courseId),
    eq(courses.responsibleInstituteId, assessmentQuestionBankQuestions.ownerId),
  );
  const lessonMatches = and(
    eq(privateMediaAssets.id, assessmentQuestionBankQuestions.lessonAssetId),
    eq(privateMediaAssets.courseId, courses.id),
  );
  const scopeFilter = and(
        eq(assessmentQuestionBankQuestions.ownerType, "institute"),
        inArray(assessmentQuestionBankQuestions.ownerId, scopes.map((scope) => scope.id)),
        filters.courseId ? eq(assessmentQuestionBankQuestions.courseId, filters.courseId) : undefined,
        filters.lessonId ? eq(assessmentQuestionBankQuestions.lessonAssetId, filters.lessonId) : undefined,
        cleanSearch ? sql<boolean>`strpos(lower(${assessmentQuestionBankQuestions.prompt}), lower(${cleanSearch})) > 0` : undefined,
        sql<boolean>`exists (select 1 from ${memberships}
          where ${memberships.userId} = ${userId} and ${memberships.role} = 'institute'
            and ${memberships.status} = 'active'
            and ${memberships.instituteId} = ${assessmentQuestionBankQuestions.ownerId})`,
  );
  // Use the database timestamp rather than a JS Date to preserve microseconds.
  // An absent, foreign, or different-filter cursor yields the same empty page.
  const anchor = page?.before ? db.select({ id: questionFields.id, createdAt: questionFields.createdAt })
    .from(assessmentQuestionBankQuestions)
    .innerJoin(assessmentQuestionBanks, bankMatches)
    .innerJoin(courses, courseMatches)
    .innerJoin(privateMediaAssets, lessonMatches)
    .where(and(scopeFilter, eq(assessmentQuestionBankQuestions.id, page.before)))
    .limit(1).as("question_bank_anchor") : null;
  const [questionRows, courseLessonRows] = await Promise.all([
    db.select(questionFields).from(assessmentQuestionBankQuestions)
      .innerJoin(assessmentQuestionBanks, bankMatches)
      .innerJoin(courses, courseMatches)
      .innerJoin(privateMediaAssets, lessonMatches)
      .where(and(scopeFilter,
        anchor ? sql<boolean>`(${assessmentQuestionBankQuestions.createdAt}, ${assessmentQuestionBankQuestions.id})
          < (select ${anchor.createdAt}, ${anchor.id} from ${anchor})` : undefined,
      )).orderBy(desc(assessmentQuestionBankQuestions.createdAt),
      desc(assessmentQuestionBankQuestions.id)).limit(questionPageSize + (page ? 1 : 0)),
    db.select({
      courseId: courses.id,
      courseTitle: courses.title,
      lessonAssetId: privateMediaAssets.id,
      lessonTitle: privateMediaAssets.title,
    }).from(courses).innerJoin(supervisionGrants, and(
      eq(supervisionGrants.courseId, courses.id),
      eq(supervisionGrants.providerId, courses.providerId),
      eq(supervisionGrants.instituteId, courses.responsibleInstituteId),
      eq(supervisionGrants.status, "approved"),
    )).innerJoin(privateMediaAssets, and(
      eq(privateMediaAssets.courseId, courses.id),
      eq(privateMediaAssets.status, "ready"),
    )).where(inArray(courses.responsibleInstituteId, scopes.map((scope) => scope.id)))
      .orderBy(courses.title, privateMediaAssets.createdAt)
      .limit(500),
  ]);
  const lessonMap = new Map<string, {
    id: string; title: string; lessons: Array<{ id: string; title: string }>;
  }>();
  for (const row of courseLessonRows) {
    const course = lessonMap.get(row.courseId) ?? {
      id: row.courseId, title: row.courseTitle, lessons: [],
    };
    course.lessons.push({ id: row.lessonAssetId, title: row.lessonTitle });
    lessonMap.set(row.courseId, course);
  }
  const questions = questionRows.slice(0, questionPageSize);
  const next = questionRows.length > questionPageSize ? questions.at(-1)?.id ?? null : null;
  return { questions, courses: [...lessonMap.values()], next };
}

export async function getInstituteQuestionById(userId: string, questionId: string) {
  const scopes = await getInstituteScopes(userId);
  if (!scopes.length) return null;
  const [question] = await getDb().select({
    id: assessmentQuestionBankQuestions.id,
    prompt: assessmentQuestionBankQuestions.prompt,
    option0: assessmentQuestionBankQuestions.option0,
    option1: assessmentQuestionBankQuestions.option1,
    option2: assessmentQuestionBankQuestions.option2,
    option3: assessmentQuestionBankQuestions.option3,
    correctOption: assessmentQuestionBankQuestions.correctOption,
    courseId: courses.id,
    lessonAssetId: privateMediaAssets.id,
  }).from(assessmentQuestionBankQuestions)
    .innerJoin(assessmentQuestionBanks, and(
      eq(assessmentQuestionBanks.id, assessmentQuestionBankQuestions.bankId),
      eq(assessmentQuestionBanks.ownerType, "institute"),
      eq(assessmentQuestionBanks.ownerId, assessmentQuestionBankQuestions.ownerId),
    )).innerJoin(courses, and(
      eq(courses.id, assessmentQuestionBankQuestions.courseId),
      eq(courses.responsibleInstituteId, assessmentQuestionBankQuestions.ownerId),
    )).innerJoin(privateMediaAssets, and(
      eq(privateMediaAssets.id, assessmentQuestionBankQuestions.lessonAssetId),
      eq(privateMediaAssets.courseId, courses.id),
    )).where(and(
      eq(assessmentQuestionBankQuestions.id, questionId),
      eq(assessmentQuestionBankQuestions.ownerType, "institute"),
      inArray(assessmentQuestionBankQuestions.ownerId, scopes.map((scope) => scope.id)),
    )).limit(1);
  return question ?? null;
}

/** Rechecks membership, course supervision and ready lesson within the write
 * transaction. Owner keys in the DB prevent questions entering another bank. */
export async function createInstituteQuestion(
  actorUserId: string, input: InstituteQuestionInput,
) {
  return getDb().transaction(async (tx) => {
    const scopes = await tx.select({ id: verifiedEntities.id })
      .from(memberships).innerJoin(verifiedEntities, and(
        eq(memberships.instituteId, verifiedEntities.id),
        eq(verifiedEntities.role, "institute"),
      )).where(and(
        eq(memberships.userId, actorUserId),
        eq(memberships.role, "institute"),
        eq(memberships.status, "active"),
      )).for("share");
    const instituteIds = [...new Set(scopes.map((scope) => scope.id))];
    if (!instituteIds.length) throw new InstituteQuestionBankError("scope_unavailable");

    const [lesson] = await tx.select({
      instituteId: courses.responsibleInstituteId,
    }).from(courses).innerJoin(supervisionGrants, and(
      eq(supervisionGrants.courseId, courses.id),
      eq(supervisionGrants.providerId, courses.providerId),
      eq(supervisionGrants.instituteId, courses.responsibleInstituteId),
      eq(supervisionGrants.status, "approved"),
    )).innerJoin(privateMediaAssets, and(
      eq(privateMediaAssets.id, input.lessonAssetId),
      eq(privateMediaAssets.courseId, courses.id),
      eq(privateMediaAssets.status, "ready"),
    )).where(and(
      eq(courses.id, input.courseId),
      inArray(courses.responsibleInstituteId, instituteIds),
    )).limit(1).for("share");
    if (!lesson) throw new InstituteQuestionBankError("lesson_unavailable");

    const ownerId = lesson.instituteId;
    let [bank] = await tx.select({ id: assessmentQuestionBanks.id })
      .from(assessmentQuestionBanks).where(and(
        eq(assessmentQuestionBanks.ownerType, "institute"),
        eq(assessmentQuestionBanks.ownerId, ownerId),
      )).limit(1).for("update");
    if (!bank) {
      await tx.insert(assessmentQuestionBanks).values({
        ownerType: "institute", ownerId,
      }).onConflictDoNothing();
      [bank] = await tx.select({ id: assessmentQuestionBanks.id })
        .from(assessmentQuestionBanks).where(and(
          eq(assessmentQuestionBanks.ownerType, "institute"),
          eq(assessmentQuestionBanks.ownerId, ownerId),
        )).limit(1);
    }
    if (!bank) throw new InstituteQuestionBankError("scope_unavailable");

    const [question] = await tx.insert(assessmentQuestionBankQuestions).values({
      bankId: bank.id,
      ownerType: "institute",
      ownerId,
      courseId: input.courseId,
      lessonAssetId: input.lessonAssetId,
      prompt: input.prompt,
      option0: input.options[0],
      option1: input.options[1],
      option2: input.options[2],
      option3: input.options[3],
      correctOption: input.correctOption,
      createdByUserId: actorUserId,
    }).returning({ id: assessmentQuestionBankQuestions.id });
    await tx.insert(auditLogs).values(auditLogRecord({
      actorId: actorUserId,
      actorRole: "institute",
      action: "institute.assessment.question.created",
      entityType: "ASSESSMENT_QUESTION",
      entityId: question!.id,
    }));
    return question!;
  });
}

export async function updateInstituteQuestion(
  actorUserId: string, questionId: string, input: InstituteQuestionInput,
) {
  return getDb().transaction(async (tx) => {
    const scopes = await tx.select({ id: verifiedEntities.id })
      .from(memberships).innerJoin(verifiedEntities, and(
        eq(memberships.instituteId, verifiedEntities.id),
        eq(verifiedEntities.role, "institute"),
      )).where(and(
        eq(memberships.userId, actorUserId),
        eq(memberships.role, "institute"),
        eq(memberships.status, "active"),
      )).for("share");
    const [current] = await tx.select({
      bankId: assessmentQuestionBankQuestions.bankId,
      ownerId: assessmentQuestionBankQuestions.ownerId,
    }).from(assessmentQuestionBankQuestions).innerJoin(assessmentQuestionBanks, and(
      eq(assessmentQuestionBanks.id, assessmentQuestionBankQuestions.bankId),
      eq(assessmentQuestionBanks.ownerType, "institute"),
      eq(assessmentQuestionBanks.ownerId, assessmentQuestionBankQuestions.ownerId),
    )).where(and(
      eq(assessmentQuestionBankQuestions.id, questionId),
      eq(assessmentQuestionBankQuestions.ownerType, "institute"),
      inArray(assessmentQuestionBankQuestions.ownerId, scopes.map((scope) => scope.id)),
    )).limit(1).for("update");
    if (!current) throw new InstituteQuestionBankError("scope_unavailable");

    const [lesson] = await tx.select({ courseId: courses.id })
      .from(courses).innerJoin(supervisionGrants, and(
        eq(supervisionGrants.courseId, courses.id),
        eq(supervisionGrants.providerId, courses.providerId),
        eq(supervisionGrants.instituteId, courses.responsibleInstituteId),
        eq(supervisionGrants.status, "approved"),
      )).innerJoin(privateMediaAssets, and(
        eq(privateMediaAssets.id, input.lessonAssetId),
        eq(privateMediaAssets.courseId, courses.id),
        eq(privateMediaAssets.status, "ready"),
      )).where(and(
        eq(courses.id, input.courseId),
        eq(courses.responsibleInstituteId, current.ownerId),
      )).limit(1).for("share");
    if (!lesson) throw new InstituteQuestionBankError("lesson_unavailable");

    const [updated] = await tx.update(assessmentQuestionBankQuestions).set({
      courseId: input.courseId,
      lessonAssetId: input.lessonAssetId,
      prompt: input.prompt,
      option0: input.options[0],
      option1: input.options[1],
      option2: input.options[2],
      option3: input.options[3],
      correctOption: input.correctOption,
    }).where(and(
      eq(assessmentQuestionBankQuestions.id, questionId),
      eq(assessmentQuestionBankQuestions.bankId, current.bankId),
      eq(assessmentQuestionBankQuestions.ownerId, current.ownerId),
    )).returning({ id: assessmentQuestionBankQuestions.id });
    if (!updated) throw new InstituteQuestionBankError("scope_unavailable");
    await tx.insert(auditLogs).values(auditLogRecord({
      actorId: actorUserId,
      actorRole: "institute",
      action: "institute.assessment.question.updated",
      entityType: "ASSESSMENT_QUESTION",
      entityId: updated.id,
    }));
    return updated;
  });
}

export async function deleteInstituteQuestion(actorUserId: string, questionId: string) {
  return getDb().transaction(async (tx) => {
    const scopes = await tx.select({ id: verifiedEntities.id })
      .from(memberships).innerJoin(verifiedEntities, and(
        eq(memberships.instituteId, verifiedEntities.id),
        eq(verifiedEntities.role, "institute"),
      )).where(and(
        eq(memberships.userId, actorUserId),
        eq(memberships.role, "institute"),
        eq(memberships.status, "active"),
      )).for("share");
    const [current] = await tx.select({
      bankId: assessmentQuestionBankQuestions.bankId,
      ownerId: assessmentQuestionBankQuestions.ownerId,
    }).from(assessmentQuestionBankQuestions).innerJoin(assessmentQuestionBanks, and(
      eq(assessmentQuestionBanks.id, assessmentQuestionBankQuestions.bankId),
      eq(assessmentQuestionBanks.ownerType, "institute"),
      eq(assessmentQuestionBanks.ownerId, assessmentQuestionBankQuestions.ownerId),
    )).where(and(
      eq(assessmentQuestionBankQuestions.id, questionId),
      eq(assessmentQuestionBankQuestions.ownerType, "institute"),
      inArray(assessmentQuestionBankQuestions.ownerId, scopes.map((scope) => scope.id)),
    )).limit(1).for("update", { of: assessmentQuestionBankQuestions });
    if (!current) throw new InstituteQuestionBankError("scope_unavailable");

    // The question row lock serializes with exam creation/edit (FOR SHARE)
    // and FK key-share locks. Never delete an exam snapshot or its source.
    const [reference] = await tx.select({ id: assessmentExamQuestions.id })
      .from(assessmentExamQuestions).where(eq(assessmentExamQuestions.bankQuestionId, questionId)).limit(1);
    if (reference) throw new InstituteQuestionBankError("question_in_use");

    const [deleted] = await tx.delete(assessmentQuestionBankQuestions).where(and(
      eq(assessmentQuestionBankQuestions.id, questionId),
      eq(assessmentQuestionBankQuestions.bankId, current.bankId),
      eq(assessmentQuestionBankQuestions.ownerId, current.ownerId),
    )).returning({ id: assessmentQuestionBankQuestions.id });
    if (!deleted) throw new InstituteQuestionBankError("scope_unavailable");
    await tx.insert(auditLogs).values(auditLogRecord({
      actorId: actorUserId,
      actorRole: "institute",
      action: "institute.assessment.question.deleted",
      entityType: "ASSESSMENT_QUESTION",
      entityId: deleted.id,
    }));
    return deleted;
  });
}
