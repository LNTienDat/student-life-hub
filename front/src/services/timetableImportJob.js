// One account-scoped draft. Route changes only unsubscribe the view, never cancel OCR.
function sortTimetableRows(rows = []) {
  return [...rows].sort((a, b) => {
    const thuDiff = (Number(a?.thu) || 99) - (Number(b?.thu) || 99);
    if (thuDiff !== 0) return thuDiff;
    return String(a?.gioBatDau || '').localeCompare(String(b?.gioBatDau || ''));
  });
}

export function createTimetableImportJob(recognize, urls = URL) {
  let state = { open: false, semester: null, rows: [], text: '', image: '', file: null, busy: false, progress: 0, message: '', lastErrorMode: null };
  let version = 0, controller;
  const listeners = new Set();
  const update = patch => { state = { ...state, ...patch }; listeners.forEach(fn => fn()); };
  const cancel = () => { version++; controller?.abort(); update({ busy: false, message: 'Đã dừng đọc ảnh.' }); };
  return {
    snapshot: () => state,
    subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    set: (key, value) => update({ [key]: typeof value === 'function' ? value(state[key]) : value }),
    cancel,
    async read(file, semester, knownSubjects = [], { preserveDraft = false } = {}) {
      controller?.abort(); const current = ++version; controller = new AbortController();
      const sameFile = preserveDraft || (file === state.file && state.rows.length > 0);
      if (!sameFile) {
        if (state.image) urls.revokeObjectURL(state.image);
        update({ open: true, semester, rows: [], text: '', image: urls.createObjectURL(file), file, busy: true, progress: 0, message: '', lastErrorMode: null });
      } else {
        update({ open: true, semester, busy: true, progress: 0, message: 'Đang đọc lại ảnh trên thiết bị…', lastErrorMode: null });
      }
      try {
        const result = await recognize(file, { knownSubjects, signal: controller.signal,
          onProgress: progress => { if (current === version) update({ progress }); } });
        if (current !== version) return false;
        const sortedRows = sortTimetableRows(result.rows);
        update({ rows: sortedRows, text: result.text, lastErrorMode: null, message: sortedRows.length ? `Đã nhận ${sortedRows.length} buổi. Kiểm tra từng buổi trước khi lưu.` : 'Chưa nhận ra buổi học. Thử ảnh rõ hơn, dùng chế độ Trực tuyến hoặc thêm dòng.' });
        return true;
      } catch (error) {
        if (current === version) update({ lastErrorMode: 'local', message: error.message || 'Không đọc được ảnh trên thiết bị. Hãy thử lại hoặc chọn chế độ Trực tuyến.' });
        return false;
      } finally { if (current === version) update({ busy: false }); }
    },
    async startWithAI(file, semester, recognizeAI) {
      controller?.abort(); const current = ++version; controller = new AbortController();
      if (state.image) urls.revokeObjectURL(state.image);
      update({ open: true, semester, rows: [], text: '', image: urls.createObjectURL(file), file, busy: true, progress: 50, message: 'Đang gửi ảnh đến Google Gemini để đọc thời khóa biểu…', lastErrorMode: null });
      try {
        const result = await recognizeAI(file, { signal: controller.signal });
        if (current !== version) return false;
        const sortedRows = sortTimetableRows(result.rows);
        update({
          rows: sortedRows,
          text: result.text || '',
          progress: 100,
          lastErrorMode: null,
          message: sortedRows.length ? `Đã nhận ${sortedRows.length} buổi từ Google Gemini. Kiểm tra lại trước khi lưu.` : 'Google Gemini chưa tìm thấy buổi học rõ ràng trong ảnh này.',
        });
        return true;
      } catch (error) {
        if (current === version) {
          const fallbackMsg = error?.response?.data?.message || error?.message || 'Chưa quét được bằng Google Gemini.';
          update({ lastErrorMode: 'gemini', message: fallbackMsg });
        }
        return false;
      } finally { if (current === version) update({ busy: false }); }
    },
    async readWithAI(recognizeAI) {
      if (!state.file || state.busy) return false;
      controller?.abort(); const current = ++version; controller = new AbortController();
      update({ busy: true, progress: 50, message: 'Đang gửi ảnh đến Google Gemini để nhận diện…', lastErrorMode: null });
      try {
        const result = await recognizeAI(state.file, { signal: controller.signal });
        if (current !== version) return false;
        const sortedRows = sortTimetableRows(result.rows);
        update({
          rows: sortedRows,
          text: result.text || '',
          progress: 100,
          lastErrorMode: null,
          message: sortedRows.length ? `Đã nhận ${sortedRows.length} buổi từ Google Gemini. Kiểm tra lại trước khi lưu.` : 'Google Gemini chưa tìm thấy buổi học rõ ràng trong ảnh này.',
        });
        return true;
      } catch (error) {
        if (current === version) {
          const fallbackMsg = error?.response?.data?.message || error?.message || 'Chưa quét được bằng Google Gemini. Bản nháp hiện tại vẫn được giữ nguyên.';
          update({ lastErrorMode: 'gemini', message: fallbackMsg });
        }
        return false;
      } finally { if (current === version) update({ busy: false }); }
    },
    dispose() {
      version++; controller?.abort();
      if (state.image) urls.revokeObjectURL(state.image);
      state = { open: false, semester: null, rows: [], text: '', image: '', file: null, busy: false, progress: 0, message: '', lastErrorMode: null };
      listeners.forEach(fn => fn());
    },
  };
}
