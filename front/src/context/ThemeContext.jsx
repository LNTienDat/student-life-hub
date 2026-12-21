import { createContext, useState, useContext, useEffect, useCallback, useMemo } from 'react';

const ThemeContext = createContext();

function getSystemTheme() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readInitialTheme() {
  const saved = localStorage.getItem('theme');
  const savedEye = localStorage.getItem('eyeComfort');
  if (saved === 'soft' || savedEye === '1' || savedEye === 'true' || savedEye === 'on') return 'light';
  if (saved === 'light' || saved === 'dark') return saved;
  return getSystemTheme();
}

function readInitialEyeComfort() {
  if (localStorage.getItem('theme') === 'soft') return true;
  const savedEye = localStorage.getItem('eyeComfort');
  if (savedEye === '1' || savedEye === 'true' || savedEye === 'on') return true;
  if (savedEye === '0' || savedEye === 'false' || savedEye === 'off') return false;
  return false;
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

  const cycleTheme = useCallback(() => {
    if (!eyeComfort && theme === 'light') {
      setThemeState('light');
      setEyeComfortState(true);
    } else if (eyeComfort) {
      setEyeComfortState(false);
      setThemeState('dark');
    } else {
      setThemeState('light');
      setEyeComfortState(false);
    }
  }, [eyeComfort, theme]);

  const value = useMemo(
    () => ({
      theme,
      eyeComfort,
      setTheme,
      setEyeComfort,
      toggleTheme,
      toggleEyeComfort,
      cycleTheme,
      doiTheme: toggleTheme,
    }),
    [theme, eyeComfort, setTheme, setEyeComfort, toggleTheme, toggleEyeComfort, cycleTheme]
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

