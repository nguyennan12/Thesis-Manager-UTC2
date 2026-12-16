BEGIN;

DROP TABLE IF EXISTS "plagiarism_results";

-- Role permission links are removed through their ON DELETE CASCADE relation.
DELETE FROM "permissions"
WHERE "code" IN ('thesis_reports:check_plagiarism', 'thesis_reports:view_plagiarism');

UPDATE "permissions"
SET "description" = 'Cấu hình tham số động (công thức điểm).', "updated_at" = CURRENT_TIMESTAMP
WHERE "code" = 'settings:manage';

UPDATE "permissions"
SET "description" = 'GVHD đánh giá và xác nhận đủ/không đủ điều kiện bảo vệ.', "updated_at" = CURRENT_TIMESTAMP
WHERE "code" = 'thesis_reports:qualify_defense';

-- Remove the obsolete phrase from demo feedback without changing grades or decisions.
UPDATE "registrations"
SET "advisor_feedback" = regexp_replace(
  "advisor_feedback", ', tỷ lệ đạo văn [0-9]+([.][0-9]+)?% đạt chuẩn', '', 'gi'
), "updated_at" = CURRENT_TIMESTAMP
WHERE "advisor_feedback" ~* ', tỷ lệ đạo văn [0-9]+([.][0-9]+)?% đạt chuẩn';

COMMIT;
