-- Reconcile and purge any legacy archived finance categories (daAn = true)
-- while preserving exact transaction counts, amounts, and thu/chi totals.

UPDATE "GiaoDich" AS gd
SET "danhMuc" = 'khac'
FROM "DanhMucTaiChinh" AS dm
WHERE gd."idNguoiDung" = dm."idNguoiDung"
  AND gd."loai" = dm."loai"
  AND gd."danhMuc" = dm."ma"
  AND dm."daAn" = true
  AND dm."ma" <> 'khac';

DELETE FROM "NganSach" AS ns
USING "DanhMucTaiChinh" AS dm
WHERE ns."idNguoiDung" = dm."idNguoiDung"
  AND ns."danhMuc" = dm."ma"
  AND dm."loai" = 'chi'
  AND dm."daAn" = true
  AND dm."ma" <> 'khac';

DELETE FROM "DanhMucTaiChinh"
WHERE "daAn" = true
  AND "ma" NOT IN (
    'an_uong', 'hoc_phi', 'tro', 'giai_tri', 'di_lai',
    'luong', 'hoc_bong', 'tro_cap', 'thuong', 'khac'
  );
