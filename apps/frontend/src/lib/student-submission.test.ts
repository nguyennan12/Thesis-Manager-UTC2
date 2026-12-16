import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canReviewSubmission, mapStudentSubmission, type SubmissionRegistration } from './student-submission';

const registered: SubmissionRegistration = {
  id: 'registration-1', status: 'REGISTERED', isQualifiedForDefense: false,
  scoreProcess: null, reportSubmissionUrl: null, submittedAt: null, advisorFeedback: null,
};

test('a new registration has no invented score, documents, feedback or rejection', () => {
  const submission = mapStudentSubmission(registered);
  assert.equal(submission.scoreProcess, null);
  assert.equal(submission.reportSubmissionUrl, null);
  assert.equal(submission.presentationUrl, undefined);
  assert.equal(submission.sourceCodeUrl, undefined);
  assert.equal(submission.submittedAt, null);
  assert.equal(submission.advisorFeedback, null);
  assert.equal(submission.isQualified, null);
  assert.equal(canReviewSubmission(submission), false);
});

test('a submitted report with the default false flag is pending review', () => {
  const submission = mapStudentSubmission({ ...registered, status: 'SUBMITTED',
    reportSubmissionUrl: '/uploads/report.pdf', submittedAt: '2026-12-16T08:00:00Z' });
  assert.equal(submission.isQualified, null);
  assert.equal(submission.scoreProcess, null);
  assert.equal(canReviewSubmission(submission), true);
});

test('only a disqualification decision is shown as rejected', () => {
  for (const status of ['REGISTERED', 'IN_PROGRESS', 'SUBMITTED', 'CANCELLED']) {
    assert.equal(mapStudentSubmission({ ...registered, status }).isQualified, null, status);
  }
  assert.equal(mapStudentSubmission({ ...registered, status: 'DISQUALIFIED' }).isQualified, false);
});

test('keeps real zero and decimal scores instead of replacing them with 8.5', () => {
  for (const scoreProcess of [0, '0.00', 8.5, '7.25']) {
    assert.equal(mapStudentSubmission({ ...registered, scoreProcess }).scoreProcess, Number(scoreProcess));
  }
});

test('requires a submitted report and timestamp before allowing a decision', () => {
  const ready = { ...registered, status: 'SUBMITTED', reportSubmissionUrl: '/report.pdf', submittedAt: '2026-12-16T08:00:00Z' };
  for (const patch of [{ reportSubmissionUrl: null }, { submittedAt: null }, { status: 'IN_PROGRESS' }, { status: 'QUALIFIED_DEFENSE' }]) {
    assert.equal(canReviewSubmission(mapStudentSubmission({ ...ready, ...patch })), false);
  }
});

test('shows actual qualification decisions after approval or defense', () => {
  for (const status of ['QUALIFIED_DEFENSE', 'DEFENDED', 'COMPLETED', 'FAILED']) {
    const submission = mapStudentSubmission({ ...registered, status, isQualifiedForDefense: true, scoreProcess: '8.00' });
    assert.equal(submission.isQualified, true, status);
    assert.equal(submission.scoreProcess, 8);
    assert.equal(canReviewSubmission(submission), false);
  }
});
