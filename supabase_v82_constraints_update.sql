-- ============================================================================
-- supabase_v82_constraints_update.sql
-- 진안고원사천성 (gowon3x3) — public.gowon_rankings CHECK 제약조건 확장 마이그레이션
-- ----------------------------------------------------------------------------
-- [목적]
--   - 본채 7단계(0~6), 2층 루프탑 설비(1층 25 + 2층 50 = 75레벨), 무한 명예 후원(분위기),
--     향후 데크 크기/지점 확장에 대응해 CHECK 제약조건 충돌로 인한 랭킹 동기화 실패를 방지합니다.
-- [안전 보장]
--   - 기존 gowon_rankings 운영 데이터 및 gowon_town_standings(Top 3 고정 ÷3 평균 뷰)를
--     전혀 삭제하거나 변형하지 않습니다.
--   - Supabase SQL Editor에서 그대로 복사·실행(Run)하면 즉시 적용됩니다.
-- ============================================================================

BEGIN;

-- 1) 기존 제약조건 안전 제거 (존재하지 않아도 오류 없음)
ALTER TABLE public.gowon_rankings
  DROP CONSTRAINT IF EXISTS chk_gowon_deck_size_valid,
  DROP CONSTRAINT IF EXISTS chk_gowon_build_level_range,
  DROP CONSTRAINT IF EXISTS chk_gowon_cafe_vibe_range,
  DROP CONSTRAINT IF EXISTS chk_gowon_max_stage_range,
  DROP CONSTRAINT IF EXISTS chk_gowon_branch_count_range,
  DROP CONSTRAINT IF EXISTS chk_gowon_equip_lv_range,
  DROP CONSTRAINT IF EXISTS chk_gowon_likes_nonneg;

-- 2) 확장된 허용 범위로 CHECK 제약조건 재등록
ALTER TABLE public.gowon_rankings
  -- 데크 크기: 기존 (14,18,22,26,30) 포함, 향후 확장(34~64 짝수 그리드)까지 허용
  ADD CONSTRAINT chk_gowon_deck_size_valid
    CHECK (deck_size >= 14 AND deck_size <= 64 AND (deck_size % 2) = 0),

  -- 본채 건축 단계: 기존 0..4 -> 현재 0..6(7단계) 및 향후 확장 대비 0..20 허용
  ADD CONSTRAINT chk_gowon_build_level_range
    CHECK (build_level >= 0 AND build_level <= 20),

  -- 카페 분위기 점수: 기존 200,000 -> 2층·11개 지점·명예 후원 확장 대비 10,000,000 허용
  ADD CONSTRAINT chk_gowon_cafe_vibe_range
    CHECK (cafe_vibe >= 0 AND cafe_vibe <= 10000000),

  -- 최고 사천성 스테이지: 기존 9,999 -> 99,999 허용
  ADD CONSTRAINT chk_gowon_max_stage_range
    CHECK (max_stage >= 1 AND max_stage <= 99999),

  -- 프랜차이즈 지점 수: 기존 1..11 -> 향후 확장 대비 1..30 허용
  ADD CONSTRAINT chk_gowon_branch_count_range
    CHECK (branch_count >= 1 AND branch_count <= 30),

  -- 설비 총 레벨: 기존 0..25(1층 전용) -> 1층(25)+2층(50) 및 향후 확장 대비 0..200 허용
  ADD CONSTRAINT chk_gowon_equip_lv_range
    CHECK (equip_total_lv >= 0 AND equip_total_lv <= 200),

  -- 이웃 카페 응원 하트 수: 기존 1,000,000 -> 10,000,000 허용
  ADD CONSTRAINT chk_gowon_likes_nonneg
    CHECK (likes_count >= 0 AND likes_count <= 10000000);

COMMIT;

-- PostgREST 스키마 캐시 즉시 갱신
NOTIFY pgrst, 'reload schema';
