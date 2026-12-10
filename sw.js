// ============================================================================
// sw.js — 커피브루 키우기 PWA 서비스 워커 (코드 Network-First + 에셋 캐시 갱신)
// ============================================================================

const CACHE_VERSION = 'coffeebrew-pwa-v85';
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
  './js/state.js',
  './js/ranking.js',
  './js/lounge.js',
  './js/puzzle.js',
  './js/cafe.js',
  './js/interior.js',
  './js/landmarks.js',
  './js/franchise.js',
  './js/main.js',
  './assets/app_icon.png',
  './assets/fever_border.png',
  './assets/tile_seongsu_makgeolli.webp',
  './assets/tile_jucheon_pyogo.webp',
  './assets/tile_ancheon_podo.webp',
  './assets/tile_jinan_hongsam.webp',
  './assets/tile_ppamangi.webp',
  './assets/tile_ancheon_subak.webp',
  './assets/tile_jeongcheon_gotgam.webp',
  './assets/tile_maryeong_goguma.webp',
  './assets/tile_maisan.webp',
  './assets/tile_yongdamho.webp',
  './assets/tile_gowon_sagwa.webp',
  './assets/tile_unilam.webp',
  './assets/tile_bugwi_meta.webp',
  './assets/tile_kim_junghoon.webp',
  './assets/tile_kim_junghyo.webp',
  './assets/special_champion_dahee.webp',
  './assets/interior_room_base.webp',
  './assets/interior_eq_roaster.webp',
  './assets/interior_eq_grinder.webp',
  './assets/interior_eq_espresso.webp',
  './assets/interior_eq_brewing.webp',
  './assets/interior_eq_deli.webp',
  './assets/interior_2f_base.webp'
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
          .filter((k) => k !== CACHE_VERSION)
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

  // 이미지 등 정적 에셋: Stale-While-Revalidate (빠른 표시 + 백그라운드 최신화)
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
