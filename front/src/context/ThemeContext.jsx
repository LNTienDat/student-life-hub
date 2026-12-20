import { createContext, useState, useContext, useEffect, useCallback, useMemo } from 'react';

const ThemeContext = createContext();

function getSystemTheme() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readInitialTheme() {
  const saved = localStorage.getItem('theme');
  if (saved === 'light' || saved === 'dark') return saved;
  if (saved === 'soft') return 'light';
  return getSystemTheme();
}

function readInitialEyeComfort() {
  const savedEye = localStorage.getItem('eyeComfort');
  if (savedEye === '1') return true;
  if (savedEye === '0') return false;
  return localStorage.getItem('theme') === 'soft';
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(readInitialTheme);
  const [eyeComfort, setEyeComfortState] = useState(readInitialEyeComfort);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.classList.toggle('soft', eyeComfort);
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-eye-comfort', eyeComfort ? 'on' : 'off');
    localStorage.setItem('theme', theme);
    localStorage.setItem('eyeComfort', eyeComfort ? '1' : '0');
  }, [theme, eyeComfort]);

  const setTheme = useCallback((nextTheme) => {
    if (nextTheme === 'light' || nextTheme === 'dark') {
      setThemeState(nextTheme);
    }
  }, []);

  const setEyeComfort = useCallback((nextValue) => {
    setEyeComfortState(Boolean(nextValue));
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((current) => (current === 'dark' ? 'light' : 'dark'));
  }, []);

  const toggleEyeComfort = useCallback(() => {
    setEyeComfortState((current) => !current);
  }, []);

  const value = useMemo(
    () => ({
      theme,
      eyeComfort,
      setTheme,
      setEyeComfort,
      toggleTheme,
      toggleEyeComfort,
      doiTheme: toggleTheme,
    }),
    [theme, eyeComfort, setTheme, setEyeComfort, toggleTheme, toggleEyeComfort]
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

