-- DropForeignKey
ALTER TABLE IF EXISTS "DeadlineNhom" DROP CONSTRAINT IF EXISTS "DeadlineNhom_nhomId_fkey";

-- DropForeignKey
ALTER TABLE IF EXISTS "DeadlineNhom" DROP CONSTRAINT IF EXISTS "DeadlineNhom_taoBoiId_fkey";

-- DropForeignKey
ALTER TABLE IF EXISTS "NhomHocTap" DROP CONSTRAINT IF EXISTS "NhomHocTap_truongNhomId_fkey";

-- DropForeignKey
ALTER TABLE IF EXISTS "ThanhVienNhom" DROP CONSTRAINT IF EXISTS "ThanhVienNhom_nguoiDungId_fkey";

-- DropForeignKey
ALTER TABLE IF EXISTS "ThanhVienNhom" DROP CONSTRAINT IF EXISTS "ThanhVienNhom_nhomId_fkey";

-- DropForeignKey
ALTER TABLE IF EXISTS "TienDoDeadlineNhom" DROP CONSTRAINT IF EXISTS "TienDoDeadlineNhom_deadlineNhomId_fkey";

-- DropForeignKey
ALTER TABLE IF EXISTS "TienDoDeadlineNhom" DROP CONSTRAINT IF EXISTS "TienDoDeadlineNhom_nguoiDungId_fkey";

-- DropTable
DROP TABLE IF EXISTS "TienDoDeadlineNhom";

-- DropTable
DROP TABLE IF EXISTS "DeadlineNhom";

-- DropTable
DROP TABLE IF EXISTS "ThanhVienNhom";

-- DropTable
DROP TABLE IF EXISTS "NhomHocTap";
