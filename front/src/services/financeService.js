import api from './api';

export const financeService = {
  layDanhSachGiaoDich: (params = {}, config = {}) => {
    const q = new URLSearchParams(params).toString();
    return api.get(`/finance/giao-dich?${q}`, config);
  },
  layNhomGiaoDich: (params = {}, config = {}) => {
    const q = new URLSearchParams(params).toString();
    return api.get(`/finance/giao-dich-nhom?${q}`, config);
  },
  themGiaoDich: (data) => api.post('/finance/giao-dich', data),
  suaGiaoDich: (id, data) => api.put(`/finance/giao-dich/${id}`, data),
  xoaGiaoDich: (id) => api.delete(`/finance/giao-dich/${id}`),

  layThongKe: (thang, nam, config = {}) => {
    const q = thang && nam ? `?thang=${thang}&nam=${nam}` : '';
    return api.get(`/finance/thong-ke${q}`, config);
  },
  layNganSach: (thang, nam, config = {}) => {
    const q = thang && nam ? `?thang=${thang}&nam=${nam}` : '';
    return api.get(`/finance/ngan-sach${q}`, config);
  },
  xoaNganSach: id => api.delete('/finance/ngan-sach/'+id),
  datNganSach: (data) => api.post('/finance/ngan-sach', data),
  layXuHuong: async (soThang = 3, thang, nam, config = {}) => {
    const params = new URLSearchParams({ soThang, nhom: 'nua-thang' });
    if (thang && nam) { params.set('thang', thang); params.set('nam', nam); }
    const response = await api.get(`/finance/xu-huong?${params}`, config);
    const rows = response.data.xuHuong;
    if (!rows?.length || rows[0].ngayBatDau != null) return response;

    // Older servers return monthly totals. Request actual totals for each date range.
    const periods = rows.flatMap(row => {
      const [month, year] = row.thang.split('/').map(Number);
      const prefix = `${year}-${String(month).padStart(2, '0')}-`;
      const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
      return [1, 15].map(start => {
        const end = start === 1 ? 14 : lastDay;
        return { thang: row.thang, ngayBatDau: start, khoang: `${start}–${end}/${row.thang}`,
          tuNgay: prefix + String(start).padStart(2, '0'), denNgay: prefix + end };
      });
    });
    const xuHuong = await Promise.all(periods.map(async ({ tuNgay, denNgay, ...period }) => {
      const { data } = await financeService.layNhomGiaoDich({ tuNgay, denNgay }, config);
      return { ...period, thu: data.tongThu, chi: data.tongChi };
    }));
    return { ...response, data: { ...response.data, xuHuong } };
  },
  layDuBao: (thang, nam, config = {}) => {
    const q = thang && nam ? `?thang=${thang}&nam=${nam}` : '';
    return api.get(`/finance/du-bao${q}`, config);
  },
  xuatBaoCaoExcel: (thang, nam) => {
    const q = thang && nam ? `?thang=${thang}&nam=${nam}` : '';
    return api.get(`/finance/xuat-bao-cao${q}`, { responseType: 'blob', timeout: 60000 });
  },
};

export default financeService;
