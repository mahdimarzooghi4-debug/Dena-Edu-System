const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isUuid = (value: string) => value.length === 36 && uuid.test(value);

function isStudentExamAttemptPath(path: string): boolean {
  const segments = path.split("/");
  return segments.length === 6 && segments[0] === "" && segments[1] === "student"
    && segments[2] === "exams" && isUuid(segments[3]) && segments[4] === "attempt"
    && isUuid(segments[5]);
}

/** A local destination only; the destination still checks session and ownership. */
export function safePostAuthDestination(requested: string | null): string {
  return requested && (requested === "/account/role-applications" || isStudentExamAttemptPath(requested))
    ? requested : "/account";
}

export function studentExamReauthenticationUrl(examId: string, attemptId: string): string {
  if (!isUuid(examId) || !isUuid(attemptId)) return "/login";
  return "/login?next=" + encodeURIComponent(`/student/exams/${examId}/attempt/${attemptId}`);
}
