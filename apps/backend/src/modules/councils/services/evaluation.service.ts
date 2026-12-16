// ==============================================================================
// EVALUATION SERVICE (SRP: Rubric Criterion Scoring & Final Grade Aggregation)
// ==============================================================================

import { Injectable } from '@nestjs/common';
import { CouncilsRepository } from '../repositories/councils.repository';
import { PrismaService } from '../../../database/prisma.service';
import { TransactionManager } from '../../../database/transaction-manager';
import { AuditLogsService } from '../../audit-logs/services/audit-logs.service';
import { AuthenticatedUser } from '../../../common/interfaces/jwt-payload.interface';
import { SubmitDetailedScoreDto } from '../dto/evaluation.dto';
import { CreateGradeAppealDto, ResolveGradeAppealDto } from '../dto/grade-appeal.dto';
import { GradeCalculatorHelper } from '../helpers/grade-calculator.helper';
import { Result, AppError } from '../../../common/utils';
import { Prisma, Registration, RegistrationStatus } from '@prisma/client';
import { ROLES } from '../../../common/constants/roles.constant';

@Injectable()
export class EvaluationService {
  constructor(
    private readonly councilsRepo: CouncilsRepository,
    private readonly prisma: PrismaService,
    private readonly txManager: TransactionManager,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async submitDetailedScores(
    dto: SubmitDetailedScoreDto,
    user: AuthenticatedUser,
  ): Promise<Result<{ success: boolean; count: number }>> {
    const reg = await this.prisma.registration.findUnique({
      where: { id: dto.registrationId },
      include: { council: { include: { members: true } } },
    });

    if (!reg) {
      return Result.err(AppError.notFound(`Không tìm thấy hồ sơ đồ án với ID '${dto.registrationId}'.`));
    }

    if (!reg.councilId || !reg.council) {
      return Result.err(AppError.badRequest('Sinh viên này chưa được phân công vào bất kỳ hội đồng bảo vệ nào.'));
    }

    if (reg.gradesPublishedAt) {
      return Result.err(
        AppError.badRequest('Kết quả đã được công bố, không thể tự ý sửa phiếu chấm. Vui lòng xử lý qua quy trình phúc khảo.'),
      );
    }

    if (
      reg.status !== RegistrationStatus.QUALIFIED_DEFENSE &&
      reg.status !== RegistrationStatus.DEFENDED
    ) {
      return Result.err(
        AppError.badRequest('Hồ sơ hiện không ở trạng thái đủ điều kiện bảo vệ trước Hội đồng.'),
      );
    }

    if (
      reg.scoreReviewer === null ||
      reg.scoreReviewer === undefined ||
      Number(reg.scoreReviewer) < GradeCalculatorHelper.MIN_PASS_SCORE
    ) {
      return Result.err(
        AppError.badRequest(
          `Sinh viên chưa có điểm phản biện đạt chuẩn (>= ${GradeCalculatorHelper.MIN_PASS_SCORE.toFixed(1)}), không được chấm điểm Hội đồng.`,
        ),
      );
    }

    // Kiểm tra người chấm phải là thành viên trong Hội đồng
    const lecturerId = user.lecturerId;
    const isMember = lecturerId && reg.council.members.some((m) => m.lecturerId === lecturerId);
    const isAdmin = user.roles?.includes(ROLES.ADMIN);

    if (!isMember && !isAdmin) {
      return Result.err(
        AppError.forbidden('Chỉ các giảng viên là thành viên của hội đồng này mới có quyền nhập điểm tiêu chí.'),
      );
    }

    const scorerId = lecturerId || reg.council.members[0].lecturerId;

    const scoreCouncilAvg = await this.txManager.run(async (tx) => {
      for (const item of dto.scores) {
        await this.councilsRepo.upsertDetailedScore(
          dto.registrationId,
          item.criterionId,
          scorerId,
          item.score,
          item.notes,
          tx,
        );
      }

      const allScores = await tx.detailedScore.findMany({
        where: { registrationId: dto.registrationId },
        include: { criterion: { select: { weight: true } } },
      });

      const councilAvg = this.computeCouncilAverage(allScores);
      await tx.registration.update({
        where: { id: dto.registrationId },
        data: { scoreCouncilAvg: new Prisma.Decimal(councilAvg.toString()) },
      });

      return councilAvg;
    });

    this.auditLogsService.record({
      action: 'COUNCIL_DETAILED_SCORES_SUBMITTED',
      endpoint: '/api/v1/evaluation/scores',
      httpMethod: 'POST',
      accountId: user.sub,
      payload: {
        registrationId: dto.registrationId,
        criterionCount: dto.scores.length,
        scoreCouncilAvg,
      },
    });

    return Result.ok({ success: true, count: dto.scores.length, scoreCouncilAvg });
  }

  async calculateFinalGrade(
    registrationId: string,
    user: AuthenticatedUser,
  ): Promise<Result<Registration>> {
    const reg = await this.prisma.registration.findUnique({
      where: { id: registrationId },
      include: {
        detailedScores: {
          include: { criterion: { select: { weight: true } } },
        },
        student: true,
        council: { include: { members: true } },
      },
    });

    if (!reg) {
      return Result.err(AppError.notFound(`Không tìm thấy hồ sơ đồ án với ID '${registrationId}'.`));
    }

    if (reg.gradesPublishedAt) {
      return Result.err(AppError.badRequest('Điểm của hồ sơ này đã được công bố, không thể chốt lại trực tiếp.'));
    }

    if (reg.scoreProcess === null || reg.scoreProcess === undefined) {
      return Result.err(AppError.badRequest('Chưa có điểm đánh giá quá trình từ Giảng viên hướng dẫn.'));
    }

    if (reg.scoreReviewer === null || reg.scoreReviewer === undefined) {
      return Result.err(AppError.badRequest('Chưa có điểm đánh giá từ Giảng viên phản biện.'));
    }

    if (!reg.detailedScores || reg.detailedScores.length === 0) {
      return Result.err(AppError.badRequest('Hội đồng bảo vệ chưa nhập điểm tiêu chí nào cho sinh viên này.'));
    }

    const totalCouncilMembers = reg.council?.members?.length ?? 0;
    const scoredCouncilMembers = new Set(reg.detailedScores.map((s) => s.lecturerId)).size;
    if (totalCouncilMembers > 0 && scoredCouncilMembers < totalCouncilMembers) {
      return Result.err(
        AppError.badRequest(
          `Cần đủ ${totalCouncilMembers}/${totalCouncilMembers} thành viên Hội đồng chấm Rubric trước khi chốt điểm (hiện mới có ${scoredCouncilMembers}/${totalCouncilMembers}).`,
        ),
      );
    }

    const scoreCouncilAvg = this.computeCouncilAverage(reg.detailedScores);

    // BR-C5: Tính điểm tổng kết theo công thức: 30% GVHD + 20% GVPB + 50% Hội đồng
    const scoreProcessNum = Number(reg.scoreProcess);
    const scoreReviewerNum = Number(reg.scoreReviewer);
    const scoreFinal = GradeCalculatorHelper.calculateFinalScore(
      scoreProcessNum,
      scoreReviewerNum,
      scoreCouncilAvg,
    );

    // BR-C6 + Điểm liệt thành phần: bất kỳ thành phần < 5.0 đều không đạt (F)
    const gradeResult = GradeCalculatorHelper.convertToScale4AndLetter(scoreFinal, {
      scoreProcess: scoreProcessNum,
      scoreReviewer: scoreReviewerNum,
      scoreCouncilAvg,
    });

    const updated = await this.prisma.registration.update({
      where: { id: registrationId },
      data: {
        scoreCouncilAvg: new Prisma.Decimal(scoreCouncilAvg.toString()),
        scoreFinal: new Prisma.Decimal(scoreFinal.toString()),
        gradeScale4: new Prisma.Decimal(gradeResult.scale4.toString()),
        gradeLetter: gradeResult.letter,
        status: gradeResult.isPassed ? RegistrationStatus.COMPLETED : RegistrationStatus.FAILED,
      },
    });

    this.auditLogsService.record({
      action: 'FINAL_GRADE_CALCULATED',
      endpoint: `/api/v1/evaluation/${registrationId}/calculate-final`,
      httpMethod: 'POST',
      accountId: user.sub,
      payload: {
        registrationId,
        scoreFinal,
        gradeLetter: gradeResult.letter,
        status: updated.status,
      },
    });

    return Result.ok(updated);
  }

  async publishFinalGrade(registrationId: string, user: AuthenticatedUser): Promise<Result<Registration>> {
    const registration = await this.prisma.registration.findUnique({ where: { id: registrationId } });
    if (!registration) {
      return Result.err(AppError.notFound('Không tìm thấy hồ sơ cần công bố điểm.'));
    }
    if (
      registration.scoreFinal === null ||
      registration.gradeScale4 === null ||
      registration.gradeLetter === null
    ) {
      return Result.err(AppError.badRequest('Hồ sơ chưa có đủ điểm tổng kết để công bố.'));
    }

    // Re-publishing an already published result must not extend the appeal deadline.
    if (registration.gradesPublishedAt) return Result.ok(registration);

    const updated = await this.prisma.registration.update({
      where: { id: registrationId },
      data: { gradesPublishedAt: new Date() },
    });
    this.auditLogsService.record({
      action: 'FINAL_GRADE_PUBLISHED',
      endpoint: `/api/v1/evaluation/${registrationId}/publish`,
      httpMethod: 'POST',
      accountId: user.sub,
      payload: { registrationId, publishedAt: updated.gradesPublishedAt },
    });
    return Result.ok(updated);
  }

  async getCurrentSemesterResults(user: AuthenticatedUser): Promise<Result<any[]>> {
    const canViewResults =
      user.roles?.includes(ROLES.ADMIN) ||
      user.roles?.includes(ROLES.STAFF) ||
      user.positions?.some((position) => ['FACULTY_DEAN', 'BAN_CHU_NHIEM', 'DEAN'].includes(position));
    if (!canViewResults) {
      return Result.err(AppError.forbidden('Chỉ Giáo vụ Khoa và Ban Chủ nhiệm Khoa được xem bảng tổng hợp điểm.'));
    }

    const semester = await this.prisma.semester.findFirst({
      where: { isCurrent: true },
      orderBy: { startDate: 'desc' },
    });
    if (!semester) return Result.err(AppError.notFound('Chưa có học kỳ hiện tại.'));

    const registrations = await this.prisma.registration.findMany({
      where: { semesterId: semester.id },
      orderBy: [{ topic: { code: 'asc' } }, { student: { code: 'asc' } }],
      select: {
        id: true,
        code: true,
        status: true,
        scoreProcess: true,
        scoreReviewer: true,
        scoreCouncilAvg: true,
        scoreFinal: true,
        gradeScale4: true,
        gradeLetter: true,
        gradesPublishedAt: true,
        student: { select: { code: true, fullName: true } },
        topic: { select: { code: true, titleVi: true } },
      },
    });
    return Result.ok(registrations);
  }

  async createGradeAppeal(dto: CreateGradeAppealDto, user: AuthenticatedUser): Promise<Result<any>> {
    const studentId = user.studentId;
    if (!studentId) return Result.err(AppError.forbidden('Chỉ sinh viên mới được nộp đơn phúc khảo.'));

    const semester = await this.prisma.semester.findFirst({
      where: { isCurrent: true },
      orderBy: { startDate: 'desc' },
    });
    if (!semester) return Result.err(AppError.notFound('Chưa có học kỳ hiện tại.'));

    const registration = await this.prisma.registration.findUnique({
      where: { studentId_semesterId: { studentId, semesterId: semester.id } },
      include: { gradeAppeals: { orderBy: { createdAt: 'desc' } } },
    });
    if (!registration || registration.status === RegistrationStatus.CANCELLED) {
      return Result.err(AppError.notFound('Không tìm thấy hồ sơ đồ án trong học kỳ hiện tại.'));
    }
    if (!registration.gradesPublishedAt || registration.scoreFinal === null) {
      return Result.err(AppError.badRequest('Điểm chưa được công bố nên chưa thể nộp phúc khảo.'));
    }

    const appealDeadline = new Date(registration.gradesPublishedAt.getTime() + 7 * 24 * 60 * 60 * 1000);
    if (Date.now() > appealDeadline.getTime()) {
      return Result.err(AppError.badRequest('Đã quá thời hạn 7 ngày kể từ ngày công bố điểm.'));
    }
    if (registration.gradeAppeals.some((appeal) => appeal.status === 'PENDING' || appeal.status === 'PROCESSING')) {
      return Result.err(AppError.conflict('Bạn đã có đơn phúc khảo đang được xử lý.'));
    }

    const appeal = await this.prisma.gradeAppeal.create({
      data: {
        registrationId: registration.id,
        reason: dto.reason.trim(),
        oldScore: registration.scoreFinal,
      },
    });
    this.auditLogsService.record({
      action: 'GRADE_APPEAL_SUBMITTED',
      endpoint: '/api/v1/evaluation/appeals',
      httpMethod: 'POST',
      accountId: user.sub,
      payload: { appealId: appeal.id, registrationId: registration.id },
    });
    return Result.ok(appeal);
  }

  async getMyGradeAppeals(user: AuthenticatedUser): Promise<Result<any[]>> {
    if (!user.studentId) return Result.err(AppError.forbidden('Chỉ sinh viên mới được xem đơn phúc khảo của mình.'));
    const appeals = await this.prisma.gradeAppeal.findMany({
      where: { registration: { studentId: user.studentId } },
      orderBy: { createdAt: 'desc' },
      include: {
        registration: { select: { code: true, topic: { select: { titleVi: true } } } },
      },
    });
    return Result.ok(appeals);
  }

  async getGradeAppealsForReview(user: AuthenticatedUser): Promise<Result<any[]>> {
    const canView =
      user.roles?.includes(ROLES.ADMIN) ||
      user.roles?.includes(ROLES.STAFF) ||
      user.positions?.some((position) => ['FACULTY_DEAN', 'BAN_CHU_NHIEM', 'DEAN'].includes(position));
    if (!canView) {
      return Result.err(AppError.forbidden('Chỉ Giáo vụ Khoa và Ban Chủ nhiệm Khoa được xem đơn phúc khảo.'));
    }

    const semester = await this.prisma.semester.findFirst({
      where: { isCurrent: true },
      orderBy: { startDate: 'desc' },
    });
    if (!semester) return Result.ok([]);

    const appeals = await this.prisma.gradeAppeal.findMany({
      where: { registration: { semesterId: semester.id } },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: {
        registration: {
          select: {
            code: true,
            scoreFinal: true,
            gradesPublishedAt: true,
            student: { select: { code: true, fullName: true } },
            topic: { select: { code: true, titleVi: true } },
          },
        },
      },
    });
    return Result.ok(appeals);
  }

  async resolveGradeAppeal(
    appealId: string,
    dto: ResolveGradeAppealDto,
    user: AuthenticatedUser,
  ): Promise<Result<any>> {
    const isDean = user.positions?.some((position) => ['FACULTY_DEAN', 'BAN_CHU_NHIEM', 'DEAN'].includes(position));
    if (!user.roles?.includes(ROLES.ADMIN) && !isDean) {
      return Result.err(AppError.forbidden('Chỉ Ban Chủ nhiệm Khoa mới được quyết định đơn phúc khảo.'));
    }

    const appeal = await this.prisma.gradeAppeal.findUnique({
      where: { id: appealId },
      include: { registration: true },
    });
    if (!appeal) return Result.err(AppError.notFound('Không tìm thấy đơn phúc khảo.'));
    if (appeal.status !== 'PENDING' && appeal.status !== 'PROCESSING') {
      return Result.err(AppError.conflict('Đơn phúc khảo này đã được giải quyết.'));
    }
    if (dto.decision === 'RESOLVED' && dto.newFinalScore !== undefined) {
      const registration = appeal.registration;
      if (registration.scoreProcess === null || registration.scoreReviewer === null) {
        return Result.err(AppError.badRequest('Không thể tính lại kết quả vì thiếu điểm thành phần.'));
      }
      const newFinalScore = Math.round(dto.newFinalScore * 100) / 100;
      const newCouncilAverage = Math.round(
        ((newFinalScore - Number(registration.scoreProcess) * 0.3 - Number(registration.scoreReviewer) * 0.2) / 0.5) * 100,
      ) / 100;
      if (newCouncilAverage < 0 || newCouncilAverage > 10) {
        return Result.err(AppError.badRequest('Điểm tổng kết mới không tương thích với điểm thành phần hiện có.'));
      }
      const converted = GradeCalculatorHelper.convertToScale4AndLetter(newFinalScore, {
        scoreProcess: Number(registration.scoreProcess),
        scoreReviewer: Number(registration.scoreReviewer),
        scoreCouncilAvg: newCouncilAverage,
      });
      await this.prisma.$transaction(async (tx) => {
        await tx.registration.update({
          where: { id: registration.id },
          data: {
            scoreCouncilAvg: new Prisma.Decimal(newCouncilAverage.toString()),
            scoreFinal: new Prisma.Decimal(newFinalScore.toString()),
            gradeScale4: new Prisma.Decimal(converted.scale4.toString()),
            gradeLetter: converted.letter,
            status: converted.isPassed ? RegistrationStatus.COMPLETED : RegistrationStatus.FAILED,
            gradesPublishedAt: new Date(),
          },
        });
        await tx.gradeAppeal.update({
          where: { id: appealId },
          data: {
            status: 'RESOLVED',
            newScore: new Prisma.Decimal(newFinalScore.toString()),
            resolutionNotes: dto.resolutionNotes.trim(),
            resolvedById: user.sub,
            resolvedAt: new Date(),
          },
        });
      });
    } else {
      await this.prisma.gradeAppeal.update({
        where: { id: appealId },
        data: {
          status: dto.decision,
          resolutionNotes: dto.resolutionNotes.trim(),
          resolvedById: user.sub,
          resolvedAt: new Date(),
        },
      });
    }

    const resolved = await this.prisma.gradeAppeal.findUnique({
      where: { id: appealId },
      include: { registration: { select: { code: true, scoreFinal: true, gradeLetter: true } } },
    });
    this.auditLogsService.record({
      action: 'GRADE_APPEAL_RESOLVED',
      endpoint: `/api/v1/evaluation/appeals/${appealId}/resolve`,
      httpMethod: 'PATCH',
      accountId: user.sub,
      payload: { appealId, decision: dto.decision, newFinalScore: dto.newFinalScore },
    });
    return Result.ok(resolved);
  }

  /**
   * Tính điểm trung bình Hội đồng từ phiếu chấm Rubric của các thành viên.
   * Mỗi thành viên tính trung bình có trọng số theo tiêu chí, sau đó lấy trung bình cộng giữa các thành viên.
   */
  private computeCouncilAverage(
    detailedScores: Array<{
      lecturerId: string;
      score: Prisma.Decimal | number;
      criterion?: { weight?: Prisma.Decimal | number | null } | null;
    }>,
  ): number {
    const byLecturer = new Map<string, Array<{ score: number; weight: number }>>();

    for (const item of detailedScores) {
      const list = byLecturer.get(item.lecturerId) ?? [];
      list.push({
        score: Number(item.score),
        weight: item.criterion?.weight !== undefined && item.criterion?.weight !== null ? Number(item.criterion.weight) : 0,
      });
      byLecturer.set(item.lecturerId, list);
    }

    const memberScores: number[] = [];
    for (const items of byLecturer.values()) {
      const weightSum = items.reduce((acc, cur) => acc + cur.weight, 0);
      if (weightSum > 0) {
        const weightedSum = items.reduce((acc, cur) => acc + cur.score * cur.weight, 0);
        memberScores.push(weightedSum / weightSum);
      } else {
        const simpleSum = items.reduce((acc, cur) => acc + cur.score, 0);
        memberScores.push(simpleSum / items.length);
      }
    }

    if (memberScores.length === 0) return 0;
    const avg = memberScores.reduce((acc, cur) => acc + cur, 0) / memberScores.length;
    return Math.round(avg * 100) / 100;
  }
}
