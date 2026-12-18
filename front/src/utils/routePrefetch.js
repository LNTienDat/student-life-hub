const prefetched = new Set();

const ROUTE_LOADERS = {
  '/dashboard': () => import('../pages/Dashboard'),
  '/mon-hoc': () => import('../pages/MonHoc'),
  '/lich-hoc': () => import('../pages/ThoiKhoaBieu'),
  '/deadline': () => import('../pages/Deadline'),
  '/tai-chinh': () => import('../pages/TaiChinh'),
  '/ho-so': () => import('../pages/Profile'),
};

export function prefetchRoute(path) {
  const load = ROUTE_LOADERS[path];
  if (!load || prefetched.has(path)) return;
  prefetched.add(path);
  try {
    Promise.resolve(load()).catch(() => {
      prefetched.delete(path);
    });
  } catch {
    prefetched.delete(path);
  }
}
