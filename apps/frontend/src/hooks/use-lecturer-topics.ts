'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { topicService } from '@/services/topic.service';
import { TopicItem, CreateTopicInput } from '@/types/topic';
import { academicService } from '@/services/academic.service';
import { useAuthStore } from '@/stores/use-auth-store';
import { useToast } from '@/components/feedback/toast-provider';
import { getErrorMessage } from '@/lib/error-message';

export function useLecturerTopics() {
  const queryClient = useQueryClient();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [titleVi, setTitleVi] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [description, setDescription] = useState('');
  const [objectives, setObjectives] = useState('');
  const [expectedResults, setExpectedResults] = useState('');
  const [requiredSkills, setRequiredSkills] = useState('');
  const [maxStudents, setMaxStudents] = useState(2);
  const { success, error } = useToast();
  const user = useAuthStore((state) => state.user);
  const [majorId, setMajorId] = useState('');
  const draftId = useRef<string | null>(null);
  const majorsQuery = useQuery({
    queryKey: ['topic-form-majors', user?.lecturer?.facultyId],
    queryFn: () => academicService.getMajors(user?.lecturer?.facultyId),
    enabled: isModalOpen,
  });
  const majors = majorsQuery.data || [];
  useEffect(() => {
    if (majorsQuery.error) error(getErrorMessage(majorsQuery.error, 'Không tải được ngành đào tạo. Vui lòng thử lại.'));
  }, [majorsQuery.error, error]);

  // 1. Fetch danh sách đề tài của giảng viên
  const { data: topics = [], isLoading } = useQuery<TopicItem[]>({
    queryKey: ['lecturer-my-topics'],
    queryFn: () => topicService.getTopics(),
  });

  // 2. Mutation tạo đề xuất đề tài mới
  const createMutation = useMutation({
    mutationFn: async () => {
      const input: CreateTopicInput = {
        titleVi: titleVi.trim(), titleEn: titleEn.trim() || undefined,
        description: description.trim(), objectives: objectives.trim(),
        expectedResults: expectedResults.trim() || undefined,
        requirements: requiredSkills.trim() || undefined,
        majorId, maxStudents: Number(maxStudents), topicType: 'MAJOR',
      };
      if (draftId.current) {
        await topicService.updateTopic(draftId.current, input);
      } else {
        const created = await topicService.createTopic(input);
        draftId.current = created.id;
      }
      await topicService.submitTopic(draftId.current);
    },
    onSuccess: () => {
      success('Đã gửi đề tài đến Trưởng bộ môn thẩm định.');
      draftId.current = null;
      setMajorId('');
      setIsModalOpen(false);
      setTitleVi('');
      setTitleEn('');
      setDescription('');
      setObjectives('');
      setExpectedResults('');
      setRequiredSkills('');
      queryClient.invalidateQueries({ queryKey: ['lecturer-my-topics'] });
    },
    onError: (err: any) => {
      error(getErrorMessage(err, 'Không thể gửi đề tài. Vui lòng thử lại.') + (draftId.current ? '\nĐề tài đã lưu nháp; gửi lại sẽ tiếp tục với bản nháp này.' : ''));
      queryClient.invalidateQueries({ queryKey: ['lecturer-my-topics'] });
    },
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleVi.trim() || !description.trim() || !objectives.trim()) {
      error('Vui lòng nhập tên đề tài, mô tả và mục tiêu cần đạt.');
      return;
    }
    if (titleVi.trim().length > 300 || titleEn.trim().length > 300) {
      error('Tên đề tài tối đa 300 ký tự.');
      return;
    }
    if (!majorId || !majors.some((major) => major.id === majorId)) {
      error('Vui lòng chọn ngành đào tạo áp dụng cho đề tài.');
      return;
    }
    if (![1, 2].includes(Number(maxStudents))) {
      error('Số lượng sinh viên phải từ 1 đến 2.');
      return;
    }
    createMutation.mutate();
  };

  return {
    topics,
    isModalOpen,
    setIsModalOpen,
    titleVi,
    setTitleVi,
    titleEn,
    setTitleEn,
    description,
    setDescription,
    objectives,
    setObjectives,
    expectedResults,
    setExpectedResults,
    requiredSkills,
    setRequiredSkills,
    maxStudents,
    setMaxStudents,
    majorId,
    setMajorId,
    majors,
    isMajorsLoading: majorsQuery.isLoading,
    isMajorsError: majorsQuery.isError,
    reloadMajors: majorsQuery.refetch,
    isLoading,
    isSubmitting: createMutation.isPending,
    handleCreate,
  };
}
