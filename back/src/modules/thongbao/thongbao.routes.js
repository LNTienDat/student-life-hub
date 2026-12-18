const express = require('express');
const router = express.Router();
const xacThuc = require('../../middlewares/auth.middleware');
const { gioiHanTestCron } = require('../../middlewares/rateLimit.middleware');
const { layThongBao, testCronDeadline, testCronNganSach } = require('./thongbao.controller');

router.use(xacThuc);

function blockTestCronInProduction(req, res, next) {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_TEST_CRON !== 'true') {
    return res.status(404).json({ message: 'Endpoint không khả dụng trên môi trường production.' });
  }
  return next();
}

router.get('/', layThongBao);
router.post('/test-cron/deadline', blockTestCronInProduction, gioiHanTestCron, testCronDeadline);
router.post('/test-cron/ngan-sach', blockTestCronInProduction, gioiHanTestCron, testCronNganSach);

module.exports = router;
module.exports.blockTestCronInProduction = blockTestCronInProduction;
