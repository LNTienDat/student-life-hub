(function () {
  try {
    var saved = localStorage.getItem('theme');
    var savedEye = localStorage.getItem('eyeComfort');
    var root = document.documentElement;
    var eyeComfort = saved === 'soft' || savedEye === '1' || savedEye === 'true' || savedEye === 'on';
    var isDark = !eyeComfort && (saved === 'dark' || ((!saved || saved === 'system') && window.matchMedia('(prefers-color-scheme: dark)').matches));

    root.classList.remove('dark', 'soft');
    if (isDark) root.classList.add('dark');
    if (eyeComfort) root.classList.add('soft');

    root.setAttribute('data-theme', isDark ? 'dark' : 'light');
    root.setAttribute('data-eye-comfort', eyeComfort ? 'on' : 'off');
  } catch { /* Theme initialization is optional. */ }
})();
