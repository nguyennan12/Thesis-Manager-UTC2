import { describe, expect, it, vi } from 'vitest';
import { RegistrationStatus } from '@prisma/client';
import { SubmissionsService } from './submissions.service';
import { PrismaService } from '../../../database/prisma.service';
import { AuditLogsService } from '../../audit-logs/services/audit-logs.service';
import { AuthenticatedUser } from '../../../common/interfaces/jwt-payload.interface';

function setup() {
  const registration = {
    id: 'registration-1',
    advisorLecturerId: 'advisor-1',
    status: RegistrationStatus.SUBMITTED,
    reportSubmissionUrl: '/uploads/report.pdf',
    submittedAt: new Date('2026-12-16T08:00:00Z'),
  };
  const prisma = {
    student: { findUnique: vi.fn().mockResolvedValue({ id: 'student-1' }) },
    semester: { findFirst: vi.fn().mockResolvedValue({ id: 'semester-1' }) },
    registration: {
      findUnique: vi.fn().mockResolvedValue(registration),
      update: vi.fn().mockImplementation(async ({ data }) => ({ ...registration, ...data })),
    },
  };
  const audit = { record: vi.fn() };
  const service = new SubmissionsService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditLogsService,
  );
  return { service, prisma, audit };
}

const user: AuthenticatedUser = {
  sub: 'account-1', username: 'student', email: 'student@example.com',
  roles: ['STUDENT'], studentId: 'student-1',
};

describe('Final submission and defense qualification', () => {
  it('accepts a report and makes it available for advisor review', async () => {
    const { service, prisma, audit } = setup();
    const result = await service.submitThesis({ reportSubmissionUrl: '/uploads/report.pdf' }, user);

    expect(result.unwrap()).toMatchObject({
      reportSubmissionUrl: '/uploads/report.pdf', status: RegistrationStatus.SUBMITTED,
    });
    expect(prisma.registration.update).toHaveBeenCalledOnce();
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'THESIS_FINAL_SUBMITTED' }));
  });

  it.each([
    [true, RegistrationStatus.QUALIFIED_DEFENSE],
    [false, RegistrationStatus.DISQUALIFIED],
  ])('records the advisor decision %s as %s', async (isQualified, status) => {
    const { service } = setup();
    const result = await service.qualifyDefense('registration-1', {
      isQualified, scoreProcess: 8, advisorFeedback: 'Reviewed report and product.',
    }, { ...user, roles: ['LECTURER'], lecturerId: 'advisor-1' });

    expect(result.unwrap()).toMatchObject({ status, isQualifiedForDefense: isQualified });
  });

  it('rejects a qualification decision from another lecturer', async () => {
    const { service, prisma } = setup();
    const result = await service.qualifyDefense('registration-1', {
      isQualified: true, scoreProcess: 8,
    }, { ...user, roles: ['LECTURER'], lecturerId: 'other-lecturer' });

    expect(result.isFailure).toBe(true);
    expect(prisma.registration.update).not.toHaveBeenCalled();
  });

  it.each([
    { status: RegistrationStatus.REGISTERED, reportSubmissionUrl: null, submittedAt: null },
    { status: RegistrationStatus.IN_PROGRESS, reportSubmissionUrl: null, submittedAt: null },
    { status: RegistrationStatus.IN_PROGRESS, reportSubmissionUrl: '/report.pdf', submittedAt: new Date() },
    { status: RegistrationStatus.SUBMITTED, reportSubmissionUrl: null, submittedAt: new Date() },
    { status: RegistrationStatus.SUBMITTED, reportSubmissionUrl: '/report.pdf', submittedAt: null },
  ])('does not grade a registration before a valid final submission: %j', async (fields) => {
    const { service, prisma, audit } = setup();
    prisma.registration.findUnique.mockResolvedValue({ id: 'registration-1', advisorLecturerId: 'advisor-1', ...fields });
    const result = await service.qualifyDefense('registration-1', {
      isQualified: true, scoreProcess: 8,
    }, { ...user, roles: ['LECTURER'], lecturerId: 'advisor-1' });

    expect(result.isFailure).toBe(true);
    expect(prisma.registration.update).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('blocks defense qualification when process score is below 5.0', async () => {
    const { service, prisma } = setup();
    const result = await service.qualifyDefense('registration-1', {
      isQualified: true, scoreProcess: 4.5,
    }, { ...user, roles: ['LECTURER'], lecturerId: 'advisor-1' });

    expect(result.isFailure).toBe(true);
    expect(prisma.registration.update).not.toHaveBeenCalled();
  });
});
