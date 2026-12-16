import { IsIn, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreateGradeAppealDto {
  @IsString()
  @MinLength(10, { message: 'Lý do phúc khảo cần ít nhất 10 ký tự.' })
  @MaxLength(2000, { message: 'Lý do phúc khảo không được vượt quá 2000 ký tự.' })
  reason!: string;
}

export class PublishGradeDto {
  @IsString()
  registrationId!: string;
}

export class ResolveGradeAppealDto {
  @IsIn(['RESOLVED', 'REJECTED'])
  decision!: 'RESOLVED' | 'REJECTED';

  @IsString()
  @MinLength(10, { message: 'Phản hồi cần ít nhất 10 ký tự.' })
  @MaxLength(2000)
  resolutionNotes!: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10)
  newFinalScore?: number;
}
