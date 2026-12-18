ALTER TABLE "Deadline" ADD COLUMN "idYeuCauTao" TEXT;

CREATE UNIQUE INDEX "Deadline_idNguoiDung_idYeuCauTao_key" ON "Deadline"("idNguoiDung", "idYeuCauTao");
