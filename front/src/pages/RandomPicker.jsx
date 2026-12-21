import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Dices, RotateCcw, Sparkles, UsersRound, X } from 'lucide-react';
import { t as tr } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import { useAuth } from '../context/AuthContext';
import PickerCanvas from './PickerCanvas';
import './RandomPicker.css';

const defaultStudents = ['An', 'Bình', 'Châu', 'Duy', 'Hà', 'Khang', 'Linh', 'Minh', 'Ngọc', 'Phúc', 'Quân', 'Thảo'];

function loadSavedStudents(storageKey) {
  try {
    const saved = localStorage.getItem(storageKey);
    if (typeof saved === 'string' && saved.trim()) return saved;
  } catch {
    // Storage can be unavailable in private browsing.
  }
  return defaultStudents.join(', ');
}

function saveStudentsList(storageKey, value) {
  try {
    localStorage.setItem(storageKey, value);
  } catch {
    // Ignore storage quota errors.
  }
}

function clearSavedStudents(storageKey) {
  try {
    localStorage.removeItem(storageKey);
  } catch {
    // Ignore storage errors.
  }
}

function parseStudents(value) {
  return [...new Set(value.split(/[\n,]+/).map((name) => name.trim()).filter(Boolean))].slice(0, 30);
}

export default function RandomPicker() {
  useLanguage();
  const { user } = useAuth();
  const storageKey = `slh:random-picker:v1:${user?.id || 'guest'}`;
  const [savedByKey, setSavedByKey] = useState({});
  const studentInput = Object.prototype.hasOwnProperty.call(savedByKey, storageKey)
    ? savedByKey[storageKey]
    : loadSavedStudents(storageKey);

  function setStudentInput(nextValue) {
    setSavedByKey((prev) => ({ ...prev, [storageKey]: nextValue }));
    saveStudentsList(storageKey, nextValue);
  }

  const students = useMemo(() => parseStudents(studentInput), [studentInput]);
  const [winner, setWinner] = useState(null);
  const [phase, setPhase] = useState('idle');
  const [showEditor, setShowEditor] = useState(false);
  const triggerRef = useRef(null);
  const timersRef = useRef([]);
  const activeWinner = winner && students.includes(winner) ? winner : null;

  useEffect(() => {
    if (!showEditor) return undefined;
    const prev = document.activeElement;
    const triggerEl = triggerRef.current;
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setShowEditor(false);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (prev?.isConnected) prev.focus();
      else triggerEl?.focus();
    };
  }, [showEditor]);

  function clearTimers() {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }

  useEffect(() => clearTimers, []);

  function pickStudent() {
    if (!students.length || phase !== 'idle') return;
    clearTimers();
    const selected = students[Math.floor(Math.random() * students.length)];
    setWinner(selected);
    setPhase('drop');
    timersRef.current.push(
      window.setTimeout(() => setPhase('race'), 650),
      window.setTimeout(() => setPhase('result'), 2500),
      window.setTimeout(() => setPhase('idle'), 3900),
    );
  }

  return (
    <div className="picker-page">
      <section className="picker-scene" aria-labelledby="picker-title">
        <PickerCanvas students={students} phase={phase} winner={activeWinner} />
        <header className="picker-header">
          <div>
            <Link to="/dashboard" className="picker-kicker inline-flex items-center gap-1.5 mb-1 opacity-80 hover:opacity-100 transition-opacity">
              <ArrowLeft size={14} /> {tr("Quay về Trang chủ")}
            </Link>
            <p className="picker-kicker"><Sparkles size={15} /> {tr("Trò chơi gọi tên")}</p>
            <h1 id="picker-title">{tr("Ai sẽ ăn phô mai?")}</h1>
            <p>{tr("Chú mèo thả phô mai, một bạn chuột may mắn sẽ được gọi lên trả bài.")}</p>
          </div>
          <button ref={triggerRef} className="student-editor-trigger" type="button" onClick={() => setShowEditor(true)}>
            <UsersRound size={18} /> {tr("Danh sách ({0})", students.length)}
          </button>
        </header>

        <p className={`scene-message ${phase !== 'idle' ? 'scene-message--active' : ''}`}>
          {phase === 'drop' ? tr('Phô mai đang rơi!') : phase === 'race' ? tr('Ai sẽ chạy đến trước đây…') : phase === 'result' ? tr('Đã có kết quả!') : tr('Sẵn sàng thả phô mai!')}
        </p>

        <div className="sr-only" aria-live="polite">
          {students.length ? tr('Có {0} học sinh trong sân chơi.', students.length) : tr('Hãy thêm ít nhất một tên học sinh.')}
        </div>
        {activeWinner && phase === 'result' && (
          <aside className="winner-banner" role="status">
            <span className="winner-cheese">🧀</span>
            <div><small>{tr("Hôm nay lên trả bài là")}</small><strong>{activeWinner}!</strong></div>
            <button type="button" onClick={() => setWinner(null)} aria-label={tr("Đóng kết quả")}><X size={18} /></button>
          </aside>
        )}

        <div className="picker-actions">
          <button className="pick-button" type="button" onClick={pickStudent} disabled={!students.length || phase !== 'idle'}>
            <Dices size={20} />{phase !== 'idle' ? tr('Đang chọn...') : tr('Thả phô mai')}
          </button>
          <button className="reset-button" type="button" onClick={() => { clearTimers(); setWinner(null); setPhase('idle'); const fallback = defaultStudents.join(', '); setSavedByKey((prev) => ({ ...prev, [storageKey]: fallback })); clearSavedStudents(storageKey); }}>
            <RotateCcw size={18} /> {tr("Đặt lại")}
          </button>
        </div>
      </section>

      {showEditor && (
        <div className="student-modal-backdrop" role="presentation" onMouseDown={() => setShowEditor(false)}>
          <section className="student-modal" role="dialog" aria-modal="true" aria-labelledby="student-modal-title" onMouseDown={(event) => event.stopPropagation()}>
            <button type="button" className="modal-close" aria-label={tr("Đóng")} onClick={() => setShowEditor(false)}><X size={20} /></button>
            <p className="picker-kicker"><UsersRound size={15} /> {tr("Lớp của bạn")}</p>
            <h2 id="student-modal-title">{tr("Danh sách chú chuột")}</h2>
            <p>{tr("Nhập mỗi tên trên một dòng hoặc ngăn cách bằng dấu phẩy.")}</p>
            <textarea value={studentInput} onChange={(event) => setStudentInput(event.target.value)} rows={8} autoFocus />
            <div className="modal-footer">
              <span>{tr("{0}/30 học sinh", students.length)}</span>
              <button type="button" className="modal-save" onClick={() => { saveStudentsList(storageKey, studentInput); setShowEditor(false); }}>{tr("Xong")}</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
