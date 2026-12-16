export interface SubmissionRegistration {
  id: string;
  status: string;
  student?: { code?: string; fullName?: string };
  studentCode?: string;
  studentName?: string;
  topic?: { code?: string; titleVi?: string };
  topicCode?: string;
  topicTitle?: string;
  reportSubmissionUrl?: string | null;
  presentationUrl?: string | null;
  sourceCodeUrl?: string | null;
  demoUrl?: string | null;
  submittedAt?: string | null;
  isQualifiedForDefense?: boolean;
  scoreProcess?: string | number | null;
  advisorFeedback?: string | null;
}

export interface StudentSubmissionItem {
  registrationId: string;
  status: string;
  studentCode: string;
  studentName: string;
  topicCode: string;
  topicTitle: string;
  reportSubmissionUrl?: string | null;
  presentationUrl?: string | null;
  sourceCodeUrl?: string | null;
  demoUrl?: string | null;
  submittedAt?: string | null;
  isQualified: boolean | null;
  scoreProcess: number | null;
  advisorFeedback?: string | null;
}

export function mapStudentSubmission(registration: SubmissionRegistration): StudentSubmissionItem {
  // false is also the database default before review; only an actual decision is a rejection.
  const isQualified = registration.status === 'DISQUALIFIED' ? false
    : ['QUALIFIED_DEFENSE', 'DEFENDED', 'COMPLETED'].includes(registration.status) ? true
    : registration.status === 'FAILED' && registration.isQualifiedForDefense === true ? true
    : null;
  const rawScore = registration.scoreProcess;
  const score = rawScore === null || rawScore === undefined || rawScore === '' ? null : Number(rawScore);

  return {
    registrationId: registration.id,
    status: registration.status,
    studentCode: registration.student?.code ?? registration.studentCode ?? '',
    studentName: registration.student?.fullName ?? registration.studentName ?? '',
    topicCode: registration.topic?.code ?? registration.topicCode ?? '',
    topicTitle: registration.topic?.titleVi ?? registration.topicTitle ?? '',
    reportSubmissionUrl: registration.reportSubmissionUrl,
    presentationUrl: registration.presentationUrl,
    sourceCodeUrl: registration.sourceCodeUrl,
    demoUrl: registration.demoUrl,
    submittedAt: registration.submittedAt,
    isQualified,
    scoreProcess: score !== null && Number.isFinite(score) ? score : null,
    advisorFeedback: registration.advisorFeedback,
  };
}

export function canReviewSubmission(submission: StudentSubmissionItem): boolean {
  return submission.status === 'SUBMITTED' && Boolean(submission.reportSubmissionUrl && submission.submittedAt);
}
