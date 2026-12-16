import path from 'path';
import dotenv from 'dotenv';
import assert from 'node:assert/strict';
import { createPrismaClient } from '../src/database/prisma-client.factory';
import { seedCouncilScenarios } from '../prisma/seeds/council-scenarios.seed';
import { auditCouncilScenarios } from '../prisma/seeds/audit-council-scenarios';

dotenv.config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });
dotenv.config({ path: path.resolve(__dirname, '../.env'), quiet: true });
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is required.');
const target = new URL(connectionString);
if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)) {
  throw new Error('This additive demo seed is restricted to a local development database.');
}
if (process.env.DEMO_SEED_CONFIRM !== 'development') throw new Error('Set DEMO_SEED_CONFIRM=development to add local demo scenarios.');
const { prisma, pool } = createPrismaClient(connectionString);

async function main() {
  const before = await prisma.registration.findMany({ where: { NOT: { code: { startsWith: 'DEMO-REG-' } } }, orderBy: { id: 'asc' } });
  const demoBefore = await prisma.registration.findMany({ where: { code: { startsWith: 'DEMO-REG-' } }, orderBy: { id: 'asc' } });
  const summary = await seedCouncilScenarios(prisma);
  const after = await prisma.registration.findMany({ where: { id: { in: before.map((registration) => registration.id) } }, orderBy: { id: 'asc' } });
  assert.equal(JSON.stringify(after), JSON.stringify(before), 'Existing registrations must remain unchanged.');
  const demoAfter = await prisma.registration.findMany({ where: { id: { in: demoBefore.map((registration) => registration.id) } }, orderBy: { id: 'asc' } });
  const businessFields = (rows: typeof demoBefore) => rows.map(({ createdAt, updatedAt, ...fields }) => fields);
  assert.equal(JSON.stringify(businessFields(demoAfter)), JSON.stringify(businessFields(demoBefore)), 'Demo business states and scores must remain unchanged.');
  const audit = await auditCouncilScenarios(prisma);
  assert.deepEqual(audit.issues, [], 'Demo lifecycle audit must pass.');
  const { scenarios, ...counts } = summary;
  console.log(JSON.stringify({ database: `${target.hostname}${target.pathname}`, originalRegistrationsPreserved: before.length, ...counts, audit }, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await prisma.$disconnect();
  await pool.end();
});
