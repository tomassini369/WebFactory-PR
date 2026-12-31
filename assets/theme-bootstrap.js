// Match locale and theme before lazy routes or the application bundle paint.
document.documentElement.lang = 'en';
try {
  var wfInitialLanguage = localStorage.getItem('webfactory-language');
  if (wfInitialLanguage === 'es' || wfInitialLanguage === 'en') document.documentElement.lang = wfInitialLanguage;
} catch (_) { /* Use the platform default when storage is unavailable. */ }

// Shared by the first paint and React, including restored Safari tabs.
window.wfAppearance = (function () {
  const memory = new Map();
  function settings(path, now) {
    if (path === '/' || /^\/(?:cuenta|pagar|negocios\/[^/]+|pay\/[^/]+\/[^/]+|track\/[^/]+)\/?$/.test(path)) {
      const hour = now.getHours();
      const light = hour >= 6 && hour < 19;
      // Next local boundary identifies this period, including nights across midnight.
      const boundary = new Date(now);
      if (hour >= 19) boundary.setDate(boundary.getDate() + 1);
      boundary.setHours(light ? 19 : 6, 0, 0, 0);
      return {area:'market', fallback:light?'light':'dark', until:boundary.getTime()};
    }
    if (/^\/client-admin\/?$/.test(path)) return {area:'business', fallback:'dark'};
    if (/^\/(?:sites|templates)\/[^/]+\/?$/.test(path)) return {area:'site', fallback:'dark'};
    return {area:'platform', fallback:'light'};
  }
  function resolve(path, choice) {
    const {area, fallback, until} = settings(path, new Date());
    const key = 'webfactory-theme-v3-' + area;
    const suffix = until ? ':' + until : '';
    if (choice === 'light' || choice === 'dark') {
      const entry = choice + suffix;
      try { localStorage.setItem(key, entry); memory.delete(key); }
      catch (_) { memory.set(key, entry); }
    }
    let saved = memory.get(key);
    try { saved = saved || localStorage.getItem(key); } catch (_) {}
    return saved === 'light'+suffix ? 'light' : saved === 'dark'+suffix ? 'dark' : fallback;
  }
  return {resolve, scheduled:path=>settings(path,new Date()).area==='market'};
})();
document.documentElement.dataset.wfTheme = window.wfAppearance.resolve(location.pathname);
if (!/^\/(?:sites|templates)\/[^/]+\/?$/.test(location.pathname)) document.documentElement.dataset.wfPlatformTheme = 'true';
