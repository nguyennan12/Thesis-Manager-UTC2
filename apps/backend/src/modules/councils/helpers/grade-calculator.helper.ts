// ==============================================================================
// GRADE CALCULATOR HELPER (BR-C5 & BR-C6: Standard UTC2 Final Grade Computation)
// ==============================================================================

export interface GradeConversionResult {
  scale4: number;
  letter: string;
  isPassed: boolean;
}

export interface ComponentScoresInput {
  scoreProcess?: number | null;
  scoreReviewer?: number | null;
  scoreCouncilAvg?: number | null;
}

export class GradeCalculatorHelper {
  static readonly MIN_PASS_SCORE = 5.0;

  /**
   * Kiểm tra điểm liệt thành phần: bất kỳ đầu điểm thành phần nào < 5.0 đều không đạt.
   */
  static hasFailingComponentScore(components?: ComponentScoresInput): boolean {
    if (!components) return false;
    const values = [
      components.scoreProcess,
      components.scoreReviewer,
      components.scoreCouncilAvg,
    ];
    return values.some(
      (value) => value !== undefined && value !== null && Number(value) < this.MIN_PASS_SCORE,
    );
  }

  /**
   * BR-C5: Tính điểm tổng kết theo công thức chuẩn:
   * Điểm tổng kết = (GVHD * 30%) + (GVPB * 20%) + (Hội đồng * 50%)
   */
  static calculateFinalScore(
    scoreProcess: number,
    scoreReviewer: number,
    scoreCouncilAvg: number,
  ): number {
    const finalScore = scoreProcess * 0.3 + scoreReviewer * 0.2 + scoreCouncilAvg * 0.5;
    return Math.round(finalScore * 100) / 100;
  }

  /**
   * BR-C6: Quy đổi điểm hệ 10 sang thang điểm 4 và điểm chữ theo Quy chế UTC2.
   * Áp dụng điểm liệt thành phần: nếu bất kỳ thành phần nào < 5.0 thì trượt (F, 0.0).
   */
  static convertToScale4AndLetter(
    score10: number,
    components?: ComponentScoresInput,
  ): GradeConversionResult {
    const rounded = Math.round(score10 * 100) / 100;

    if (this.hasFailingComponentScore(components) || rounded < this.MIN_PASS_SCORE) {
      return { scale4: 0.0, letter: 'F', isPassed: false };
    }

    if (rounded >= 8.5) {
      return { scale4: 4.0, letter: 'A', isPassed: true };
    }
    if (rounded >= 8.0) {
      return { scale4: 3.5, letter: 'B+', isPassed: true };
    }
    if (rounded >= 7.0) {
      return { scale4: 3.0, letter: 'B', isPassed: true };
    }
    if (rounded >= 6.5) {
      return { scale4: 2.5, letter: 'C+', isPassed: true };
    }
    if (rounded >= 5.5) {
      return { scale4: 2.0, letter: 'C', isPassed: true };
    }
    return { scale4: 1.5, letter: 'D+', isPassed: true };
  }
}
