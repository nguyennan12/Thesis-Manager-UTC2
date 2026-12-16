import { test } from 'node:test';
import assert from 'node:assert/strict';
import { councilAssignmentBlockReason, type CouncilRegistration } from './council-assignment';
import type { CouncilItem } from '../types/council';

const council: CouncilItem = {
  id: 'council-1', semesterId: 'semester-1', code: 'HD01', name: 'Hội đồng test',
  defenseDate: '', location: '', status: 'ESTABLISHED',
  members: [{ id: 'member-1', lecturerId: 'chairman-1', lecturerName: '', lecturerCode: '', role: 'CHAIRMAN' }], students: [],
};
const registration: CouncilRegistration = {
  id: 'reg-1',
  status: 'QUALIFIED_DEFENSE',
  advisorLecturerId: 'advisor-1',
  semesterId: 'semester-1',
  councilId: null,
  scoreReviewer: 7.5,
};

test('allows a qualified, unassigned student with passing reviewer score and different advisor from chairman', () => {
  assert.equal(councilAssignmentBlockReason(registration, council), null);
});
test('blocks when reviewer score is missing or below 5.0', () => {
  assert.match(councilAssignmentBlockReason({ ...registration, scoreReviewer: null }, council)!, /phản biện/);
  assert.match(councilAssignmentBlockReason({ ...registration, scoreReviewer: 4.9 }, council)!, /dưới 5\.0/);
});
test('blocks the in-progress and already defended students shown in the reported bug', () => {
  for (const status of ['REGISTERED', 'IN_PROGRESS', 'SUBMITTED', 'DEFENDED', 'COMPLETED', 'DISQUALIFIED', 'FAILED', 'CANCELLED']) {
    assert.ok(councilAssignmentBlockReason({ ...registration, status }, council), status);
  }
});
test('blocks when advisor is chairman by lecturer ID, not council membership ID', () => {
  assert.match(councilAssignmentBlockReason({ ...registration, advisorLecturerId: 'chairman-1' }, council)!, /Chủ tịch/);
  assert.equal(councilAssignmentBlockReason({ ...registration, advisorLecturerId: 'member-1' }, council), null);
});
test('supports the existing PRESIDENT role alias', () => {
  const aliasCouncil: CouncilItem = { ...council, members: [{ ...council.members[0], role: 'PRESIDENT' }] };
  assert.match(councilAssignmentBlockReason({ ...registration, advisorLecturerId: 'chairman-1' }, aliasCouncil)!, /Chủ tịch/);
});
test('blocks a student assigned to this or another council with a clear reason', () => {
  assert.match(councilAssignmentBlockReason({ ...registration, councilId: council.id }, council)!, /Đã có/);
  assert.match(councilAssignmentBlockReason({ ...registration, councilId: 'council-2' }, council)!, /hội đồng khác/);
});
test('also detects membership from the council student list', () => {
  const assignedCouncil: CouncilItem = { ...council, students: [{ registrationId: registration.id, studentName: '', studentCode: '', topicTitle: '', supervisorName: '' }] };
  assert.match(councilAssignmentBlockReason(registration, assignedCouncil)!, /Đã có/);
});
test('blocks a qualified student from a different semester', () => {
  assert.match(councilAssignmentBlockReason({ ...registration, semesterId: 'semester-2' }, council)!, /học kỳ khác/);
});
