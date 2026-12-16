'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/feedback/toast-provider';
import { getErrorMessage } from '@/lib/error-message';
import { councilService } from '@/services/council.service';
import { topicService } from '@/services/topic.service';
import { registrationService } from '@/services/registration.service';
import { CouncilItem } from '@/types/council';
import { councilAssignmentBlockReason, CouncilRegistration } from '@/lib/council-assignment';

export function useManagementCouncils() {
  const queryClient = useQueryClient();
  const { success, error } = useToast();

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [targetCouncil, setTargetCouncil] = useState<CouncilItem | null>(null);

  // Form thành lập Hội đồng
  const [councilCode, setCouncilCode] = useState('HD-CNPM-02');
  const [councilName, setCouncilName] = useState('Hội đồng Chấm KLTN Bộ môn CNPM số 2');
  const [defenseDate, setDefenseDate] = useState('2026-06-25');
  const [defenseRoom, setDefenseRoom] = useState('Phòng C103');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('11:30');

  // Form phân công sinh viên
  const [selectedRegIds, setSelectedRegIds] = useState<string[]>([]);

  // Giảng viên được chọn cho Hội đồng
  const [chairmanId, setChairmanId] = useState('');
  const [secretaryId, setSecretaryId] = useState('');
  const [memberId, setMemberId] = useState('');

  // 1. Fetch danh sách Hội đồng từ Backend
  const { data: councils = [], isLoading } = useQuery<CouncilItem[]>({
    queryKey: ['management-councils'],
    queryFn: () => councilService.getCouncils(),
  });

  // 2. Fetch danh sách giảng viên để lập Hội đồng
  const { data: lecturers = [] } = useQuery({
    queryKey: ['management-lecturers-for-councils'],
    queryFn: () => councilService.getLecturers(),
  });

  // 3. Fetch danh sách sinh viên đăng ký đề tài
  const { data: registrations = [], isFetching: isRegistrationsLoading, refetch: refetchRegistrations } = useQuery<CouncilRegistration[]>({
    queryKey: ['management-registrations-for-councils'],
    queryFn: () => registrationService.getAllRegistrations({ limit: 100 }),
  });

  // 4. Fetch danh sách đề tài
  const { data: topics = [] } = useQuery({
    queryKey: ['management-topics-for-councils'],
    queryFn: () => topicService.getTopics(),
  });

  // 5. Mutation tạo Hội đồng
  const createMutation = useMutation({
    mutationFn: (dto: any) => councilService.createCouncil(dto),
    onSuccess: () => {
      success('Thành lập Hội đồng bảo vệ đồ án tốt nghiệp thành công!');
      setIsCreateModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['management-councils'] });
      queryClient.invalidateQueries({ queryKey: ['management-registrations-for-councils'] });
    },
    onError: (err: any) => {
      error(getErrorMessage(err, 'Có lỗi xảy ra khi thành lập Hội đồng.'));
    },
  });

  // 6. Mutation phân công sinh viên vào Hội đồng
  const assignMutation = useMutation({
    mutationFn: ({ councilId, regIds }: { councilId: string; regIds: string[] }) =>
      councilService.assignStudents(councilId, regIds),
    onSuccess: () => {
      success('Phân công sinh viên vào Hội đồng bảo vệ thành công!');
      setIsAssignModalOpen(false);
      setSelectedRegIds([]);
      queryClient.invalidateQueries({ queryKey: ['management-councils'] });
      queryClient.invalidateQueries({ queryKey: ['management-registrations-for-councils'] });
    },
    onError: (err: any) => {
      error(getErrorMessage(err, 'Có lỗi xảy ra khi phân công sinh viên.'));
    },
  });

  const handleOpenAssignModal = (council: CouncilItem) => {
    setTargetCouncil(council);
    setSelectedRegIds([]);
    setIsAssignModalOpen(true);
    refetchRegistrations();
  };

  const handleCreateCouncil = (e: React.FormEvent) => {
    e.preventDefault();
    const finalChairman = chairmanId || lecturers[0]?.id;
    const finalSecretary = secretaryId || lecturers[1]?.id;
    const finalMember = memberId || lecturers[2]?.id;

    if (!finalChairman || !finalSecretary || !finalMember) {
      error('Vui lòng chọn đủ 3 giảng viên (Chủ tịch, Thư ký, Ủy viên).');
      return;
    }
    if (new Set([finalChairman, finalSecretary, finalMember]).size < 3) {
      error('Các thành viên hội đồng phải là 3 giảng viên khác nhau.');
      return;
    }

    const deptId = lecturers.find((l: any) => l.id === finalChairman)?.departmentId || '00000000-0000-0000-0000-000000000001';

    createMutation.mutate({
      code: councilCode,
      name: councilName,
      departmentId: deptId,
      defenseDate,
      defenseRoom,
      startTime,
      endTime,
      members: [
        { lecturerId: finalChairman, role: 'CHAIRMAN' },
        { lecturerId: finalSecretary, role: 'SECRETARY' },
        { lecturerId: finalMember, role: 'MEMBER' },
      ],
    });
  };

  const handleAssignStudents = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetCouncil || selectedRegIds.length === 0) {
      error('Vui lòng chọn ít nhất 1 sinh viên để phân công.');
      return;
    }
    if (isRegistrationsLoading) {
      error('Đang cập nhật danh sách sinh viên, vui lòng thử lại sau.');
      return;
    }
    const invalid = selectedRegIds.find((id) => {
      const registration = registrations.find((item) => item.id === id);
      return !registration || councilAssignmentBlockReason(registration, targetCouncil) !== null;
    });
    if (invalid) {
      error('Danh sách có sinh viên không còn đủ điều kiện. Vui lòng chọn lại.');
      setSelectedRegIds([]);
      refetchRegistrations();
      return;
    }
    assignMutation.mutate({
      councilId: targetCouncil.id,
      regIds: selectedRegIds,
    });
  };

  return {
    councils,
    topics,
    lecturers,
    registrations,
    isRegistrationsLoading,
    isLoading,
    isSubmitting: createMutation.isPending || assignMutation.isPending,
    isCreateModalOpen,
    setIsCreateModalOpen,
    isAssignModalOpen,
    setIsAssignModalOpen,
    targetCouncil,
    councilCode,
    setCouncilCode,
    councilName,
    setCouncilName,
    defenseDate,
    setDefenseDate,
    defenseRoom,
    setDefenseRoom,
    startTime,
    setStartTime,
    endTime,
    setEndTime,
    chairmanId: chairmanId || (lecturers[0]?.id ?? ''),
    setChairmanId,
    secretaryId: secretaryId || (lecturers[1]?.id ?? ''),
    setSecretaryId,
    memberId: memberId || (lecturers[2]?.id ?? ''),
    setMemberId,
    selectedRegIds,
    setSelectedRegIds,
    handleOpenAssignModal,
    handleCreateCouncil,
    handleAssignStudents,
  };
}
