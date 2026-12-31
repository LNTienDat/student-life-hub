ALTER TABLE "GiaoDich" ADD COLUMN "idYeuCauTao" TEXT, ADD COLUMN "dauVanTayTao" TEXT;
ALTER TABLE "Deadline" ADD COLUMN "dauVanTayTao" TEXT;
CREATE UNIQUE INDEX "GiaoDich_idNguoiDung_idYeuCauTao_key" ON "GiaoDich"("idNguoiDung", "idYeuCauTao");
