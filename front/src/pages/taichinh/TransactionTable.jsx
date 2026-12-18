import { useEffect, useRef, useState } from 'react';
import { categoryDisplayName } from '../../utils/categoryDisplayName';
import { t as tr, getLocale } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import { Search, X, Filter, TrendingUp, TrendingDown, Trash2, Pencil, Copy, ChevronDown, Settings2 } from 'lucide-react';
import CategoryManagerModal from '../../components/CategoryManagerModal';
import { useFinanceCategories } from '../../context/FinanceCategoryContext';
import { dinhDangTien } from '../../utils/formatters';
import financeService from '../../services/financeService';
import { transactionQuery } from './financeUtils';

const GROUP_PAGE_SIZE = 10;

function ExpandedGroupRows({
  group,
  queryBase,
  refreshToken = 0,
  label,
  dateLabel,
  disabled,
  onEdit,
  onDuplicate,
  onYeuCauXoa,
}) {
  useLanguage();
  const [state, setState] = useState({ rows: [], page: 1, pages: 1, total: 0, loading: true, loadingMore: false, error: '' });
  const [reloadTick, setReloadTick] = useState(0);
  const loadMoreAbortRef = useRef(null);
  const querySig = JSON.stringify(queryBase);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const base = JSON.parse(querySig);
    const params = transactionQuery({ ...base, locLoai: group.loai, locDanhMuc: group.danhMuc }, 1, GROUP_PAGE_SIZE);

    financeService
      .layDanhSachGiaoDich(params, { signal: controller.signal })
      .then((res) => {
        if (!active) return;
        setState({
          rows: res.data.giaoDichs || [],
          page: res.data.trang || 1,
          pages: res.data.soTrang || 1,
          total: res.data.tongSo || 0,
          loading: false,
          loadingMore: false,
          error: '',
        });
      })
      .catch((err) => {
        if (!active || err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
        setState((prev) => ({
          ...prev,
          loading: false,
          loadingMore: false,
          error: err.response?.data?.message || 'Chưa tải được chi tiết nhóm giao dịch.',
        }));
      });

    return () => {
      active = false;
      controller.abort();
      loadMoreAbortRef.current?.abort();
      loadMoreAbortRef.current = null;
    };
  }, [group.loai, group.danhMuc, querySig, refreshToken, reloadTick]);

  async function handleLoadMore() {
    if (state.loadingMore || state.page >= state.pages) return;
    loadMoreAbortRef.current?.abort();
    const controller = new AbortController();
    loadMoreAbortRef.current = controller;
    const nextPage = state.page + 1;
    setState((prev) => ({ ...prev, loadingMore: true, error: '' }));
    try {
      const params = transactionQuery({ ...queryBase, locLoai: group.loai, locDanhMuc: group.danhMuc }, nextPage, GROUP_PAGE_SIZE);
      const res = await financeService.layDanhSachGiaoDich(params, { signal: controller.signal });
      if (loadMoreAbortRef.current !== controller || controller.signal.aborted) return;
      setState((prev) => {
        const seen = new Set(prev.rows.map((r) => r.id));
        const merged = [...prev.rows, ...(res.data.giaoDichs || []).filter((r) => !seen.has(r.id))];
        return {
          rows: merged,
          page: res.data.trang || nextPage,
          pages: res.data.soTrang || prev.pages,
          total: res.data.tongSo || merged.length,
          loading: false,
          loadingMore: false,
          error: '',
        };
      });
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED' || controller.signal.aborted) return;
      setState((prev) => ({
        ...prev,
        loadingMore: false,
        error: err.response?.data?.message || 'Chưa tải thêm được giao dịch.',
      }));
    } finally {
      if (loadMoreAbortRef.current === controller) {
        loadMoreAbortRef.current = null;
      }
    }
  }

  const income = group.loai === 'thu';
  const byDate = [];
  for (const gd of state.rows) {
    const day = dateLabel(gd.ngayGiaoDich);
    const last = byDate[byDate.length - 1];
    if (last && last.day === day) last.items.push(gd);
    else byDate.push({ day, items: [gd] });
  }

  const remaining = Math.max(0, state.total - state.rows.length);

  return (
    <div className="mt-1 ml-2 md:ml-12 rounded-xl bg-slate-50 p-2 dark:bg-slate-900/40">
      {state.loading && state.rows.length === 0 ? (
        <div className="space-y-2 p-2">
          <div className="h-9 rounded-lg bg-slate-200/70 animate-pulse dark:bg-slate-700/50" />
          <div className="h-9 rounded-lg bg-slate-200/60 animate-pulse dark:bg-slate-700/40" />
        </div>
      ) : state.error && state.rows.length === 0 ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 p-2 text-xs text-rose-700 dark:text-rose-300">
          <span>{tr(state.error)}</span>
          <button
            type="button"
            onClick={() => setReloadTick((v) => v + 1)}
            className="font-semibold underline"
          >
            {tr('Thử lại')}
          </button>
        </div>
      ) : (
        <>
          {byDate.map(({ day, items }) => (
            <div key={day} className="py-1">
              <p className="px-2 pt-1 text-xs font-medium text-slate-500 dark:text-slate-400">{day}</p>
              {items.map((gd) => (
                <div
                  key={gd.id}
                  data-transaction-id={gd.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 border-t border-slate-200/70 px-2 first:border-t-0 dark:border-slate-700/50"
                >
                  <span className="min-w-0 break-words text-sm text-slate-700 dark:text-slate-200">
                    {gd.moTa || label(gd.danhMuc, gd.loai)}
                  </span>
                  <span className={`text-sm font-semibold tabular-nums ${income ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    {income ? '+' : '-'}{dinhDangTien(gd.soTien)}
                  </span>
                  <div className="flex shrink-0 gap-1">
                    {typeof onDuplicate === 'function' && (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={(event) => onDuplicate(gd, event.currentTarget)}
                        title={tr('Sao chép giao dịch')}
                        aria-label={tr('Sao chép giao dịch {0} số tiền {1}', label(gd.danhMuc, gd.loai), dinhDangTien(gd.soTien))}
                        className="min-h-11 min-w-11 flex items-center justify-center rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 disabled:opacity-40 dark:hover:bg-slate-700"
                      >
                        <Copy size={15} />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={(event) => onEdit(gd, event.currentTarget)}
                      aria-label={tr('Sửa giao dịch {0} số tiền {1}', label(gd.danhMuc, gd.loai), dinhDangTien(gd.soTien))}
                      className="min-h-11 min-w-11 flex items-center justify-center rounded-lg text-slate-500 hover:text-ink-600 hover:bg-ink-50 disabled:opacity-40 dark:hover:bg-slate-700"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onYeuCauXoa(gd)}
                      title={tr('Xóa giao dịch')}
                      aria-label={tr('Xóa giao dịch {0} số tiền {1}', label(gd.danhMuc, gd.loai), dinhDangTien(gd.soTien))}
                      className="min-h-11 min-w-11 flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ))}
          {remaining > 0 && (
            <div className="pt-2 pb-1 text-center">
              <button
                type="button"
                disabled={disabled || state.loadingMore}
                onClick={handleLoadMore}
                className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-ink-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-ink-300 dark:hover:bg-slate-700"
              >
                {state.loadingMore ? tr('Đang tải thêm…') : tr('Xem thêm ({0} giao dịch)', remaining)}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function TransactionTable({
  groups = [],
  queryBase = {},
  dangTaiGD = false,
  refreshingGD = false,
  refreshToken = 0,
  timKiem,
  locLoai,
  locDanhMuc,
  onTimKiemChange,
  onLocLoaiChange,
  onLocDanhMucChange,
  onYeuCauXoa,
  onEdit,
  onDuplicate,
  disabled = false,
  error = '',
  onRetry,
  onResetFilters,
  allTime = false,
  onSearchAllTime,
  timeControls = null,
}) {
  useLanguage();
  const { categories, label } = useFinanceCategories();
  const grouped = new Map();
  for (const item of categories.filter((item) => !item.daAn && (!locLoai || item.loai === locLoai)).map((item) => ({ ...item, ten: categoryDisplayName(item) }))) {
    const previous = grouped.get(item.ma);
    grouped.set(item.ma, previous ? { ...item, ten: [...new Set([previous.ten, item.ten])].join(' / ') } : item);
  }
  const options = [...grouped.values()];

  const [expanded, setExpanded] = useState(() => new Set());
  const [manageOpen, setManageOpen] = useState(false);
  const listWrapRef = useRef(null);
  const stableMinHeightRef = useRef(0);

  useEffect(() => {
    const el = listWrapRef.current;
    if (!el) return undefined;
    if (dangTaiGD) {
      if (stableMinHeightRef.current > 0) {
        el.style.minHeight = `${stableMinHeightRef.current}px`;
      }
      return undefined;
    }
    const raf = requestAnimationFrame(() => {
      el.style.minHeight = '';
      stableMinHeightRef.current = el.offsetHeight;
    });
    return () => cancelAnimationFrame(raf);
  }, [dangTaiGD, groups.length, expanded.size]);

  const toggleGroup = (key) => setExpanded((current) => {
    const next = new Set(current);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  });

  const dateLabel = (value, opts = { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }) => {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString(getLocale(), { timeZone: 'Asia/Ho_Chi_Minh', ...opts });
  };

  const renderGroup = (group) => {
    const open = expanded.has(group.key);
    const income = group.loai === 'thu';
    return (
      <div key={group.key} role="listitem" data-category-group={group.key} className="p-3 md:px-6">
        <button
          type="button"
          onClick={() => toggleGroup(group.key)}
          aria-expanded={open}
          className="flex min-h-14 w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60"
        >
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${income ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400' : 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400'}`}>
            {income ? <TrendingUp className="h-5 w-5" /> : <TrendingDown className="h-5 w-5" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block break-words font-semibold text-slate-900 dark:text-white">{label(group.danhMuc, group.loai)}</span>
            <span className="block text-xs text-slate-500 dark:text-slate-400">{group.soGiaoDich} {tr('giao dịch')}</span>
          </span>
          <span className="text-sm tabular-nums text-slate-500 dark:text-slate-400">{group.percent}%</span>
          <span className={`font-display font-bold tabular-nums ${income ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
            {income ? '+' : '-'}{dinhDangTien(group.tongTien)}
          </span>
          <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && (
          <ExpandedGroupRows
            group={group}
            queryBase={queryBase}
            refreshToken={refreshToken}
            label={label}
            dateLabel={dateLabel}
            disabled={disabled}
            onEdit={onEdit}
            onDuplicate={onDuplicate}
            onYeuCauXoa={onYeuCauXoa}
          />
        )}
      </div>
    );
  };

  return (
    <>
      {/* Bộ lọc */}
      <div className="p-4 md:px-6 md:py-4 border-b border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800">
        <div className="flex flex-col md:flex-row gap-3 items-end">
          <div className="min-w-0 flex-1 w-full relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="h-4 w-4 text-slate-400" />
            </div>
            <input
              type="text"
              value={timKiem}
              onChange={(e) => onTimKiemChange(e.target.value)}
              placeholder={tr('Tìm kiếm giao dịch...')}
              aria-label={tr('Tìm kiếm giao dịch')}
              className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl min-h-11 pl-10 pr-12 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ink-500/30"
            />
            {timKiem && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => onTimKiemChange('')}
                aria-label={tr('Xóa từ khóa tìm kiếm')}
                className="absolute right-0 top-0 inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 w-full md:w-auto">
            <div className="grid min-w-0 flex-1 grid-cols-2 gap-2.5 sm:w-[320px] md:w-[330px]">
              <div className="min-w-0">
                <select
                  value={locLoai}
                  onChange={(e) => onLocLoaiChange(e.target.value)}
                  aria-label={tr('Lọc theo loại giao dịch')}
                  className="min-h-11 min-w-0 w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ink-500/30"
                >
                  <option value="">Thu - Chi</option>
                  <option value="thu">{tr('Thu nhập')}</option>
                  <option value="chi">{tr('Chi tiêu')}</option>
                </select>
              </div>
              <div className="min-w-0">
                <select
                  value={locDanhMuc}
                  onChange={(e) => onLocDanhMucChange(e.target.value)}
                  aria-label={tr('Lọc theo danh mục')}
                  className="min-h-11 min-w-0 w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ink-500/30"
                >
                  <option value="">{tr('Tất cả danh mục')}</option>
                  {options.map(({ ma: dm, ten }) => (
                    <option key={dm} value={dm}>
                      {ten}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setManageOpen(true)}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-ink-600 hover:border-ink-300 hover:bg-ink-50/60 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900/50 dark:text-ink-300 dark:hover:bg-slate-700/70 transition-colors"
            >
              <Settings2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tr('Quản lý danh mục')}</span>
            </button>
          </div>
        </div>
        {(timKiem || locLoai || locDanhMuc) && (
          <button
            type="button"
            disabled={disabled}
            onClick={onResetFilters}
            className="mt-2 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-ink-600 dark:text-ink-300"
          >
            <X className="h-4 w-4" />{tr('Xóa bộ lọc')}
          </button>
        )}
      </div>

      {/* Danh sách nhóm danh mục & Bộ chọn thời gian */}
      <div className="grid grid-cols-1 lg:grid-cols-12 items-start">
        <div
          ref={listWrapRef}
          aria-busy={dangTaiGD || refreshingGD}
          className="order-2 lg:order-1 min-w-0 lg:col-span-8 lg:border-r lg:border-slate-200 dark:lg:border-slate-700/60"
        >
          {dangTaiGD && groups.length === 0 ? (
            <div className="divide-y divide-slate-100 p-3 dark:divide-slate-700/50 md:px-6">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-3 py-3">
                  <div className="h-10 w-10 shrink-0 rounded-full bg-slate-100 animate-pulse dark:bg-slate-700/60" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-32 rounded bg-slate-100 animate-pulse dark:bg-slate-700/60" />
                    <div className="h-3 w-20 rounded bg-slate-100 animate-pulse dark:bg-slate-700/50" />
                  </div>
                  <div className="h-4 w-24 rounded bg-slate-100 animate-pulse dark:bg-slate-700/60" />
                </div>
              ))}
            </div>
          ) : error && groups.length === 0 ? (
            <div role="alert" className="p-6 text-center text-rose-700 dark:text-rose-300">
              <p>{tr(error)}</p>
              <button type="button" onClick={onRetry} className="mt-3 rounded-lg border px-4 py-2 font-medium">{tr('Thử lại')}</button>
            </div>
          ) : !dangTaiGD && !error && groups.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-8 text-center">
              <div className="w-12 h-12 bg-slate-50 dark:bg-slate-900/50 rounded-full flex items-center justify-center mb-3">
                <Filter className="w-6 h-6 text-slate-400" />
              </div>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {timKiem || locLoai || locDanhMuc ? tr('Không tìm thấy giao dịch phù hợp') : (allTime ? tr('Chưa có giao dịch') : tr('Chưa có giao dịch trong tháng đã chọn'))}
              </h3>
              <p className="text-sm text-slate-500 mt-1">
                {timKiem || locLoai || locDanhMuc ? tr('Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm.') : tr('Chọn “Thêm giao dịch” để ghi khoản thu hoặc chi đầu tiên.')}
              </p>
              {!allTime && (
                <button
                  type="button"
                  onClick={onSearchAllTime}
                  className="mt-3 min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-medium text-ink-600 dark:border-slate-600 dark:text-ink-300"
                >
                  {tr('Tìm trong mọi thời gian')}
                </button>
              )}
            </div>
          ) : (
            <div className={`transition-opacity duration-150 ${refreshingGD || dangTaiGD ? 'opacity-70' : ''}`}>
              <div role="list" aria-label={tr('Danh sách giao dịch theo danh mục')} className="divide-y divide-slate-100 dark:divide-slate-700/50">
                {groups.map(renderGroup)}
              </div>
            </div>
          )}
        </div>

        {timeControls && (
          <aside
            aria-label={tr('Bộ chọn thời gian')}
            className="order-1 lg:order-2 min-w-0 border-b border-slate-200 bg-slate-50/40 p-4 dark:border-slate-700/60 dark:bg-slate-900/20 lg:col-span-4 lg:border-b-0 md:p-5"
          >
            {timeControls}
          </aside>
        )}
      </div>
      <CategoryManagerModal
        key={locLoai || 'all'}
        open={manageOpen}
        onClose={() => setManageOpen(false)}
        initialLoai={locLoai === 'thu' ? 'thu' : 'chi'}
        allowSwitchType
      />
    </>
  );
}

export default TransactionTable;
