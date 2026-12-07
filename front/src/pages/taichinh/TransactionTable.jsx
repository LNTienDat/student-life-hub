import { useState } from 'react';
import { categoryDisplayName } from '../../utils/categoryDisplayName';
import { t as tr, getLocale } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import { Search, X, Filter, TrendingUp, TrendingDown, Trash2, Pencil, ChevronLeft, ChevronRight, ChevronDown } from 'lucide-react';
import { useFinanceCategories } from '../../context/FinanceCategoryContext';
import { dinhDangTien } from '../../utils/formatters';

function TransactionTable({
  giaoDichs = [],
  dangTaiGD = false,
  timKiem,
  locLoai,
  locDanhMuc,
  trangHienTai,
  soTrang,
  tongSo = 0,
  soLuongMoiTrang = 10,
  onPageSizeChange,
  onTimKiemChange,
  onLocLoaiChange,
  onLocDanhMucChange,
  onChonTrang,
  onYeuCauXoa,
  onEdit,
  disabled = false,
  error = '',
  onRetry,
  onResetFilters,
  allTime = false,
  viewMode = 'group',
  onViewModeChange,
  onSearchAllTime,
}) {
  useLanguage();
  const { categories, label } = useFinanceCategories();
  const grouped=new Map();for(const item of categories.filter(item=>!locLoai||item.loai===locLoai).map(item=>({...item,ten:categoryDisplayName(item)}))){const previous=grouped.get(item.ma);grouped.set(item.ma,previous?{...item,ten:[...new Set([previous.ten,item.ten])].join(' / '),daAn:previous.daAn&&item.daAn}:item);}const options=[...grouped.values()];
  const [expanded, setExpanded] = useState(() => new Set());
  const isGroup = viewMode === 'group';
  const toggleGroup = key => setExpanded(current => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const dateLabel = (value, opts = { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }) => {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString(getLocale(), { timeZone: 'Asia/Ho_Chi_Minh', ...opts });
  };
  const groups = (() => {
    const map = new Map();
    for (const gd of giaoDichs) {
      const key = gd.loai + ':' + gd.danhMuc;
      const group = map.get(key) || { key, loai: gd.loai, danhMuc: gd.danhMuc, tong: 0, items: [] };
      group.tong += Number(gd.soTien) || 0; group.items.push(gd); map.set(key, group);
    }
    const totals = {};
    for (const group of map.values()) totals[group.loai] = (totals[group.loai] || 0) + group.tong;
    return [...map.values()]
      .sort((a, b) => a.loai === b.loai ? b.tong - a.tong : (a.loai === 'chi' ? -1 : 1))
      .map(group => ({ ...group, percent: totals[group.loai] ? Math.round(group.tong * 100 / totals[group.loai]) : 0 }));
  })();
  const renderActions = gd => (
    <div className="flex shrink-0 gap-1">
      <button type="button" disabled={disabled} onClick={event => onEdit(gd, event.currentTarget)} aria-label={tr("Sửa giao dịch {0} số tiền {1}", label(gd.danhMuc,gd.loai), dinhDangTien(gd.soTien))} className="min-h-11 min-w-11 flex items-center justify-center rounded-lg text-slate-500 hover:text-ink-600 hover:bg-ink-50 disabled:opacity-40 dark:hover:bg-slate-700"><Pencil size={16} /></button>
      <button type="button" disabled={disabled} onClick={() => onYeuCauXoa(gd)} title={tr("Xóa giao dịch")} aria-label={tr("Xóa giao dịch {0} số tiền {1}", label(gd.danhMuc,gd.loai), dinhDangTien(gd.soTien))} className="min-h-11 min-w-11 flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"><Trash2 className="w-4 h-4" /></button>
    </div>
  );
  const renderGroup = group => {
    const open = expanded.has(group.key);
    const income = group.loai === 'thu';
    const byDate = [];
    for (const gd of group.items) {
      const day = dateLabel(gd.ngayGiaoDich);
      const last = byDate[byDate.length - 1];
      if (last && last.day === day) last.items.push(gd); else byDate.push({ day, items: [gd] });
    }
    return (
      <div key={group.key} role="listitem" data-category-group={group.key} className="p-3 md:px-6">
        <button type="button" onClick={() => toggleGroup(group.key)} aria-expanded={open} className="flex min-h-14 w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${income ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400' : 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400'}`}>{income ? <TrendingUp className="h-5 w-5" /> : <TrendingDown className="h-5 w-5" />}</span>
          <span className="min-w-0 flex-1">
            <span className="block break-words font-semibold text-slate-900 dark:text-white">{label(group.danhMuc, group.loai)}</span>
            <span className="block text-xs text-slate-500 dark:text-slate-400">{group.items.length} {tr("giao dịch")}</span>
          </span>
          <span className="text-sm text-slate-500 dark:text-slate-400">{group.percent}%</span>
          <span className={`font-display font-bold ${income ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{income ? '+' : '-'}{dinhDangTien(group.tong)}</span>
          <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && (
          <div className="mt-1 ml-2 md:ml-12 rounded-xl bg-slate-50 p-2 dark:bg-slate-900/40">
            {byDate.map(({ day, items }) => (
              <div key={day} className="py-1">
                <p className="px-2 pt-1 text-xs font-medium text-slate-500 dark:text-slate-400">{day}</p>
                {items.map(gd => (
                  <div key={gd.id} data-transaction-id={gd.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 border-t border-slate-200/70 px-2 first:border-t-0 dark:border-slate-700/50">
                    <span className="min-w-0 break-words text-sm text-slate-700 dark:text-slate-200">{gd.moTa || label(gd.danhMuc, gd.loai)}</span>
                    <span className={`text-sm font-semibold ${income ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{income ? '+' : '-'}{dinhDangTien(gd.soTien)}</span>
                    {renderActions(gd)}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };
  return (
    <>
      {/* Bộ lọc */}
      <div className="p-4 md:p-6 border-b border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800">
        <div className="flex flex-col md:flex-row gap-4 items-end">
          <div className="min-w-0 flex-1 w-full relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="h-4 w-4 text-slate-400" />
            </div>
            <input
              type="text"
              value={timKiem}
              onChange={(e) => onTimKiemChange(e.target.value)}
              placeholder={tr("Tìm kiếm giao dịch...")}
              aria-label={tr("Tìm kiếm giao dịch")}
              className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl min-h-11 pl-10 pr-12 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ink-500/30"
            />
            {timKiem&&<button type="button" disabled={disabled} onClick={()=>onTimKiemChange('')} aria-label={tr("Xóa từ khóa tìm kiếm")} className="absolute right-0 top-0 inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-500"><X className="h-4 w-4"/></button>}
          </div>
          <div className="grid min-w-0 grid-cols-2 gap-3 w-full md:w-[380px]">
            <div className="min-w-0">
            <select
              value={locLoai}
              onChange={(e) => onLocLoaiChange(e.target.value)}
              aria-label={tr("Lọc theo loại giao dịch")}
              className="min-h-11 min-w-0 w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ink-500/30"
            >
              <option value="">Thu - Chi</option>
              <option value="thu">{tr("Thu nhập")}</option>
              <option value="chi">{tr("Chi tiêu")}</option>
            </select>
            </div>
            <div className="min-w-0">
            <select
              value={locDanhMuc}
              onChange={(e) => onLocDanhMucChange(e.target.value)}
              aria-label={tr("Lọc theo danh mục")}
              className="min-h-11 min-w-0 w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ink-500/30"
            >
              <option value="">{tr("Danh mục")}</option>
              {options.map(({ma:dm,daAn,ten}) => (
                <option key={dm} value={dm}>
                  {ten}{daAn ? tr(" (đã xóa khỏi danh sách)") : ""}
                </option>
              ))}
            </select>
            </div>
          </div>
        </div>
        {(timKiem||locLoai||locDanhMuc)&&<button type="button" disabled={disabled} onClick={onResetFilters} className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-ink-600 dark:text-ink-300"><X className="h-4 w-4"/>{tr("Xóa bộ lọc")}</button>}
        {onViewModeChange && (
          <div role="group" aria-label={tr("Cách xem giao dịch")} className="mt-3 inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-sm dark:border-slate-700 dark:bg-slate-900/50">
            {[['group', tr('Theo danh mục')], ['list', tr('Từng giao dịch')]].map(([mode, text]) => (
              <button key={mode} type="button" aria-pressed={viewMode === mode} disabled={disabled} onClick={() => onViewModeChange(mode)} className={'min-h-9 rounded-lg px-3 font-medium transition-colors ' + (viewMode === mode ? 'bg-white text-ink-600 shadow-sm dark:bg-slate-700 dark:text-white' : 'text-slate-500 dark:text-slate-400')}>{text}</button>
            ))}
          </div>
        )}
      </div>

      {/* Danh sách */}
      <div className="min-h-[160px]">
        {dangTaiGD ? (
          <div className="flex items-center justify-center h-40">
            <div className="w-6 h-6 border-2 border-slate-200 border-t-ink-500 rounded-full animate-spin"></div>
          </div>
        ) : error ? (
          <div role="alert" className="p-6 text-center text-rose-700 dark:text-rose-300"><p>{tr(error)}</p><button type="button" onClick={onRetry} className="mt-3 rounded-lg border px-4 py-2 font-medium">{tr("Thử lại")}</button></div>
        ) : giaoDichs.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-8 text-center">
            <div className="w-12 h-12 bg-slate-50 dark:bg-slate-900/50 rounded-full flex items-center justify-center mb-3">
              <Filter className="w-6 h-6 text-slate-400" />
            </div>
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">{timKiem || locLoai || locDanhMuc ? tr('Không tìm thấy giao dịch phù hợp') : (allTime?tr('Chưa có giao dịch'):tr('Chưa có giao dịch trong tháng đã chọn'))}</h3>
            <p className="text-sm text-slate-500 mt-1">{timKiem || locLoai || locDanhMuc ? tr('Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm.') : tr('Chọn “Thêm giao dịch” để ghi khoản thu hoặc chi đầu tiên.')}</p>
            {!allTime&&<button type="button" onClick={onSearchAllTime} className="mt-3 min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-medium text-ink-600 dark:border-slate-600 dark:text-ink-300">{tr("Tìm trong mọi thời gian")}</button>}
          </div>
        ) : (
          isGroup ? (
            <div role="list" aria-label={tr("Danh sách giao dịch theo danh mục")} className="divide-y divide-slate-100 dark:divide-slate-700/50">{groups.map(renderGroup)}</div>
          ) : (
            <div role="list" aria-label={tr("Danh sách giao dịch")} className="divide-y divide-slate-100 dark:divide-slate-700/50">
              {giaoDichs.map((gd) => (
              <div
                key={gd.id}
                role="listitem"
                data-transaction-id={gd.id}
                className="p-4 md:p-6 grid grid-cols-[minmax(0,1fr)_auto] gap-3 items-start hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors group"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center ${
                      gd.loai === 'thu'
                        ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400'
                        : 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400'
                    }`}
                  >
                    {gd.loai === 'thu' ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0">
                    <p className="break-words font-semibold text-slate-900 dark:text-white">
                      {label(gd.danhMuc,gd.loai)}
                    </p>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                      <span>{dateLabel(gd.ngayGiaoDich, {})}</span>
                      {gd.moTa && (
                        <>
                          <span className="w-1 h-1 bg-slate-300 rounded-full"></span>
                          <span className="truncate max-w-[150px] md:max-w-xs">{gd.moTa}</span>
                        </>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <span
                    className={`font-display font-bold ${
                      gd.loai === 'thu'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {gd.loai === 'thu' ? '+' : '-'}
                    {dinhDangTien(gd.soTien)}
                  </span>
                  <div className="flex gap-1">
                  <button type="button" disabled={disabled} onClick={event => onEdit(gd, event.currentTarget)} aria-label={tr("Sửa giao dịch {0} số tiền {1}", label(gd.danhMuc,gd.loai), dinhDangTien(gd.soTien))} className="min-h-11 min-w-11 flex items-center justify-center rounded-lg text-slate-500 hover:text-ink-600 hover:bg-ink-50 disabled:opacity-40 dark:hover:bg-slate-700"><Pencil size={16} /></button>
                  <button type="button" disabled={disabled}
                    onClick={() => onYeuCauXoa(gd)}
                    className="min-h-11 min-w-11 flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                    title={tr("Xóa giao dịch")}
                    aria-label={tr("Xóa giao dịch {0} số tiền {1}", label(gd.danhMuc,gd.loai), dinhDangTien(
                      gd.soTien
                    ))}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  </div>
                </div>
              </div>
              ))}
            </div>
          )
        )}
      </div>

      {/* Phân trang & số lượng */}
      {!isGroup && (soTrang > 1 || tongSo > 0) && (
        <div className="p-4 md:p-6 border-t border-slate-200 dark:border-slate-700/60 bg-slate-50 dark:bg-slate-900/30 flex flex-wrap justify-between items-center gap-3">
          <div className="text-sm text-slate-500 dark:text-slate-400">
            {tongSo > 0 && <span className="mr-2">{tr("Tổng:")} <strong className="font-semibold text-slate-900 dark:text-white">{tongSo}</strong> {tr("giao dịch")} •</span>}
            <span>{tr("Trang")} <span className="font-semibold text-slate-900 dark:text-white">{trangHienTai}</span> / {soTrang}</span>
          </div>
          <div className="flex items-center gap-3">
            {onPageSizeChange && (
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span>{tr("Hiển thị:")}</span>
                <select
                  value={soLuongMoiTrang}
                  onChange={(e) => onPageSizeChange(Number(e.target.value))}
                  disabled={disabled || dangTaiGD}
                  aria-label={tr("Số giao dịch mỗi trang")}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 focus:outline-none"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </div>
            )}
            {soTrang > 1 && (
              <div className="flex gap-2">
                <button
                  onClick={() => onChonTrang(trangHienTai - 1)}
                  disabled={disabled || dangTaiGD || trangHienTai <= 1}
                  aria-label={tr("Trang trước")}
                  className="min-h-11 min-w-11 flex items-center justify-center p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-white dark:hover:bg-slate-800 transition-colors"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  onClick={() => onChonTrang(trangHienTai + 1)}
                  disabled={disabled || dangTaiGD || trangHienTai >= soTrang}
                  aria-label="Trang sau"
                  className="min-h-11 min-w-11 flex items-center justify-center p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-white dark:hover:bg-slate-800 transition-colors"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export default TransactionTable;
