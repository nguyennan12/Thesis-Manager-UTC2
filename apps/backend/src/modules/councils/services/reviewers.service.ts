// ==============================================================================
// REVIEWERS SERVICE (SRP: Reviewer Assignment & Pre-Defense Evaluation)
// ==============================================================================

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { AuditLogsService } from '../../audit-logs/services/audit-logs.service';
import { AuthenticatedUser } from '../../../common/interfaces/jwt-payload.interface';
import { AssignReviewerDto, ScoreReviewerDto } from '../dto/reviewer.dto';
import { Result, AppError } from '../../../common/utils';
import { ROLES } from '../../../common/constants/roles.constant';
import { Prisma, RegistrationStatus, Topic } from '@prisma/client';
import { GradeCalculatorHelper } from '../helpers/grade-calculator.helper';

@Injectable()
export class ReviewersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async assignReviewer(dto: AssignReviewerDto, user: AuthenticatedUser): Promise<Result<Topic>> {
    const topic = await this.prisma.topic.findUnique({
      where: { id: dto.topicId },
    });
    if (!topic) {
      return Result.err(AppError.notFound(`Không tìm thấy đề tài với ID '${dto.topicId}'.`));
    }

    // BR-C1: Giảng viên phản biện tuyệt đối KHÔNG được trùng với Giảng viên hướng dẫn
    if (topic.proposerLecturerId === dto.reviewerLecturerId) {
      return Result.err(
        AppError.badRequest('Giảng viên phản biện (GVPB) không được trùng với Giảng viên hướng dẫn (GVHD) theo BR-C1.'),
      );
    }

    const reviewer = await this.prisma.lecturer.findUnique({
      where: { id: dto.reviewerLecturerId },
    });
    if (!reviewer) {
      return Result.err(AppError.notFound(`Không tìm thấy giảng viên phản biện với ID '${dto.reviewerLecturerId}'.`));
    }

    const updated = await this.prisma.topic.update({
      where: { id: dto.topicId },
      data: {
        reviewerLecturer: { connect: { id: dto.reviewerLecturerId } },
      },
    });

    this.auditLogsService.record({
      action: 'REVIEWER_ASSIGNED',
      endpoint: '/api/v1/reviewers/assign',
      httpMethod: 'POST',
      accountId: user.sub,
      payload: { topicId: topic.id, reviewerId: reviewer.id, reviewerName: reviewer.fullName },
    });

