'use client';

import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { submissionService, StudentSubmissionItem } from '@/services/submission.service';
import { canReviewSubmission } from '@/lib/student-submission';
import { useToast } from '@/components/feedback/toast-provider';
import { getErrorMessage } from '@/lib/error-message';

export function useLecturerQualify() {
  const queryClient = useQueryClient();
  const [selectedStudent, setSelectedStudent] = useState<StudentSubmissionItem | null>(null);
  const [isQualified, setIsQualified] = useState<boolean | null>(null);
  const [scoreProcess, setScoreProcess] = useState('');
  const [advisorFeedback, setAdvisorFeedback] = useState<string>('');
  const { success, error } = useToast();

  // 1. Fetch danh sách sinh viên đang hướng dẫn
  const { data: submissions = [], isLoading, isError, error: loadError, refetch } = useQuery<StudentSubmissionItem[]>({
    queryKey: ['lecturer-submissions'],
    queryFn: () => submissionService.getAdvisedSubmissions(),
  });
  useEffect(() => {
    if (loadError) error(getErrorMessage(loadError, 'Không tải được danh sách xét duyệt.'));
  }, [loadError, error]);

  // 2. Mutation chốt điều kiện bảo vệ & điểm quá trình
  const qualifyMutation = useMutation({
    mutationFn: () => {
      if (!selectedStudent || !canReviewSubmission(selectedStudent) || isQualified === null) {
        throw new Error('Hồ sơ chưa sẵn sàng để xét duyệt.');
      }
      return submissionService.qualifyDefense(selectedStudent.registrationId, {
        isQualified,
        scoreProcess: Number(scoreProcess),
        advisorFeedback,
      });
    },
    onSuccess: () => {
      success(`Đã cập nhật xét duyệt điều kiện bảo vệ cho sinh viên ${selectedStudent?.studentName}.`);
      setSelectedStudent(null);
      setAdvisorFeedback('');
      queryClient.invalidateQueries({ queryKey: ['lecturer-submissions'] });
      queryClient.invalidateQueries({ queryKey: ['student-my-reg'] });
    },
    onError: (err: unknown) => {
      error(getErrorMessage(err, 'Có lỗi xảy ra khi xét điều kiện bảo vệ.'));
    },
  });

  const handleOpenModal = (sub: StudentSubmissionItem) => {
    if (!canReviewSubmission(sub)) {
      error('Chỉ xét duyệt hồ sơ đang chờ duyệt đã nộp báo cáo toàn văn.');
      return;
    }
    setSelectedStudent(sub);
    setIsQualified(sub.isQualified);
    setScoreProcess(sub.scoreProcess === null ? '' : String(sub.scoreProcess));
    setAdvisorFeedback(sub.advisorFeedback ?? '');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (qualifyMutation.isPending) return;
    if (!selectedStudent || !canReviewSubmission(selectedStudent)) {
      error('Sinh viên phải nộp báo cáo toàn văn trước khi được xét duyệt.');
      return;
    }
    if (isQualified === null) {
      error('Vui lòng chọn quyết định đủ điều kiện hoặc không đạt.');
      return;
    }
    if (scoreProcess.trim() === '' || !Number.isFinite(Number(scoreProcess)) || Number(scoreProcess) < 0 || Number(scoreProcess) > 10) {
      error('Vui lòng nhập điểm quá trình từ 0 đến 10.');
      return;
    }
    if (!advisorFeedback.trim()) {
      error('Vui lòng nhập nhận xét của giảng viên hướng dẫn.');
      return;
    }
    qualifyMutation.mutate();
  };

  return {
    submissions,
    selectedStudent,
    setSelectedStudent,
    isQualified,
    setIsQualified,
    scoreProcess,
    setScoreProcess,
    advisorFeedback,
    setAdvisorFeedback,
    isLoading,
    isError,
    refetch,
    isSubmitting: qualifyMutation.isPending,
    handleOpenModal,
    handleSave,
  };
}
