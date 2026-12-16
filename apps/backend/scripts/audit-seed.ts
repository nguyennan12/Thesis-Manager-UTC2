/** Read-only audit of the connected development/test database. */
import path from 'path';
import dotenv from 'dotenv';
import { Client } from 'pg';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query('BEGIN READ ONLY');
    const identity = await client.query('SELECT current_database() AS database, current_schema() AS schema');
    console.log(JSON.stringify({ connection: identity.rows[0] }));

    const tables = await client.query<{ table_name: string }>(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name",
    );
    for (const { table_name } of tables.rows) {
      const quotedName = '"' + table_name.replace(/"/g, '""') + '"';
      const result = await client.query<{ count: string }>(`SELECT count(*)::text AS count FROM public.${quotedName}`);
      console.log(JSON.stringify({ table: table_name, count: Number(result.rows[0].count) }));
    }

    const checks: Record<string, string> = {
      registration_topic_semester_mismatch: 'SELECT count(*)::text AS count FROM registrations r JOIN topics t ON t.id = r.topic_id WHERE r.semester_id <> t.semester_id',
      registration_council_semester_mismatch: 'SELECT count(*)::text AS count FROM registrations r JOIN councils c ON c.id = r.council_id WHERE r.semester_id <> c.semester_id',
      council_outside_semester: 'SELECT count(*)::text AS count FROM councils c JOIN semesters s ON s.id = c.semester_id WHERE c.defense_date < s.start_date OR c.defense_date > s.end_date',
      grade_formula_mismatch: 'SELECT count(*)::text AS count FROM registrations WHERE score_final IS NOT NULL AND (score_process IS NULL OR score_reviewer IS NULL OR score_council_avg IS NULL OR abs(score_final - round(score_process * 0.3 + score_reviewer * 0.2 + score_council_avg * 0.5, 2)) > 0.01)',
      published_before_submission: 'SELECT count(*)::text AS count FROM registrations WHERE grades_published_at IS NOT NULL AND (submitted_at IS NULL OR grades_published_at < submitted_at)',
      progress_reviewer_not_advisor: 'SELECT count(*)::text AS count FROM progress_reports p JOIN registrations r ON r.id = p.registration_id WHERE p.reviewer_lecturer_id <> r.advisor_lecturer_id',
      unscored_completed_registration: "SELECT count(*)::text AS count FROM registrations r WHERE r.status IN ('COMPLETED', 'DEFENDED', 'FAILED') AND NOT EXISTS (SELECT 1 FROM detailed_scores d WHERE d.registration_id = r.id)",
    };
    for (const [check, sql] of Object.entries(checks)) {
      const result = await client.query<{ count: string }>(sql);
      console.log(JSON.stringify({ check, count: Number(result.rows[0].count) }));
    }
    await client.query('ROLLBACK');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(`[Seed audit] ${error.code ?? 'ERROR'}: ${error.message || 'database connection failed'}`);
  process.exitCode = 1;
});
