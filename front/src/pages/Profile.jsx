import { t as tr } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import PasswordToggle from '../components/PasswordToggle';
import ModalDialog from '../components/ModalDialog';
import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { clearCache } from '../services/apiCache';
import { clearDrafts } from '../services/drafts';
import { useAuth } from '../context/AuthContext';
import { User, Lock, KeyRound, CheckCircle2, AlertCircle, Mail, MessageSquarePlus, ShieldCheck, Send, AlertTriangle } from 'lucide-react';
import ProfileIdentity from './profile/ProfileIdentity';
import ProfilePreferences from './profile/ProfilePreferences';

function Profile() {
  useLanguage();
  const navigate = useNavigate();
  const { dangNhap, dangXuat, user, capNhatUser } = useAuth();
  const saveLock = useRef(false);
  const dirtyNameRef = useRef(false);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState('');
  const [retry, setRetry] = useState(0);
  const [ten, setTen] = useState(() => user?.ten || '');
  const [editingName, setEditingName] = useState(false);
  const [nameError, setNameError] = useState('');
  const [email, setEmail] = useState(() => user?.email || '');
  const [thongBao, setThongBao] = useState(null);

  // Đổi email
  const [hienFormEmail, setHienFormEmail] = useState(false);
  const [emailMoi, setEmailMoi] = useState('');
  const [matKhauXacNhan, setMatKhauXacNhan] = useState('');
  const [hienMKXacNhan, setHienMKXacNhan] = useState(false);
  const [thongBaoEmail, setThongBaoEmail] = useState(null);
  const [dangTaiEmail, setDangTaiEmail] = useState(false);

  // Đổi mật khẩu
  const [hienFormMK, setHienFormMK] = useState(false);
  const [matKhauCu, setMatKhauCu] = useState('');
  const [matKhauMoi, setMatKhauMoi] = useState('');
  const [hienMKCu, setHienMKCu] = useState(false);
  const [hienMKMoi, setHienMKMoi] = useState(false);
  const [thongBaoMK, setThongBaoMK] = useState(null);

  const [dangTai, setDangTai] = useState(false);
  const [dangTaiMK, setDangTaiMK] = useState(false);

  // Trợ giúp / Góp ý & Báo lỗi
  const [hienHopThoaiTroGiup, setHienHopThoaiTroGiup] = useState(false);
  const [loaiGopY, setLoaiGopY] = useState('gop_y');
  const [tieuDeGopY, setTieuDeGopY] = useState('');
  const [noiDungGopY, setNoiDungGopY] = useState('');
  const [dangGuiGopY, setDangGuiGopY] = useState(false);
  const [thongBaoGopY, setThongBaoGopY] = useState(null);

  // Vùng nguy hiểm (Xóa dữ liệu / Xóa tài khoản)
  const [dangerAction, setDangerAction] = useState(null);
  const [dangerCountdown, setDangerCountdown] = useState(7);
  const [dangerPassword, setDangerPassword] = useState('');
  const [showDangerPassword, setShowDangerPassword] = useState(false);
  const [dangerBusy, setDangerBusy] = useState(false);
  const [dangerError, setDangerError] = useState('');
  const dangerCancelRef = useRef(null);

  useEffect(() => {
    if (!dangerAction) return undefined;
    const timer = window.setInterval(() => {
      setDangerCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [dangerAction]);

  useEffect(() => {
    if (dangerAction) {
      requestAnimationFrame(() => dangerCancelRef.current?.focus());
    }
  }, [dangerAction]);

  function openDangerModal(action) {
    setDangerAction(action);
    setDangerCountdown(7);
    setDangerPassword('');
    setShowDangerPassword(false);
    setDangerError('');
  }

  function closeDangerModal() {
    if (dangerBusy) return;
    setDangerAction(null);
    setDangerCountdown(7);
    setDangerPassword('');
    setShowDangerPassword(false);
    setDangerError('');
  }

  function clearUserClientData(uid) {
    clearCache();
    clearDrafts(typeof sessionStorage !== 'undefined' ? sessionStorage : null);
    if (typeof localStorage === 'undefined') return;
    try {
      const prefixes = [
        `slh:sm2:v1:${uid}`,
        `slh:edge_ai:v1:${uid}`,
        `slh:grade_prefs:v1:${uid}`,
        `slh:notifications:${uid}`,
        `slh:semester:${uid}`,
      ];
      for (const key of prefixes) localStorage.removeItem(key);
      localStorage.removeItem('slh:semester');
    } catch { /* ignore */ }
  }

  async function handleDangerConfirm(e) {
    e.preventDefault();
    if (!dangerAction || dangerCountdown > 0 || dangerBusy || saveLock.current) return;
    if (!dangerPassword) {
      setDangerError('Vui lòng nhập mật khẩu hiện tại để xác nhận.');
      return;
    }
    saveLock.current = true;
    setDangerBusy(true);
    setDangerError('');
    const action = dangerAction;
    const uid = user?.id;
    try {
      if (action === 'reset') {
        const res = await api.post('/auth/xoa-du-lieu', { matKhau: dangerPassword });
        clearUserClientData(uid);
        if (res.data?.user) capNhatUser(res.data.user);
        setDangerAction(null);
        navigate('/dashboard', { replace: true });
      } else {
        await api.post('/auth/xoa-tai-khoan', { matKhau: dangerPassword });
        clearUserClientData(uid);
        setDangerAction(null);
        dangXuat();
        navigate('/login', { replace: true });
      }
    } catch (error) {
      setDangerPassword('');
      setShowDangerPassword(false);
      setDangerError(error.response?.data?.message || 'Thao tác thất bại. Vui lòng thử lại.');
    } finally {
      saveLock.current = false;
      setDangerBusy(false);
    }
  }

  async function xuLyGuiGopY(e) {
    e.preventDefault();
    setThongBaoGopY(null);
    if (tieuDeGopY.trim().length < 3 || noiDungGopY.trim().length < 10) {
      setThongBaoGopY({ loai: 'error', text: 'Tiêu đề cần ít nhất 3 ký tự và nội dung ít nhất 10 ký tự.' });
      return;
    }
    setDangGuiGopY(true);
    try {
      const res = await api.post('/feedback', {
        loai: loaiGopY,
        tieuDe: tieuDeGopY.trim(),
        noiDung: noiDungGopY.trim(),
        trang: '/ho-so',
      });
      setTieuDeGopY('');
      setNoiDungGopY('');
      setThongBaoGopY({ loai: 'success', text: res.data?.message || 'Cảm ơn bạn đã gửi góp ý!' });
    } catch (error) {
      setThongBaoGopY({ loai: 'error', text: error.response?.data?.message || 'Chưa gửi được phản hồi. Hãy thử lại sau.' });
    } finally {
      setDangGuiGopY(false);
    }
  }

  useEffect(() => {
    let active = true;
    async function tai() {
      try {
        const res = await api.get('/auth/ho-so');
        if (!active) return;
        const u = res.data?.user || {};
        if (!dirtyNameRef.current) setTen(u.ten || '');
        setEmail(u.email || '');
        if (u.id) capNhatUser(u);
      } catch (error) {
        if (active) setProfileError(error.response?.data?.message || 'Chưa tải được hồ sơ');
      } finally { if (active) setProfileLoading(false); }
    }
    tai();
    return () => { active = false; };
  }, [retry, capNhatUser]);

  function startEditName() {
    setTen(user?.ten || '');
    setNameError('');
    dirtyNameRef.current = false;
    setEditingName(true);
  }

  function cancelEditName() {
    dirtyNameRef.current = false;
    setTen(user?.ten || '');
    setNameError('');
    setEditingName(false);
  }

  async function xuLySuaHoSo(e) {
    e.preventDefault();
    setThongBao(null);
    setNameError('');
    if (saveLock.current) return;
    saveLock.current = true;
    setDangTai(true);
    try {
      const res = await api.put('/auth/ho-so', { ten });
      dirtyNameRef.current = false;
      const token = localStorage.getItem('token');
      dangNhap(res.data.user, token);
      setTen(res.data.user?.ten || '');
      setEditingName(false);
      setThongBao({ loai: 'success', text: 'Cập nhật họ tên thành công!' });
    } catch (error) {
      setNameError(error.response?.data?.message || 'Có lỗi xảy ra');
    } finally {
      saveLock.current = false;
      setDangTai(false);
    }
  }

  function datTrangThaiDoiEmail(open) {
    setHienFormEmail(open);
    setEmailMoi('');
    setMatKhauXacNhan('');
    setHienMKXacNhan(false);
    setThongBaoEmail(null);
  }

  async function xuLyDoiEmail(e) {
    e.preventDefault();
    setThongBaoEmail(null);

    if (!emailMoi.trim() || !matKhauXacNhan) {
      setThongBaoEmail('Vui lòng điền email mới và mật khẩu xác nhận.');
      return;
    }

    if (saveLock.current) return;
    saveLock.current = true;
    setDangTaiEmail(true);
    try {
      const res = await api.put('/auth/doi-email', { emailMoi, matKhau: matKhauXacNhan });
      const token = res.data?.token || localStorage.getItem('token');
      dangNhap(res.data.user, token);
      setEmail(res.data?.user?.email);
      datTrangThaiDoiEmail(false);
      setThongBao({ loai: 'success', text: 'Đổi email tài khoản thành công!' });
    } catch (error) {
      setMatKhauXacNhan('');
      setHienMKXacNhan(false);
      setThongBaoEmail(error.response?.data?.message || 'Đổi email thất bại');
    } finally {
      saveLock.current = false;
      setDangTaiEmail(false);
    }
  }

  function datTrangThaiDoiMatKhau(open) {
    setHienFormMK(open);
    setMatKhauCu('');
    setMatKhauMoi('');
    setHienMKCu(false);
    setHienMKMoi(false);
    setThongBaoMK(null);
  }

  async function xuLyDoiMatKhau(e) {
    e.preventDefault();
    setThongBaoMK(null);
    if (saveLock.current) return;
    saveLock.current = true;
    setDangTaiMK(true);
    try {
      const res = await api.put('/auth/doi-mat-khau', { matKhauCu, matKhauMoi });
      if (res.data.token) {
        dangNhap(user, res.data.token);
      }
      datTrangThaiDoiMatKhau(false);
      setThongBao({ loai: 'success', text: 'Đổi mật khẩu thành công!' });
    } catch (error) {
      setThongBaoMK({ loai: 'error', text: error.response?.data?.message || 'Có lỗi xảy ra' });
    } finally {
      saveLock.current = false;
      setDangTaiMK(false);
    }
  }

  if (profileLoading && !email) return <p role="status" className="p-6">{tr("Đang tải hồ sơ…")}</p>;
  if (profileError) return <div role="alert" className="p-6"><p>{tr(profileError)}</p><button type="button" className="mt-3 font-semibold text-ink-600" onClick={() => { setProfileError(''); setProfileLoading(true); setRetry(n => n + 1); }}>{tr("Thử tải lại")}</button></div>;

  return (
    <div className="mx-auto w-full max-w-[1040px] min-w-0 space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="font-display text-[26px] sm:text-[28px] leading-tight font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-950/80 dark:text-rose-300">
            <User className="w-5 h-5" />
          </span>
          <span>{tr("Hồ sơ")}</span>
        </h1>
      </div>

      {thongBao && (
        <div role={thongBao.loai === 'success' ? 'status' : 'alert'} className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium ${thongBao.loai === 'success' ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400'}`}>
          {thongBao.loai === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{tr(thongBao.text)}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ProfileIdentity
          editingName={editingName}
          nameDraft={ten}
          nameBusy={dangTai}
          nameError={nameError}
          onStartEditName={startEditName}
          onNameDraftChange={(v) => { dirtyNameRef.current = true; setTen(v); }}
          onSaveName={xuLySuaHoSo}
          onCancelEditName={cancelEditName}
        />
        <section aria-labelledby="profile-prefs-heading" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700/60 dark:bg-slate-800 sm:p-5">
          <h2 id="profile-prefs-heading" className="mb-2.5 font-display text-base font-semibold text-slate-800 dark:text-slate-100">
            {tr('Tùy chọn')}
          </h2>
          <ProfilePreferences />
        </section>
        <section aria-labelledby="profile-security-heading" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700/60 dark:bg-slate-800 sm:p-5">
          <h2 id="profile-security-heading" className="mb-2.5 font-display text-base font-semibold text-slate-800 dark:text-slate-100">
            {tr('Bảo mật')}
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-700/60">
            <div className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-200">
                <Mail className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <span>{tr('Email đăng nhập')}</span>
              </div>
              <button
                type="button"
                onClick={() => datTrangThaiDoiEmail(true)}
                aria-haspopup="dialog"
                className="inline-flex min-h-9 self-start sm:self-auto shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm font-semibold text-ink-600 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-ink-300 dark:hover:bg-slate-700"
              >
                {tr('Đổi email')}
              </button>
            </div>
            <div className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-200">
                <Lock className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <span>{tr('Mật khẩu')}</span>
              </div>
              <button
                type="button"
                onClick={() => datTrangThaiDoiMatKhau(true)}
                aria-haspopup="dialog"
                className="inline-flex min-h-9 self-start sm:self-auto shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {tr('Đổi mật khẩu')}
              </button>
            </div>
          </div>
        </section>

        <section aria-labelledby="profile-danger-heading" className="rounded-2xl border border-rose-200/80 bg-white p-4 shadow-sm dark:border-rose-900/60 dark:bg-slate-800 sm:p-5">
          <h2 id="profile-danger-heading" className="mb-2.5 flex items-center gap-2 font-display text-base font-semibold text-rose-700 dark:text-rose-400">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{tr('Vùng nguy hiểm')}</span>
          </h2>
          <div className="divide-y divide-rose-100 dark:divide-rose-900/40">
            <div className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{tr('Xóa dữ liệu')}</p>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {tr('Xóa dữ liệu LifeHub của bạn. Bạn vẫn có thể đăng nhập.')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openDangerModal('reset')}
                className="inline-flex min-h-10 self-start sm:self-auto shrink-0 items-center justify-center rounded-xl border border-rose-300 bg-rose-50 px-3.5 text-xs sm:text-sm font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-950"
              >
                {tr('Xóa dữ liệu')}
              </button>
            </div>
            <div className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{tr('Xóa tài khoản')}</p>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {tr('Xóa vĩnh viễn tài khoản và dữ liệu của bạn.')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openDangerModal('delete')}
                className="inline-flex min-h-10 self-start sm:self-auto shrink-0 items-center justify-center rounded-xl bg-rose-600 px-3.5 text-xs sm:text-sm font-semibold text-white hover:bg-rose-700"
              >
                {tr('Xóa tài khoản')}
              </button>
            </div>
          </div>
        </section>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 pt-1 text-sm text-slate-600 dark:text-slate-300">
        <button
          type="button"
          onClick={() => { setThongBaoGopY(null); setHienHopThoaiTroGiup(true); }}
          className="inline-flex min-h-10 items-center gap-1.5 font-medium text-indigo-600 hover:underline dark:text-indigo-400"
        >
          <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
          <span>{tr('Trợ giúp & Góp ý')}</span>
        </button>
        <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
          <Link to="/chinh-sach#quyen-rieng-tu" className="inline-flex min-h-10 items-center gap-1 hover:text-slate-900 hover:underline dark:hover:text-white">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>{tr('Quyền riêng tư')}</span>
          </Link>
          <Link to="/chinh-sach#dieu-khoan" className="inline-flex min-h-10 items-center hover:text-slate-900 hover:underline dark:hover:text-white">
            {tr('Điều khoản')}
          </Link>
        </div>
      </footer>

      <ModalDialog open={hienHopThoaiTroGiup} onClose={() => setHienHopThoaiTroGiup(false)} busy={dangGuiGopY} title="Trợ giúp & Góp ý">
        <form onSubmit={xuLyGuiGopY} className="space-y-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr("Giúp chúng tôi hoàn thiện độ chính xác OCR và trải nghiệm sản phẩm.")}
          </p>
          {thongBaoGopY && (
            <div role={thongBaoGopY.loai === 'error' ? 'alert' : 'status'} className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium ${thongBaoGopY.loai === 'success' ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400'}`}>
              {thongBaoGopY.loai === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{tr(thongBaoGopY.text)}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="feedback-type" className="block text-sm font-medium text-slate-600 dark:text-slate-400 mb-1.5">{tr("Phân loại")}</label>
              <select id="feedback-type" value={loaiGopY} onChange={(e) => setLoaiGopY(e.target.value)} disabled={dangGuiGopY} className="min-h-11 w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3 py-2 text-sm">
                <option value="gop_y">{tr("Góp ý tính năng")}</option>
                <option value="loi">{tr("Báo lỗi ứng dụng")}</option>
                <option value="ocr">{tr("Lỗi nhận diện ảnh (OCR)")}</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="feedback-title" className="block text-sm font-medium text-slate-600 dark:text-slate-400 mb-1.5">{tr("Tiêu đề")}</label>
              <input id="feedback-title" type="text" value={tieuDeGopY} onChange={(e) => setTieuDeGopY(e.target.value)} disabled={dangGuiGopY} maxLength={120} required placeholder={tr("Ví dụ: Hóa đơn quán A chưa nhận đúng ngày")} className="min-h-11 w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3.5 py-2 text-sm" />
            </div>
          </div>

          <div>
            <label htmlFor="feedback-content" className="block text-sm font-medium text-slate-600 dark:text-slate-400 mb-1.5">{tr("Chi tiết")}</label>
            <textarea id="feedback-content" rows={3} value={noiDungGopY} onChange={(e) => setNoiDungGopY(e.target.value)} disabled={dangGuiGopY} maxLength={2000} required placeholder={tr("Mô tả điều bạn gặp phải hoặc mong muốn cải thiện...")} className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3.5 py-2.5 text-sm" />
          </div>

          <button type="submit" disabled={dangGuiGopY} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:opacity-70">
            <Send className="w-4 h-4" aria-hidden="true" />
            {dangGuiGopY ? tr('Đang gửi...') : tr('Gửi phản hồi')}
          </button>
        </form>
      </ModalDialog>

      <ModalDialog open={hienFormEmail} onClose={() => datTrangThaiDoiEmail(false)} busy={dangTaiEmail} showCloseButton={false} title="Đổi email">
        <form onSubmit={xuLyDoiEmail} autoComplete="off" className="space-y-4">
          {thongBaoEmail && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{tr(thongBaoEmail)}</p>}
          <div>
            <label htmlFor="profile-new-email" className="mb-1.5 block text-sm font-medium">{tr('Email mới')}</label>
            <input id="profile-new-email" type="email" autoComplete="off" value={emailMoi} onChange={(e) => setEmailMoi(e.target.value)} disabled={dangTaiEmail} required className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm dark:border-slate-600 dark:bg-slate-900/50" />
          </div>
          <div>
            <label htmlFor="profile-confirm-password" className="mb-1.5 block text-sm font-medium">{tr('Mật khẩu hiện tại')}</label>
            <div className="relative">
              <input id="profile-confirm-password" type={hienMKXacNhan ? 'text' : 'password'} autoComplete="new-password" value={matKhauXacNhan} onChange={(e) => setMatKhauXacNhan(e.target.value)} disabled={dangTaiEmail} required className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-4 pr-12 text-sm dark:border-slate-600 dark:bg-slate-900/50" />
              <PasswordToggle visible={hienMKXacNhan} onClick={() => setHienMKXacNhan(visible => !visible)} disabled={dangTaiEmail} />
            </div>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" disabled={dangTaiEmail} onClick={() => datTrangThaiDoiEmail(false)} className="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200">
              {tr('Hủy')}
            </button>
            <button type="submit" disabled={dangTaiEmail || !emailMoi.trim() || !matKhauXacNhan} className="min-h-11 rounded-xl bg-ink-600 px-4 text-sm font-semibold text-white hover:bg-ink-700 disabled:opacity-50 dark:bg-ink-500 dark:hover:bg-ink-400">
              {dangTaiEmail ? tr('Đang xác thực...') : tr('Xác nhận đổi email')}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog open={hienFormMK} onClose={() => datTrangThaiDoiMatKhau(false)} busy={dangTaiMK} showCloseButton={false} title="Đổi mật khẩu">
        <form onSubmit={xuLyDoiMatKhau} autoComplete="off" className="space-y-4">
          {thongBaoMK && (
            <div role={thongBaoMK.loai === 'error' ? 'alert' : 'status'} className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium ${thongBaoMK.loai === 'success' ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400'}`}>
              {thongBaoMK.loai === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{tr(thongBaoMK.text)}</span>
            </div>
          )}
          <div>
            <label htmlFor="profile-current-password" className="block text-sm font-medium text-slate-600 dark:text-slate-400 mb-1.5">{tr("Mật khẩu hiện tại")}</label>
            <div className="relative">
              <input
                id="profile-current-password"
                type={hienMKCu ? 'text' : 'password'}
                value={matKhauCu}
                onChange={(e) => setMatKhauCu(e.target.value)}
                disabled={dangTaiMK}
                placeholder={tr("Nhập mật khẩu đang dùng")}
                className="min-h-11 w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl pl-4 pr-12 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/30 transition-shadow"
                required
              />
              <PasswordToggle visible={hienMKCu} onClick={() => setHienMKCu(!hienMKCu)} disabled={dangTaiMK} />
            </div>
          </div>
          <div>
            <label htmlFor="profile-new-password" className="block text-sm font-medium text-slate-600 dark:text-slate-400 mb-1.5">{tr("Mật khẩu mới")}</label>
            <div className="relative">
              <input
                id="profile-new-password"
                type={hienMKMoi ? 'text' : 'password'}
                value={matKhauMoi}
                onChange={(e) => setMatKhauMoi(e.target.value)}
                disabled={dangTaiMK}
                placeholder={tr("Tối thiểu 6 ký tự")}
                minLength={6}
                className="min-h-11 w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl pl-4 pr-12 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/30 transition-shadow"
                required
              />
              <PasswordToggle visible={hienMKMoi} onClick={() => setHienMKMoi(!hienMKMoi)} disabled={dangTaiMK} />
            </div>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" disabled={dangTaiMK} onClick={() => datTrangThaiDoiMatKhau(false)} className="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200">
              {tr('Hủy')}
            </button>
            <button
              type="submit"
              disabled={dangTaiMK}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-slate-900 disabled:opacity-70 dark:bg-slate-700 dark:hover:bg-slate-600"
            >
              <KeyRound className="w-4 h-4" />
              {dangTaiMK ? tr('Đang cập nhật...') : tr('Đổi mật khẩu')}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(dangerAction)}
        onClose={closeDangerModal}
        busy={dangerBusy}
        showCloseButton={false}
        title={dangerAction === 'delete' ? tr('Xóa tài khoản') : tr('Xóa dữ liệu')}
      >
        <form onSubmit={handleDangerConfirm} autoComplete="off" className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {dangerAction === 'delete'
              ? tr('Xóa vĩnh viễn tài khoản và dữ liệu của bạn.')
              : tr('Xóa dữ liệu LifeHub của bạn. Bạn vẫn có thể đăng nhập.')}
          </p>

          {dangerError && (
            <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
              {tr(dangerError)}
            </p>
          )}

          <div>
            <label htmlFor="danger-confirm-password" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
              {tr('Mật khẩu hiện tại')}
            </label>
            <div className="relative">
              <input
                id="danger-confirm-password"
                type={showDangerPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={dangerPassword}
                onChange={(e) => setDangerPassword(e.target.value)}
                disabled={dangerBusy}
                required
                className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-4 pr-12 text-sm dark:border-slate-600 dark:bg-slate-900/50 dark:text-white"
              />
              <PasswordToggle visible={showDangerPassword} onClick={() => setShowDangerPassword((v) => !v)} disabled={dangerBusy} />
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              ref={dangerCancelRef}
              type="button"
              disabled={dangerBusy}
              onClick={closeDangerModal}
              className="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {tr('Hủy')}
            </button>
            <button
              type="submit"
              disabled={dangerBusy || dangerCountdown > 0 || !dangerPassword}
              className="min-h-11 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {dangerBusy
                ? tr('Đang xử lý...')
                : dangerCountdown > 0
                  ? (dangerAction === 'delete'
                      ? tr('Xóa tài khoản ({0} giây)', dangerCountdown)
                      : tr('Xóa dữ liệu ({0} giây)', dangerCountdown))
                  : (dangerAction === 'delete' ? tr('Xóa tài khoản') : tr('Xóa dữ liệu'))}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

export default Profile;
