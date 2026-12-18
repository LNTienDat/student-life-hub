-- CreateIndex
CREATE INDEX IF NOT EXISTS "Deadline_hanChot_idx" ON "Deadline"("hanChot");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "GiaoDich_idNguoiDung_loai_ngayGiaoDich_idx" ON "GiaoDich"("idNguoiDung", "loai", "ngayGiaoDich");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "GiaoDich_idNguoiDung_loai_danhMuc_idx" ON "GiaoDich"("idNguoiDung", "loai", "danhMuc");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "NganSach_thang_nam_idx" ON "NganSach"("thang", "nam");
