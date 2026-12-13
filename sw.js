// ============================================================================
// sw.js — 커피브루 키우기 PWA 서비스 워커 (코드 Network-First + 에셋 캐시 갱신)
// ============================================================================

// v91: 월간 커피부릉 이벤트 추가 (월간 랭킹 탭 / 출동 일지 / 우승 소환권 QR)
// 배포 전 Supabase SQL Editor에서 supabase_monthly_coffeevroom.sql을 실행해야 월간 순위가 표시됩니다.
// 출동 사진(assets/dispatch/*)은 CORE_ASSETS에 넣지 않습니다(초기 로드 용량 보호).
const CACHE_VERSION = 'coffeebrew-pwa-v95-notice-illust';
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
  './js/events.js',
  './js/main.js',
  './assets/app_icon.png',
  './assets/monthly_notice_bg.webp',
  './assets/tile_seongsu_makgeolli.webp',
  './assets/tile_jucheon_pyogo.webp',
  './assets/tile_ancheon_podo.webp',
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
