// ==============================================================================
// MAIN PRISMA DATABASE SEED RUNNER
// Hệ thống Web Quản lý Đồ án Tốt nghiệp UTC2 (UTC2-DAMS)
// ==============================================================================

import path from 'path';
import dotenv from 'dotenv';
import { createPrismaClient } from '../src/database/prisma-client.factory';

import { seedRolesAndPermissions } from './seeds/roles-permissions.seed';
import { seedFacultiesAndDepartments } from './seeds/faculties-departments.seed';
import { seedSemesters } from './seeds/semesters.seed';
import { seedLecturers } from './seeds/lecturers.seed';
import { seedClassesAndStudents } from './seeds/classes-students.seed';
import { seedAccounts } from './seeds/accounts.seed';
import { seedCouncilScenarios } from './seeds/council-scenarios.seed';

// Load .env from multiple probable locations in monorepo
const envPaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../../.env'),
  path.resolve(__dirname, '../../.env'),
  path.resolve(__dirname, '../../../.env'),
  path.resolve(__dirname, '../.env'),
];

for (const p of envPaths) {
  dotenv.config({ path: p });
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('[Seed] DATABASE_URL is required; refusing to use an implicit database.');
}
if (process.env.NODE_ENV === 'production') {
  throw new Error('[Seed] Demo seed is disabled in production.');
}
if (process.env.DEMO_SEED_CONFIRM !== 'development') {
  throw new Error('[Seed] Set DEMO_SEED_CONFIRM=development after verifying the target is a disposable development/test database.');
}

// Sử dụng tập trung 1 factory duy nhất để khởi tạo kết nối DB
const { prisma, pool } = createPrismaClient(connectionString, true);

async function main() {
  console.log('====================================================================');
  console.log('[Seed] STARTING DATABASE SEEDING PROCESS: UTC2-DAMS (SPRINT 1)');
  console.log('====================================================================');

  const startTime = Date.now();

  // 1. Seed Roles & 45+ Permissions
  console.log('\n[Seed] Step 1/6: Seeding RBAC (Roles & Granular Permissions)...');
  const { roleMap } = await seedRolesAndPermissions(prisma);

  // 2. Seed Faculty, Majors & Departments
  console.log('\n[Seed] Step 2/6: Seeding Institutional Structure (Faculty, Majors, Departments)...');
  const { faculty, majorMap, departmentMap } = await seedFacultiesAndDepartments(prisma);

  // 3. Seed Semester & Timelines
  console.log('\n[Seed] Step 3/7: Seeding Semesters & Defense Timelines...');
  const { semester } = await seedSemesters(prisma);

  // 4. Seed Lecturers & Assign HODs
  console.log('\n[Seed] Step 4/7: Seeding Lecturers & Department Heads...');
  const { lecturerMap } = await seedLecturers(prisma, departmentMap);

  // 5. Seed Classes & Students
  console.log('\n[Seed] Step 5/7: Seeding Classes & Student Profiles...');
  const { studentMap } = await seedClassesAndStudents(prisma, majorMap, lecturerMap);

  // 6. Seed Accounts & AccountRoles
  console.log('\n[Seed] Step 6/7: Seeding User Accounts & Scoped Roles...');
  await seedAccounts(prisma, roleMap, faculty.id, departmentMap, lecturerMap, studentMap);

  // 7. Seed Rubrics & Criteria
  console.log('\n[Seed] Step 7/8: Seeding Rubric Sets & Evaluation Criteria...');
  const { seedRubrics } = await import('./seeds/rubrics.seed');
  await seedRubrics(prisma);

  // 8. Seed Topics, Registrations, Progress & Councils
  console.log('\n[Seed] Step 8/8: Seeding Topics, Registrations, Progress & Councils...');
  const { seedTopicsAndRegistrations } = await import('./seeds/topics-registrations.seed');
  await seedTopicsAndRegistrations(prisma, departmentMap, majorMap, lecturerMap, studentMap, semester.id);

  const councilScenarios = await seedCouncilScenarios(prisma, semester.id);
  console.log(`[Seed] Council demo scenarios: ${councilScenarios.created} added, ${councilScenarios.preserved} preserved.`);

  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log('\n====================================================================');
  console.log(`[Seed] DATABASE SEEDING COMPLETED SUCCESSFULLY IN ${duration}s!`);
  console.log('====================================================================');
  console.log('Demo accounts were seeded. Passwords are not written to deployment logs.');
  console.log('====================================================================\n');
}

main()
  .catch((e) => {
    console.error('[Seed Error] Database Seeding Failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
