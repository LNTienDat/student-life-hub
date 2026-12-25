const {
  parseVisionInput,
  normalizeReceiptAi,
  normalizeTimetableAi,
  normalizeTranscriptAi,
  extractWithVisionAI,
} = require('../../src/modules/imports/visionOcr.service');

describe('visionOcr.service', () => {
  const sampleBase64 = Buffer.from('fake-jpeg-binary-content').toString('base64');

  test('rejects invalid kind, missing user consent, or invalid mime type', () => {
    expect(() => parseVisionInput({ kind: 'pdf', dongYGuiAI: true, imageBase64: sampleBase64 }))
      .toThrow(/receipt hoặc timetable/);
    expect(() => parseVisionInput({ kind: 'receipt', dongYGuiAI: false, imageBase64: sampleBase64 }))
      .toThrow(/đồng ý gửi ảnh/);
    expect(() => parseVisionInput({ kind: 'receipt', dongYGuiAI: true, mimeType: 'image/gif', imageBase64: sampleBase64 }))
      .toThrow(/JPEG, PNG hoặc WebP/);
  });

  test('strips data URL prefix cleanly and validates base64 image buffer', () => {
    const parsed = parseVisionInput({
      kind: 'timetable',
      dongYGuiAI: true,
      imageBase64: `data:image/png;base64,${sampleBase64}`,
    });
    expect(parsed).toEqual({
      kind: 'timetable',
      mimeType: 'image/png',
      base64Data: sampleBase64,
    });
  });

  test('normalizes AI receipt output and attaches missing-field warnings safely', () => {
    const valid = normalizeReceiptAi({
      loai: 'chi',
      danhMuc: 'an_uong',
      soTien: 3976000,
      ngayGiaoDich: '2016-02-11',
      moTa: '  SG COFFE\n35 Ly Thuong Kiet  ',
      ghiChu: 'Tra gung, Heineken',
    }, 'gemini-3.5-flash-lite');

    expect(valid).toEqual({
      loai: 'chi',
      danhMuc: 'an_uong',
      soTien: '3976000',
      ngayGiaoDich: '2016-02-11',
      moTa: 'SG COFFE 35 Ly Thuong Kiet',
      warnings: [],
      text: 'Tra gung, Heineken',
      nguon: 'ai_vision',
      model: 'gemini-3.5-flash-lite',
    });

    const missing = normalizeReceiptAi({
      loai: 'unknown',
      danhMuc: 'invalid_cat',
      soTien: -50,
      ngayGiaoDich: '2026-02-31',
      moTa: '',
    }, 'gemini-3.5-flash-lite');

    expect(missing.loai).toBe('chi');
    expect(missing.danhMuc).toBe('khac');
    expect(missing.soTien).toBe('');
    expect(missing.ngayGiaoDich).toBe('');
    expect(missing.moTa).toBe('Hóa đơn');
    expect(missing.warnings).toHaveLength(2);
  });

  test('filters invalid timetable rows and preserves clean schedules', () => {
    const result = normalizeTimetableAi({
      rows: [
        { tenMon: 'Chuyển đổi số', thu: 3, gioBatDau: '13:00', gioKetThuc: '17:15', phongHoc: 'I7-03 (học đường)', giangVien: 'ThS. Trương Thanh Thảo' },
        { tenMon: 'Lớp sai thứ', thu: 9, gioBatDau: '07:00', gioKetThuc: '09:00', phongHoc: 'A101', giangVien: '' },
        { tenMon: 'Lớp sai giờ', thu: 2, gioBatDau: '10:00', gioKetThuc: '09:00', phongHoc: 'A101', giangVien: '' },
      ],
    }, 'gemini-3.5-flash-lite');

    expect(result.nguon).toBe('ai_vision');
    expect(result.rows).toEqual([
      {
        tenMon: 'Chuyển đổi số',
        thu: 3,
        gioBatDau: '13:00',
        gioKetThuc: '17:15',
        phongHoc: 'I7-03 (học đường)',
        giangVien: 'ThS. Trương Thanh Thảo',
      },
    ]);
  });

  test('fails with 503 when AI is disabled and succeeds with mocked Gemini response', async () => {
    await expect(extractWithVisionAI(
      { kind: 'receipt', dongYGuiAI: true, imageBase64: sampleBase64 },
      { getAiConfig: () => ({ sanSang: false, model: 'gemini-3.5-flash-lite', key: '' }) }
    )).rejects.toMatchObject({ statusCode: 503, code: 'OCR_AI_NOT_CONFIGURED' });

    const mockFetch = async () => ({
      ok: true,
      json: async () => ({
        candidates: [{
          finishReason: 'STOP',
          content: {
            parts: [{
              text: JSON.stringify({
                loai: 'chi',
                danhMuc: 'an_uong',
                soTien: 54000,
                ngayGiaoDich: '2019-02-18',
                moTa: 'CÀ PHÊ HOÀNG PHÚC',
                ghiChu: 'Cà phê đá, cơm tấm',
              }),
            }],
          },
        }],
      }),
    });

    const receipt = await extractWithVisionAI(
      { kind: 'receipt', dongYGuiAI: true, imageBase64: sampleBase64 },
      {
        getAiConfig: () => ({ sanSang: true, model: 'gemini-3.5-flash-lite', key: 'x'.repeat(30) }),
        fetchImpl: mockFetch,
      }
    );

    expect(receipt.soTien).toBe('54000');
    expect(receipt.ngayGiaoDich).toBe('2019-02-18');
    expect(receipt.moTa).toBe('CÀ PHÊ HOÀNG PHÚC');
    expect(receipt.nguon).toBe('ai_vision');
  });

  test('ignores component scores and accepts only a clearly labelled final-grade column', () => {
    const parsed = parseVisionInput({ kind: 'transcript', dongYGuiAI: true, imageBase64: sampleBase64 });
    expect(parsed.kind).toBe('transcript');

    const normalized = normalizeTranscriptAi({
      rows: [
        {
          tenMon: 'Cơ sở dữ liệu',
          tinChi: 3,
          hocKy: 'HK1 2025-2026',
          diems: [
            { loaiDanhGia: 'Giữa kỳ', diem: '8.5', scale: '10', trongSo: 30 },
            { loaiDanhGia: 'Cuối kỳ', diem: '3.5', scale: '4', trongSo: 70 },
          ],
        },
        {
          tenMon: 'Tiếng Anh 1',
          tinChi: 0,
          hocKy: '',
          diems: [
            { loaiDanhGia: 'Chuyên cần', diem: '10', scale: '10', trongSo: 10 },
            { loaiDanhGia: 'Tổng kết', diem: 'B+', scale: 'letter', trongSo: 100 },
          ],
        },
      ],
    }, 'gemini-3.5-flash-lite');

    expect(normalized.nguon).toBe('ai_vision');
    expect(normalized.rows).toHaveLength(2);
    expect(normalized.rows[0].tongKetDiem10).toBeNull();
    expect(normalized.rows[0].tongKetDiem4).toBeNull();
    expect(normalized.rows[0].diems).toEqual([]);
    expect(normalized.rows[1].tinChi).toBe(3);
    expect(normalized.rows[1].tinChiMacDinh).toBe(true);
    expect(normalized.rows[1].mode).toBe('tong_ket');
    expect(normalized.rows[1].tongKetDiemChu).toBe('B+');
    expect(normalized.rows[1].diems).toEqual([]);
  });

  test('extracts explicit official tongKet summary columns without fabricating component rows', () => {
    const normalized = normalizeTranscriptAi({
      rows: [
        {
          tenMon: 'Nguyên lý hệ điều hành',
          tinChi: 2,
          hocKy: 'HK1-2025',
          tongKet: { diem10: 5.6, diem4: 2, diemChu: 'C', tichLuy: true },
          diems: [],
        },
      ],
    }, 'gemini-3.5-flash-lite');

    expect(normalized.rows[0]).toMatchObject({
      ten: 'Nguyên lý hệ điều hành',
      tinChi: 2,
      mode: 'tong_ket',
      tongKetDiem10: 5.6,
      tongKetDiem4: 2,
      tongKetDiemChu: 'C',
      diems: [],
    });
  });

  test('preserves all OCR summary axes independently, including invalid raw values for field validation', () => {
    const normalized = normalizeTranscriptAi({
      rows: [
        {
          tenMon: 'Lịch sử Đảng cộng sản Việt Nam',
          tinChi: 2,
          hocKy: 'Học kỳ 3 - Năm 2025–2026',
          tongKet: { diem10: '8,8', diem4: '3.5', diemChu: 'B+' },
          diems: [],
        },
        {
          tenMon: 'Dữ liệu cần sửa', tinChi: 2, hocKy: '',
          tongKet: { diem10: '8.1', diem4: '4.5', diemChu: 'C+' }, diems: [],
        },
        {
          tenMon: 'Điểm chữ cần sửa', tinChi: 2, hocKy: '',
          tongKet: { diem10: null, diem4: null, diemChu: 'B++' }, diems: [],
        },
        {
          tenMon: 'Bổ sung cột bị thiếu', tinChi: 2, hocKy: '',
          tongKet: { diem10: '8.8', diem4: null, diemChu: null },
          diems: [
            { loaiDanhGia: 'Tổng kết', diem: '3.5', scale: '4' },
            { loaiDanhGia: 'Điểm tổng kết', diem: 'B+', scale: 'letter' },
          ],
        },
      ],
    }, 'gemini-test');

    expect(normalized.rows[0]).toMatchObject({
      tongKetDiem10: 8.8, tongKetDiem4: 3.5, tongKetDiemChu: 'B+',
      hocKy: 'Học kỳ 3 - Năm 2025–2026',
    });
    expect(normalized.rows[1].tongKetDiem4).toBe('4.5');
    expect(normalized.rows[2].tongKetDiemChu).toBe('B++');
    expect(normalized.rows[3]).toMatchObject({ tongKetDiem10: 8.8, tongKetDiem4: 3.5, tongKetDiemChu: 'B+' });
  });

  test('keeps a labelled final score and drops all component rows, regardless of their weights', () => {
    const normalized = normalizeTranscriptAi({
      rows: [
        {
          tenMon: 'Trí tuệ nhân tạo',
          tinChi: 3,
          hocKy: 'HK1-2025',
          diems: [
            { loaiDanhGia: 'Giữa kỳ', diem: '8.5', scale: '10', trongSo: 0.4 },
            { loaiDanhGia: 'Cuối kỳ', diem: '9.0', scale: '10', trongSo: 0.6 },
            { loaiDanhGia: 'Tổng kết', diem: '8.8', scale: '10', trongSo: 1.0 },
          ],
        },
      ],
    }, 'gemini-3.5-flash-lite');

    expect(normalized.rows[0].tongKetDiem10).toBe(8.8);
    expect(normalized.rows[0].diems).toEqual([]);
  });
});
