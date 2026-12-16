// ==============================================================================
// EVALUATION CONTROLLER (2 Endpoints: Submit Rubric Scores & Calculate Final Grades)
// ==============================================================================

import {
  Body,
  Controller,
  Get,
  Patch,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../../common/interfaces/jwt-payload.interface';
import { EvaluationService } from '../services/evaluation.service';
import { SubmitDetailedScoreDto } from '../dto/evaluation.dto';
import { CreateGradeAppealDto, ResolveGradeAppealDto } from '../dto/grade-appeal.dto';

@ApiTags('Councils - Chấm điểm & Đánh giá')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('evaluation')
export class EvaluationController {
  constructor(private readonly evaluationService: EvaluationService) {}

  @Post('scores')
  @RequirePermissions('scores:input_council')
  @ApiOperation({ summary: 'Thành viên Hội đồng nhập điểm chi tiết theo tiêu chí Rubric' })
  @ApiResponse({ status: 200, description: 'Lưu điểm tiêu chí thành công' })
  async submitScores(
    @Body() dto: SubmitDetailedScoreDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.evaluationService.submitDetailedScores(dto, user);
    return result.unwrap();
  }

  @Get('results')
  @ApiOperation({ summary: 'Giáo vụ xem bảng tổng hợp điểm học kỳ hiện tại' })
  async getCurrentSemesterResults(@CurrentUser() user: AuthenticatedUser) {
    const result = await this.evaluationService.getCurrentSemesterResults(user);
    return result.unwrap();
  }

  @Get('my-appeals')
  @RequirePermissions('complaints:create')
  @ApiOperation({ summary: 'Sinh viên xem lịch sử đơn phúc khảo của mình' })
  async getMyGradeAppeals(@CurrentUser() user: AuthenticatedUser) {
    const result = await this.evaluationService.getMyGradeAppeals(user);
    return result.unwrap();
  }

  @Get('appeals')
  @ApiOperation({ summary: 'Giáo vụ và Ban Chủ nhiệm Khoa xem hàng đợi đơn phúc khảo' })
  async getGradeAppealsForReview(@CurrentUser() user: AuthenticatedUser) {
    const result = await this.evaluationService.getGradeAppealsForReview(user);
    return result.unwrap();
  }

  @Post('appeals')
  @RequirePermissions('complaints:create')
  @ApiOperation({ summary: 'Sinh viên nộp đơn khiếu nại/phúc khảo trong 7 ngày từ ngày công bố điểm' })
  async createGradeAppeal(
    @Body() dto: CreateGradeAppealDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.evaluationService.createGradeAppeal(dto, user);
    return result.unwrap();
  }

  @Patch('appeals/:appealId/resolve')
  @RequirePermissions('complaints:resolve')
  @ApiOperation({ summary: 'Ban Chủ nhiệm Khoa giải quyết đơn phúc khảo' })
  async resolveGradeAppeal(
    @Param('appealId') appealId: string,
    @Body() dto: ResolveGradeAppealDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.evaluationService.resolveGradeAppeal(appealId, dto, user);
    return result.unwrap();
  }

  @Post(':regId/publish')
  @RequirePermissions('scores:publish')
  @ApiOperation({ summary: 'Giáo vụ công bố điểm chính thức cho sinh viên' })
  async publishFinalGrade(
    @Param('regId') regId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.evaluationService.publishFinalGrade(regId, user);
    return result.unwrap();
  }

  @Post(':regId/calculate-final')
  @RequirePermissions('scores:calculate_final')
  @ApiOperation({ summary: 'Tính điểm tổng kết (30% GVHD + 20% GVPB + 50% HĐ) và quy đổi điểm chữ UTC2' })
  async calculateFinalGrade(
    @Param('regId') regId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.evaluationService.calculateFinalGrade(regId, user);
    return result.unwrap();
  }
}
