import { describe, expect, it, vi } from 'vitest';
import { ProgressService } from './progress.service';
import { AuthenticatedUser } from '../../../common/interfaces/jwt-payload.interface';
import { ProgressRepository } from '../repositories/progress.repository';
import { PrismaService } from '../../../database/prisma.service';
import { AuditLogsService } from '../../audit-logs/services/audit-logs.service';

const lecturer: AuthenticatedUser = { sub: 'account-1', username: 'lecturer', email: 'lecturer@example.com', roles: ['LECTURER'], lecturerId: 'advisor-1' };
function setup() {
  const report = { id: 'report-1', status: 'PENDING', registration: { advisorLecturerId: 'advisor-1' } };
  const repository = { findReportById: vi.fn().mockResolvedValue(report), updateReport: vi.fn().mockImplementation(async (_id, data) => ({ ...report, ...data })) };
  const prisma = { registration: { findMany: vi.fn().mockResolvedValue([{ id: 'registration-1', progressReports: [report] }]) } };
  const audit = { record: vi.fn() };
  const service = new ProgressService(repository as unknown as ProgressRepository, prisma as unknown as PrismaService, audit as unknown as AuditLogsService);
  return { service, prisma, repository, audit };
}

describe('Lecturer weekly progress reports', () => {
  it('loads only the current semester registrations advised by the signed-in lecturer', async () => {
    const { service, prisma } = setup();
    const result = await service.getAdvisedReports(lecturer);
    expect(result.unwrap()).toHaveLength(1);
    expect(prisma.registration.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
      advisorLecturerId: 'advisor-1', semester: { isCurrent: true }, status: { not: 'CANCELLED' },
    } }));
  });

  it('does not expose the advised-student list to a student', async () => {
    const { service, prisma } = setup();
    const { lecturerId, ...account } = lecturer;
    const result = await service.getAdvisedReports({ ...account, roles: ['STUDENT'], studentId: 'student-1' });
    expect(result.isFailure).toBe(true);
    expect(prisma.registration.findMany).not.toHaveBeenCalled();
  });

  it('saves the advisor review and its audit event', async () => {
    const { service, repository, audit } = setup();
    const result = await service.reviewReport('report-1', { completionLevel: 'CHƯA ĐẠT', advisorFeedback: 'Cần bổ sung khảo sát.' }, lecturer);
    expect(result.unwrap()).toMatchObject({ status: 'REVIEWED', completionLevel: 'CHƯA ĐẠT', advisorFeedback: 'Cần bổ sung khảo sát.' });
    expect(repository.updateReport).toHaveBeenCalledOnce();
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'PROGRESS_REPORT_REVIEWED' }));
  });

  it('blocks a review by another lecturer', async () => {
    const { service, repository } = setup();
    const result = await service.reviewReport('report-1', { completionLevel: 'ĐẠT' }, { ...lecturer, lecturerId: 'another-lecturer' });
    expect(result.isFailure).toBe(true);
    expect(repository.updateReport).not.toHaveBeenCalled();
  });
});
