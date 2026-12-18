const express = require('express');
const xacThuc = require('../../middlewares/auth.middleware');
const { getHolidaysInRange } = require('./vietnamHolidays.service');

const router = express.Router();
router.use(xacThuc);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

router.get('/', async (req, res) => {
  try {
    const { from, to, year } = req.query;
    if (from && !DATE_RE.test(String(from))) {
      return res.status(400).json({ message: 'Tham số from phải theo định dạng YYYY-MM-DD.' });
    }
    if (to && !DATE_RE.test(String(to))) {
      return res.status(400).json({ message: 'Tham số to phải theo định dạng YYYY-MM-DD.' });
    }
    if (from && to && String(from) > String(to)) {
      return res.status(400).json({ message: 'Khoảng ngày tra cứu ngày lễ không hợp lệ.' });
    }
    let parsedYear;
    if (year !== undefined && year !== '') {
      parsedYear = Number(year);
      if (!Number.isInteger(parsedYear) || parsedYear < 1900 || parsedYear > 2200) {
        return res.status(400).json({ message: 'Năm tra cứu ngày lễ không hợp lệ.' });
      }
    }
    const payload = await getHolidaysInRange({
      from: from ? String(from) : undefined,
      to: to ? String(to) : undefined,
      year: parsedYear,
    });
    res.json(payload);
  } catch {
    res.status(500).json({ message: 'Chưa tải được dữ liệu ngày lễ.' });
  }
});

module.exports = router;
