// ============================================================================
// sw.js — 커피브루 키우기 PWA 서비스 워커 (코드 Network-First + 에셋 캐시 갱신)
// ============================================================================

// v97: 초기 프리캐시(CORE_ASSETS) 경량화 + 비핵심 일러스트(내부 바/2F/이벤트/가챠/11개 지점)는 런타임 SWR 캐시로 분리
const CACHE_VERSION = 'coffeebrew-pwa-v117-four-seasons-liveops';
const RUNTIME_ASSET_CACHE = 'coffeebrew-assets-runtime-v8';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './favicon.svg',
  './css/style.css',
  './js/config.js',
  './js/svgAssets.js',
  './js/qr.js',
  './js/audio.js',
  './js/weather.js',
  './js/seasonTheme.js',
  './js/state.js',
  './js/avatarConfig.js',
  './js/avatarRenderer.js',
  './js/ranking.js',
  './js/lounge.js',
  './js/puzzle.js',
  './js/cafe.js',
  './js/interior.js',
  './js/landmarks.js',
  './js/franchise.js',
  './js/events.js',
  './js/main.js',
  './assets/app_icon.png',
  './assets/deck_iso_base.webp',
  './assets/building_stage2_yellow.webp',
  './assets/statue_week2_dahee.webp',
  './assets/tile_seongsu_makgeolli.webp',
  './assets/tile_jucheon_pyogo.webp',
  './assets/tile_ancheon_podo.webp',
  './assets/tiles_sheet_1.webp'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_VERSION && k !== RUNTIME_ASSET_CACHE)
          .map((oldKey) => caches.delete(oldKey))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isCodeOrDoc =
    req.mode === 'navigate' ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.json');

  // HTML/JS/CSS/manifest: Network-First + no-cache 재검증 (항상 최신 업데이트 우선 반영)
  if (isCodeOrDoc) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  // 이미지 등 정적 에셋: 런타임 전용 캐시(RUNTIME_ASSET_CACHE)에 Stale-While-Revalidate 저장
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(RUNTIME_ASSET_CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
