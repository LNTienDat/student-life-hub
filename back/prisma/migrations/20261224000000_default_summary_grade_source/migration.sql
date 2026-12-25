-- New courses use final grades. Preserve the source of existing legacy rows.
ALTER TABLE "MonHoc" ALTER COLUMN "nguonDiem" SET DEFAULT 'tong_ket';
