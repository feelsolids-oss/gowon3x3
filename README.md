# ☕ 커피브루 키우기 × 진안군 사천성 (BREWCOFFEE Lab)

전북 진안군을 배경으로 전 세대(초등학생~어르신)가 즐길 수 있는 **사천성(같은 그림 짝맞추기) 퍼즐**과 《아이러브커피》 감성의 **14m×14m 우드 데크 5단계 건축·카페 경영 타이쿤**이 결합된 반응형 웹게임입니다.

- **실시간 플레이 주소**: https://feelsolids-oss.github.io/gowon3x3/

## 모듈 구조
- `index.html`: 모바일 세로 9:16(최대 폭 520px 중앙 정렬) 앱 뷰포트, 상단 HUD & 가이드 퀘스트 바, 하단 2탭, 건축/꾸미기/메뉴/랭킹 모달
- `css/style.css`: 따뜻한 우드 & 크림 아이보리 UI, 시니어 친화 고대비 타이포그래피, 건물 착지('쿵') 바운스 & 타일 애니메이션
- `js/config.js`: `GAME_CONFIG`, `ASSET_PATHS`, 16종 `TILE_THEMES`, `STAGE_PRESETS`(1~10단계), `BUILDING_STAGES`(0~4단계), `FURNITURE_CATALOG`, `MENU_CATALOG`, `QUEST_LIST`
- `js/audio.js`: Web Audio API 효과음 신디사이저 (콤보 피치 상승, 건물 팡파르, 코인음, 음소거)
- `js/state.js`: `localStorage`(`coffeebrew_tycoon_v1`) 자동 저장, 재화·14×14 가구 배치·메뉴 재고·DDA·퀘스트 관리, 하이브리드 이미지 로더 캐시
- `js/puzzle.js`: `(R+2)×(C+2)` 사천성 BFS 경로 탐색, Canvas 황금 연결선·파티클(0.22초), 교착 자동 셔플(20회 안전장치), 여유/오픈런 2트랙, 무한 모드, DDA(+15초)
- `js/cafe.js`: 14m×14m 우드 데크 Canvas, `ASSET_PATHS` 하이브리드 폴백, 5단계 건축, 그리드 가구 배치/이동, 손님 AI 상태 머신, 커피부릉 파견
- `js/main.js`: 앱 초기화, 탭 전환, 건축/꾸미기/메뉴/랭킹 모달, 가이드 퀘스트 보상 연결

## 에셋 교체 & 시즌 확장
- `assets/` 폴더에 `js/config.js`의 `ASSET_PATHS` 경로대로 이미지(`deck_base.jpg`, 건물·가구·타일 PNG)를 넣으면 자동으로 적용되며, 파일이 없어도 깨진 이미지 없이 내장 벡터 일러스트로 렌더링됩니다.
- 모든 밸런스 수치와 시즌 가구(`season: 'basic'`)는 `js/config.js`에서만 수정·추가하면 전체 게임에 즉시 반영됩니다.
