const { normalizeSemester } = require('../../utils/semester.util');

const DAY_LABELS = {
  2: 'Thứ 2',
  3: 'Thứ 3',
  4: 'Thứ 4',
  5: 'Thứ 5',
  6: 'Thứ 6',
  7: 'Thứ 7',
  8: 'Chủ nhật',
};

function overlaps(a, b) {
  return a.thu === b.thu && (!a.hocKy || !b.hocKy || normalizeSemester(a.hocKy) === normalizeSemester(b.hocKy)) && a.gioBatDau < b.gioKetThuc && a.gioKetThuc > b.gioBatDau;
}

function findOverlap(target, others = []) {
  return others.find((other) => overlaps(target, other)) || null;
}

function formatConflictMessage(conflict) {
  const day = DAY_LABELS[Number(conflict?.thu)] || `Thứ ${conflict?.thu || '?'}`;
  return `Trùng ${conflict?.tenMon || 'buổi học'} · ${day}, ${conflict?.gioBatDau || ''}–${conflict?.gioKetThuc || ''}`;
}

module.exports = { overlaps, findOverlap, formatConflictMessage };
