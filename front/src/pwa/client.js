export function createPwaClient({ window, navigator, enabled }) {
  let state = { online: navigator.onLine !== false, updateReady: false };
  let registration;
  let applyingUpdate = false;
  let started = false;
  let disposed = false;
  const listeners = new Set();
  const cleanups = [];
  function update(values) {
    if (disposed) return;
    state = { ...state, ...values };
    listeners.forEach((listener) => listener());
  }
  function listen(target, name, callback) {
    target.addEventListener(name, callback);
    cleanups.push(() => target.removeEventListener(name, callback));
  }
  function checkWaiting() {
    const updateReady = Boolean(registration?.waiting);
    if (updateReady !== state.updateReady) update({ updateReady });
  }
  return {
    getSnapshot: () => state,
    subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    start() {
      if (started) return;
      started = true;
      listen(window, 'online', () => { update({ online: true }); registration?.update().catch(() => {}); });
      listen(window, 'offline', () => update({ online: false }));
      if (!enabled || !window.isSecureContext || !navigator.serviceWorker) return;
      listen(navigator.serviceWorker, 'controllerchange', () => {
        checkWaiting();
        if (applyingUpdate) {
          applyingUpdate = false;
          window.location.reload();
        }
      });
      navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).then((result) => {
        if (disposed) return;
        registration = result;
        checkWaiting();
        const watchInstalling = () => {
          const worker = result.installing;
          if (worker) listen(worker, 'statechange', () => {
            if (['installed', 'activated', 'redundant'].includes(worker.state)) checkWaiting();
          });
        };
        watchInstalling();
        listen(result, 'updatefound', watchInstalling);
      }).catch(() => { /* The website remains usable if installation is unavailable. */ });
    },
    applyUpdate() {
      if (!registration?.waiting) {
        checkWaiting();
        return false;
      }
      applyingUpdate = true;
      registration.waiting.postMessage({ type: 'ACTIVATE_UPDATE' });
      return true;
    },
    dispose() { disposed = true; cleanups.forEach((cleanup) => cleanup()); listeners.clear(); },
  };
}
