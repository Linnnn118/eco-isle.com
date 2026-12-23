/* Lazy loader for the two heavy, archive-only datasets.
   The island itself does not need the 12 MB field-photo library or the 3.5 MB
   observation table, so they are fetched only when an archive/map is opened,
   or warmed quietly after the game has started. */
(() => {
  'use strict';

  const FILES = {
    media: 'data/wildlife-media.js',
    observations: 'data/wildlife-observations.js',
    colors: 'data/wildlife-observation-colors.js',
  };
  const loaded = { media: false, observations: false, colors: false };
  const pending = new Map();

  function isReady(key) {
    if (key === 'media') return typeof window.WILDLIFE_MEDIA !== 'undefined';
    if (key === 'observations') return typeof window.WILDLIFE_OBSERVATIONS !== 'undefined';
    return typeof window.WILDLIFE_OBSERVATION_COLORS !== 'undefined';
  }

  function loadScript(file) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = file;
      script.async = true;
      script.dataset.lazyData = '';
      script.onload = () => resolve();
      script.onerror = () => {
        script.remove();
        reject(new Error('无法读取 ' + file));
      };
      document.head.append(script);
    });
  }

  function load(key) {
    if (loaded[key] || isReady(key)) {
      loaded[key] = true;
      return Promise.resolve();
    }
    if (pending.has(key)) return pending.get(key);
    const promise = loadScript(FILES[key]).then(() => {
      loaded[key] = true;
      pending.delete(key);
    }, error => {
      pending.delete(key);
      throw error;
    });
    pending.set(key, promise);
    return promise;
  }

  function ensure(keys) {
    return Promise.all(keys.map(load)).then(() => true);
  }

  window.IslandData = {
    ensureMedia: () => ensure(['media']),
    ensureObservations: () => ensure(['observations', 'colors']),
    ensureAtlasData: () => ensure(['media', 'observations', 'colors']),
    isReady(key) { return loaded[key] || isReady(key); },
    // Prefetch after the island has settled. Errors are deliberately silent:
    // an offline/local-file user can still open the game and retry on demand.
    warmAtlas() {
      if (window.__islandDataWarming) return window.__islandDataWarming;
      const run = () => ensure(['media', 'observations', 'colors']).catch(() => false);
      window.__islandDataWarming = new Promise(resolve => {
        if ('requestIdleCallback' in window) {
          requestIdleCallback(() => run().then(resolve), { timeout: 4500 });
        } else {
          setTimeout(() => run().then(resolve), 1800);
        }
      });
      return window.__islandDataWarming;
    },
  };
})();
