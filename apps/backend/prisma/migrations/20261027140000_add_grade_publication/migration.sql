ALTER TABLE "registrations"
ADD COLUMN IF NOT EXISTS "grades_published_at" TIMESTAMPTZ;
