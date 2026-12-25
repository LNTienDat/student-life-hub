-- Public timetable sharing is removed. Preserve timetable rows and all dated adjustments.
DROP INDEX IF EXISTS "NguoiDung_shareToken_key";

ALTER TABLE "NguoiDung"
  DROP COLUMN IF EXISTS "shareHocKy",
  DROP COLUMN IF EXISTS "shareEnabled",
  DROP COLUMN IF EXISTS "shareToken";
