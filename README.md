# ☕ 커피브루 & 진안고원 사천성 (`gowon3x3`)

전북 진안군 11개 읍·면 특산물과 마이산·용담호 등 지역 명소를 배경으로, **사천성(2꺾임 매칭) 퍼즐**과 **아이소메트릭 고원 카페 경영**을 결합한 순수 Vanilla HTML5 + CSS3 + ES6 JS PWA 웹게임입니다.

- **배포 URL**: https://feelsolids-oss.github.io/gowon3x3/
- **기술 스택**: 순수 HTML5 / CSS3 / ES6 IIFE (`window.CB*`), 번들러·프레임워크 없음, PWA + GitHub Pages 자동 배포
- **기준 규모 (v84+ 현행)**: 데크 최대 **30×30**, 본채 건축 **7단계(Stage 0~6)**, 타일 **17테마**, 본점 내부 1·2층 설비 + **11개 읍·면 지점**, JS 모듈 **15개**

---

## 1. 핵심 게임 루프 (초반 3분 3단계)

1. **① 사천성 퍼즐 1판 클리어** (`여유` / `오픈런` 모드, 1~10단계 + 무한 모드) → 원두(`beans`)·골드(`gold`) 및 주간 최고 단일 판 점수 획득
2. **② 원두 로스팅 & 판매** (수동 로스팅 미니게임 / 자동 영업 수익) → 원두를 골드로 전환
3. **③ 본채 1단계 건축 및 데크·인테리어 확장** → 분위기 점수(`vibe`) 상승 → 7단계 건축·30×30 데크·11개 지점·주간 가챠·읍·면 대항전으로 확장

---

## 2. JS 모듈 구조 (15개, 로드 순서)

| 순번 | 파일 | 전역 네임스페이스 | 역할 |
| :---: | --- | --- | --- |
| 1 | `js/config.js` | `CBConfig` | 밸런스 상수, Supabase 설정, 타일 17테마, 퍼즐 스테이지, 건물 7단계, 데크 30×30 확장, 가구/메뉴/설비/2층/11개 지점/가챠/미션 데이터 |
| 2 | `js/svgAssets.js` | `CBSvgAssets` | 사천성 퍼즐 타일 SVG(+WebP 하이브리드) 및 HUD·하단 네비게이션 벡터 아이콘 |
| 3 | `js/qr.js` | `CBQr` | 게임 주소 공유용 오프라인 QR 코드 캔버스 생성기 |
| 4 | `js/audio.js` | `CBAudio` | Web Audio API 기반 효과음(SFX) 및 배경음(BGM) 제어 |
| 5 | `js/weather.js` | `CBWeather` | 진안군 실시간 날씨 연동, 눈·비·야간 조명 효과 및 날씨 버프 계산 |
| 6 | `js/state.js` | `CBState` | 게임 상태 단일 저장소, `localStorage` 저장/자동 백업/손상 복구, 구형 세이브 마이그레이션, 주간 최고 단일 판 기록 |
| 7 | `js/ranking.js` | `CBAccount`, `CBRanking` | 간편 아이디 로그인, 클라우드 저장, `fetchBoards()` 30초 메모리 캐시 기반 주간 개인전·11개 읍·면전·베스트 카페 조회 |
| 8 | `js/lounge.js` | `CBLounge` | 진안고원 실시간 라운지 채팅(첫 열기 1회 로드 + Realtime 구독), 티커 및 데크 말풍선 연동 |
| 9 | `js/puzzle.js` | `CBPuzzle` | 2꺾임 BFS 사천성 퍼즐 엔진, 힌트·패섞기·콤보·피버타임, 단일 판 주간 점수 계산 |
| 10 | `js/cafe.js` | `CBCafe` | 30×30 아이소메트릭 외부 데크 캔버스 렌더러, 7단계 건물·가구 배치·손님 AI·말풍선(동시 1개, 2.5초, 간판 회피) |
| 11 | `js/interior.js` | `CBInterior` | 본점 내부 1층 바(5대 설비) 및 2층 루프탑·로스터리 캔버스 렌더러 |
| 12 | `js/landmarks.js` | `CBLandmarks` | 마이산·용담호·운일암반일암 등 진안군 랜드마크 배경 및 특별 오브젝트 렌더 |
| 13 | `js/franchise.js` | `CBFranchiseView` | 진안군 11개 읍·면 지점 맵 뷰 및 로열티 수익 관리 |
| 14 | `js/events.js` | `CBEventManager` | 현장 미니 이벤트 4종(커피부릉 60초 파견, 돌발 긴급 케이터링 콜, 3초 로스팅 미니게임, 데크 깜짝 원두 스팟) |
| 15 | `js/main.js` | (부트스트랩) | DOM 이벤트 바인딩, 모달 렌더링, 3단계 온보딩 코칭, HUD·토스트 안전 배치 및 전체 모듈 오케스트레이션 |