    return Result.ok(updated);
  }

  async scoreReviewer(
    registrationId: string,
    dto: ScoreReviewerDto,
    user: AuthenticatedUser,
  ): Promise<Result<any>> {
    const reg = await this.prisma.registration.findUnique({
      where: { id: registrationId },
      include: { topic: true },
    });
    if (!reg) {
      return Result.err(AppError.notFound(`Không tìm thấy hồ sơ đồ án với ID '${registrationId}'.`));
    }

    const isReviewer = user.lecturerId && reg.topic.reviewerLecturerId === user.lecturerId;
    const isAdmin = user.roles?.includes(ROLES.ADMIN);

    if (!isReviewer && !isAdmin) {
      return Result.err(
        AppError.forbidden('Chỉ giảng viên được phân công phản biện đề tài này mới có quyền nhập điểm phản biện.'),
      );
    }

    if (reg.gradesPublishedAt) {
      return Result.err(
        AppError.badRequest('Kết quả học phần đã được công bố, không thể chỉnh sửa điểm phản biện trực tiếp.'),
      );
    }

    const canEditFailedReview =
      reg.status === RegistrationStatus.FAILED && !reg.councilId;
    if (reg.status !== RegistrationStatus.QUALIFIED_DEFENSE && !canEditFailedReview) {
      return Result.err(
        AppError.badRequest('Sinh viên phải được GVHD xác nhận đủ điều kiện bảo vệ (QUALIFIED_DEFENSE) trước khi chấm phản biện.'),
      );
    }

    const isReviewerFailed = dto.scoreReviewer < GradeCalculatorHelper.MIN_PASS_SCORE;
    const failedFinalScore = GradeCalculatorHelper.calculateFinalScore(
      Number(reg.scoreProcess ?? 0),
      dto.scoreReviewer,
      0,
    );

    const updated = await this.prisma.registration.update({
      where: { id: registrationId },
      data: isReviewerFailed
        ? {
            scoreReviewer: new Prisma.Decimal(dto.scoreReviewer.toString()),
            councilId: null,
            scoreCouncilAvg: new Prisma.Decimal('0.00'),
            scoreFinal: new Prisma.Decimal(failedFinalScore.toString()),
            gradeScale4: new Prisma.Decimal('0.00'),
            gradeLetter: 'F',
            status: RegistrationStatus.FAILED,
          }
        : {
            scoreReviewer: new Prisma.Decimal(dto.scoreReviewer.toString()),
            ...(canEditFailedReview
              ? {
                  status: RegistrationStatus.QUALIFIED_DEFENSE,
                  scoreCouncilAvg: null,
                  scoreFinal: null,
                  gradeScale4: null,
                  gradeLetter: null,
                }
              : {}),
          },
    });

    this.auditLogsService.record({
      action: 'REVIEWER_SCORE_SUBMITTED',
      endpoint: `/api/v1/reviewers/${registrationId}/score`,
      httpMethod: 'PATCH',
      accountId: user.sub,
      payload: {
        registrationId,
        scoreReviewer: dto.scoreReviewer,
        notes: dto.notes ?? null,
      },
    });

    return Result.ok(updated);
  }

  async getMyAssignments(user: AuthenticatedUser): Promise<Result<any[]>> {
    if (!user.lecturerId && !user.roles?.includes(ROLES.ADMIN)) {
      return Result.ok([]);
    }

    const whereClause: Prisma.RegistrationWhereInput = user.roles?.includes(ROLES.ADMIN)
      ? { topic: { reviewerLecturerId: { not: null } } }
      : { topic: { reviewerLecturerId: user.lecturerId } };

    const [registrations, reviewLogs] = await Promise.all([
      this.prisma.registration.findMany({
        where: whereClause,
        include: {
          student: true,
          advisorLecturer: true,
          topic: {
            include: {
              proposerLecturer: true,
              department: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.auditLog.findMany({
        where: { action: 'REVIEWER_SCORE_SUBMITTED' },
        orderBy: { createdAt: 'desc' },
        select: { payload: true },
      }),
    ]);

    const reviewerNotesMap = new Map<string, string>();
    for (const log of reviewLogs) {
      const payload = log.payload as Record<string, unknown> | null;
      const regId = typeof payload?.registrationId === 'string' ? payload.registrationId : null;
      if (!regId || reviewerNotesMap.has(regId)) continue;
      if (typeof payload?.notes === 'string' && payload.notes.trim()) {
        reviewerNotesMap.set(regId, payload.notes);
      }
    }

    const items = registrations.map((r) => {
      const supervisorName =
        r.advisorLecturer?.fullName || r.topic.proposerLecturer?.fullName || 'GV Hướng dẫn';
      return {
        id: r.id,
        registrationId: r.id,
        topicId: r.topicId,
        topicCode: r.topic.code,
        topicTitle: r.topic.titleVi,
        studentCode: r.student.code,
        studentName: r.student.fullName,
        proposerName: supervisorName,
        supervisorName,
        departmentName: r.topic.department?.name || 'Bộ môn',
        reportUrl: r.reportSubmissionUrl,
        score: r.scoreReviewer ? Number(r.scoreReviewer) : null,
        comment: reviewerNotesMap.get(r.id) ?? null,
        status: r.scoreReviewer !== null ? 'GRADED' : 'PENDING',
      };
    });

    return Result.ok(items);
  }
}
