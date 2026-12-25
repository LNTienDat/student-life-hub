const express = require('express');
const router = express.Router();
const { validateId } = require('../../utils/validation.util');
for (const key of ['id', 'idMonHoc', 'idDeadline']) router.param(key, validateId);
const xacThuc = require('../../middlewares/auth.middleware');
const {
  themMonHoc,
  layDanhSachMonHoc,
  suaMonHoc,
  xoaMonHoc,
  diemThanhPhanKhongConHoTro,
  xoaDiem,
  tinhGPA,
  canhBaoMonNguyCo,
  xuatBangDiemPDF,
  nhapHangLoatMonVaDiem,
} = require('./academic.controller');

router.use(xacThuc);

router.post('/mon-hoc', themMonHoc);
router.post('/mon-hoc/import-batch', nhapHangLoatMonVaDiem);
router.get('/mon-hoc', layDanhSachMonHoc);
router.put('/mon-hoc/:id', suaMonHoc);
router.delete('/mon-hoc/:id', xoaMonHoc);
router.post('/diem', diemThanhPhanKhongConHoTro);
router.post('/mon-hoc/:idMonHoc/diem', diemThanhPhanKhongConHoTro);
router.put('/diem/:id', diemThanhPhanKhongConHoTro);
router.delete('/diem/:id', xoaDiem);
router.get('/gpa', tinhGPA);
router.post('/mon-hoc/:idMonHoc/du-doan', diemThanhPhanKhongConHoTro);
router.get('/canh-bao', canhBaoMonNguyCo);
router.get('/xuat-bang-diem', xuatBangDiemPDF);

module.exports = router;