---

## 3. 세이브 키 및 마이그레이션 원칙

- **기본 세이브 키**: `localStorage['coffeebrew_tycoon_v1']` (클라우드 백업: Supabase `gowon_accounts.save_data`)
- **로컬 자동 백업 키**: `localStorage['coffeebrew_tycoon_v1_bak']` (로컬 전용, 서버 미동기화). `save()` 성공 직후 직전 정상 JSON을 백업하며, `load()` 파싱 실패 시 백업에서 자동 복구 후 `"이전 저장본으로 복구했어요"` 토스트를 표시합니다.
- **손상 원문 보존**: 백업까지 손상된 경우 원문을 `coffeebrew_tycoon_v1_corrupt_<timestamp>`에 보존한 뒤 기본값으로 안전 시작합니다.
- **하위 호환성 규칙**:
  - 신규 상태 필드는 반드시 `createDefaultState()`와 `load()`(`hydrateFromRaw`) 병합부에 기본값을 함께 추가합니다.
  - 레거시 타일 ID(`americano`, `croissant`, `omija`, `hipmangi`, `coffee_vroom` 등)는 절대 변경하지 않고 표시 이름·에셋만 교체합니다.

---

## 4. 모바일 360px 세로 전용 레이아웃 & PWA 캐시 갱신

- **뷰포트 규칙**: 모바일 세로 전용(`manifest.json` `orientation: portrait`, 최대 컬럼 폭 `520px` / 데스크톱 중앙 정렬 `560px`). `360×740` 기준 메인·퍼즐 모두 세로 스크롤 0, 최소 폰트 `12px`, 최소 터치 타깃 `40~44px`, 하단 탭(`78px`)과 CTA 겹침 0을 유지합니다.
- **캐시 갱신 절차**: CSS/JS/에셋 변경 시 반드시 아래 두 곳을 함께 갱신합니다.
  1. `sw.js` 상단의 `CACHE_VERSION` 문자열 +1 (신규 정적 파일 추가 시 `CORE_ASSETS`에도 등록)
  2. `index.html`의 해당 `<link>` / `<script>` `?v=...` 쿼리 스트링 갱신

---

## 5. Supabase 테이블 · 뷰 · RPC 목록

| 구분 | 이름 | 용도 |
| --- | --- | --- |
| Table | `gowon_accounts` | 간편 아이디 계정, `save_data`(JSONB) 클라우드 세이브 |
| Table | `gowon_rankings` | 주간 개인전 최고 단일 판 점수, 최고 스테이지, 분위기, 데크 스냅샷 |
| Table | `gowon_lounge_chats` | 진안고원 실시간 라운지 채팅 메시지(Realtime 구독) |
| View | `gowon_town_standings` | 11개 읍·면 주간 대항전 집계(상위 3명 합 ÷ 3.0 고정 분모 평균) |
| RPC / SQL | `supabase_security_hardening.sql`, `supabase_v82_constraints_update.sql` | 좋아요 증가·보안 정책(RLS)·확장 제약조건(`CHECK`) 마이그레이션 |

---

## 6. 로컬 실행 및 기타 폴더 안내

```bash
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000/index.html 접속 (PWA Service Worker는 localhost 또는 HTTPS에서만 활성화)
```

- `eosa-chuldu/`: 미참조 실험 빌드(별도 프로젝트로 분리 예정). `index.html` 및 메인 서비스 워커에서 참조하지 않습니다.
