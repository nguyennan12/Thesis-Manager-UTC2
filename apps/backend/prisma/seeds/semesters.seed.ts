// ==============================================================================
// SEED MODULE: SEMESTERS & TIMELINES
// Hệ thống Web Quản lý Đồ án Tốt nghiệp UTC2 (UTC2-DAMS)
// ==============================================================================

import { PrismaClient } from '@prisma/client';

export async function seedSemesters(prisma: PrismaClient) {
  console.log('[Seed] Seeding Academic Semester (2026-2027_HK1)...');

  // Lịch demo cho phép kiểm thử đăng ký đến hết tháng 2/2027 (giờ Việt Nam).
  const demoTimeline = {
    endDate: new Date('2027-04-15'),
    topicRegistrationEnd: new Date('2027-02-28T16:59:59.000Z'),
    thesisSubmissionEnd: new Date('2027-03-25T16:59:59.000Z'),
    defenseStart: new Date('2027-04-05T01:00:00.000Z'),
    defenseEnd: new Date('2027-04-12T10:00:00.000Z'),
  };

  const semester = await prisma.$transaction(async (tx) => {
    const currentSemester = await tx.semester.upsert({
      where: { code: '2026-2027_HK1' },
      update: {
        name: 'Học kỳ 1 Năm học 2026-2027',
        academicYear: '2026-2027',
        startDate: new Date('2026-09-01'),
        topicRegistrationStart: new Date('2026-09-10T00:00:00.000Z'),
        ...demoTimeline,
        isCurrent: true,
      },
      create: {
        code: '2026-2027_HK1',
        name: 'Học kỳ 1 Năm học 2026-2027',
        academicYear: '2026-2027',
        startDate: new Date('2026-09-01'),
        topicRegistrationStart: new Date('2026-09-10T00:00:00.000Z'),
        ...demoTimeline,
        isCurrent: true,
      },
    });

    // Keep exactly one current semester so endpoints using isCurrent cannot
    // accidentally select an older semester with no registrations.
    await tx.semester.updateMany({
      where: { id: { not: currentSemester.id }, isCurrent: true },
      data: { isCurrent: false },
    });

    return currentSemester;
  });

  console.log(`[Seed] Current Semester: ${semester.name} (${semester.code})`);
  return { semester };
}
