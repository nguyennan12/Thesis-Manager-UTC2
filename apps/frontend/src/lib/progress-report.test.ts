import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapProgressReport } from './progress-report';

test('pending weekly reports stay pending without fabricated feedback', () => {
  const report = mapProgressReport({ id: 'report-1', weekNumber: 1, status: 'PENDING', tasksCompleted: 'Khảo sát', nextWeekPlan: 'Thiết kế' });
  assert.equal(report.status, 'PENDING');
  assert.equal(report.supervisorComment, '');
  assert.equal(report.completionLevel, undefined);
  assert.equal(report.attachmentUrl, undefined);
  assert.equal(report.completedTasks, 'Khảo sát');
});

test('a reviewed report with CHƯA ĐẠT is never shown as approved just because it has feedback', () => {
  const report = mapProgressReport({ id: 'report-1', weekNumber: 1, status: 'REVIEWED', completionLevel: 'CHƯA ĐẠT', advisorFeedback: 'Cần bổ sung khảo sát.' });
  assert.equal(report.status, 'REJECTED');
  assert.equal(report.supervisorComment, 'Cần bổ sung khảo sát.');
});

test('keeps the actual review level for completed weekly reports', () => {
  for (const completionLevel of ['TỐT', 'KHÁ', 'ĐẠT']) {
    const report = mapProgressReport({ id: 'report-1', weekNumber: 2, status: 'REVIEWED', completionLevel });
    assert.equal(report.status, 'APPROVED');
    assert.equal(report.completionLevel, completionLevel);
  }
});
