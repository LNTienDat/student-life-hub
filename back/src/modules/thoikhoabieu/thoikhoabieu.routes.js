const express = require('express');
const router = express.Router();
const { validateId } = require('../../utils/validation.util');
for (const key of ['id', 'idMonHoc', 'idDeadline', 'idDieuChinh']) router.param(key, validateId);
const xacThuc = require('../../middlewares/auth.middleware');
const {
  themBuoiHoc,
  layThoiKhoaBieu,
  suaBuoiHoc,
  xoaBuoiHoc,
  xoaNhieuBuoiHoc,
} = require('./thoikhoabieu.controller');

// Các route bên dưới đều cần đăng nhập
router.use(xacThuc);

const { datDieuChinh, xoaDieuChinh } = require('./adjustments.controller');
router.put('/:id/dieu-chinh', datDieuChinh);
router.delete('/dieu-chinh/:idDieuChinh', xoaDieuChinh);
router.post('/xoa-nhieu', xoaNhieuBuoiHoc);
router.post('/', themBuoiHoc);
router.get('/', layThoiKhoaBieu);
router.put('/:id', suaBuoiHoc);
router.delete('/:id', xoaBuoiHoc);

module.exports = router;
