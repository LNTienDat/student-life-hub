const { diemThanhPhanKhongConHoTro } = require('../../src/modules/academic/academic.controller');

describe('legacy component-grade API', () => {
  test('rejects adding, editing, and predicting component grades with an actionable response', () => {
    const response = {
      statusCode: 200,
      payload: null,
      status(code) { this.statusCode = code; return this; },
      json(payload) { this.payload = payload; return this; },
    };

    diemThanhPhanKhongConHoTro({}, response);

    expect(response.statusCode).toBe(410);
    expect(response.payload.message).toMatch(/chỉ nhận điểm tổng kết/i);
  });
});
