import { createContext, useContext, useEffect, useRef, useState } from 'react';
import api from '../services/api';
import { clearCache, clearCachePrefix } from '../services/apiCache';
import useDataRevision from '../hooks/useDataRevision';
import { useAuth } from './AuthContext';
import { TEN_DANH_MUC } from '../constants';
import { categoryDisplayName } from '../utils/categoryDisplayName';
import { t } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import { reconcileFinanceCategories, remapFinanceCategory } from '../services/edgeAiService';
import {
  loadTransactionTemplates,
  migrateTemplatesCategory,
  persistTransactionTemplates,
} from '../pages/taichinh/transactionTemplates';

const CategoryContext = createContext(null);
const defaults = ['an_uong', 'di_lai', 'khac']
  .map((ma) => ({ ma, ten: TEN_DANH_MUC[ma], loai: 'chi', macDinh: ma === 'khac', coTheXoa: ma !== 'khac', daAn: false }))
  .concat({ ma: 'khac', ten: 'Khác', loai: 'thu', macDinh: true, coTheXoa: false, daAn: false });

export function FinanceCategoryProvider({ children }) {
  useLanguage();
  const { user } = useAuth();
  const [categories, setCategories] = useState(defaults);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [retry, setRetry] = useState(0);
  const version = useRef(0);
  const revision = useDataRevision({ externalOnly: true });

  useEffect(() => {
    let active = true;
    const read = ++version.current;
    api.get('/finance/danh-muc')
      .then(({ data }) => {
        if (!Array.isArray(data.danhMucs)) throw new Error('Invalid categories');
        if (active && read === version.current) {
          const activeList = data.danhMucs.filter((item) => item && !item.daAn);
          setCategories(activeList);
          setError('');
          setLoaded(true);

          if (user?.id) {
            reconcileFinanceCategories(user.id, activeList);
            const activeSet = new Set(activeList.map((c) => `${c.loai}:${c.ma}`));
            const saved = loadTransactionTemplates(user.id);
            let movedTemplates = 0;
            const reconciled = saved.map((tpl) => {
              const type = tpl?.loai === 'thu' ? 'thu' : 'chi';
              if (tpl?.danhMuc && !activeSet.has(`${type}:${tpl.danhMuc}`)) {
                movedTemplates += 1;
                return { ...tpl, danhMuc: 'khac' };
              }
              return tpl;
            });
            if (movedTemplates > 0) {
              const nextTemplates = persistTransactionTemplates(user.id, reconciled).templates;
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('slh:finance-categories-reconciled', { detail: { templates: nextTemplates } }));
              }
            }
          }
        }
      })
      .catch(() => {
        if (active && read === version.current) setError('Chưa tải được danh mục riêng.');
      });
    return () => { active = false; };
  }, [revision, retry, user?.id]);

  async function changeCategory(request) {
    version.current++;
    try {
      const { data } = await request();
      const changed = data.danhMuc;
      if (changed && !changed.daAn) {
        setCategories((previous) => [...previous.filter((item) => item.ma !== changed.ma || item.loai !== changed.loai), changed]);
      } else if (changed?.ma) {
        setCategories((previous) => previous.filter((item) => !(item.ma === changed.ma && item.loai === changed.loai)));
      }
      return changed;
    } finally {
      setRetry((value) => value + 1);
    }
  }

  async function getDeleteImpact(ma, loai) {
    const { data } = await api.get('/finance/danh-muc/' + encodeURIComponent(ma) + '/tac-dong', { params: { loai } });
    const saved = loadTransactionTemplates(user?.id);
    const templatesCount = saved.filter((tpl) => tpl && tpl.loai === loai && tpl.danhMuc === ma).length;
    return {
      transactionsCount: Number(data?.transactionsCount) || 0,
      budgetsCount: Number(data?.budgetsCount) || 0,
      templatesCount,
    };
  }

  async function removeCategory(ma, loai) {
    version.current++;
    try {
      const { data } = await api.delete('/finance/danh-muc/' + encodeURIComponent(ma), { params: { loai } });
      setCategories((previous) => previous.filter((item) => !(item.ma === ma && item.loai === loai)));
      remapFinanceCategory(user?.id, loai, ma, 'khac');
      const saved = loadTransactionTemplates(user?.id);
      const migrated = migrateTemplatesCategory(saved, loai, ma, 'khac');
      let nextTemplates = saved;
      if (migrated.movedCount > 0) {
        nextTemplates = persistTransactionTemplates(user?.id, migrated.templates).templates;
      }
      clearCache('dashboard_cache');
      clearCachePrefix('finance_cache:');
      clearCachePrefix('finance_groups:');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('slh:finance-category-deleted', {
          detail: { ma, loai, templates: nextTemplates, movedTemplates: migrated.movedCount, ...data },
        }));
      }
      return data;
    } finally {
      setRetry((value) => value + 1);
    }
  }

  const addCategory = (loai, ten) => changeCategory(() => api.post('/finance/danh-muc', { loai, ten }));
  const renameCategory = (ma, ten, loai) => changeCategory(() => api.put('/finance/danh-muc/' + encodeURIComponent(ma), { ten, loai }));
  const label = (code, loai = 'chi') => {
    const item = categories.find((c) => c.ma === code && c.loai === loai);
    return item ? categoryDisplayName(item) : t(TEN_DANH_MUC[code]) || code;
  };

  return (
    <CategoryContext.Provider
      value={{
        categories,
        loaded,
        label,
        error,
        retry: () => setRetry((value) => value + 1),
        addCategory,
        getDeleteImpact,
        removeCategory,
        renameCategory,
      }}
    >
      {children}
    </CategoryContext.Provider>
  );
}

export function useFinanceCategories() {
  return useContext(CategoryContext);
}
