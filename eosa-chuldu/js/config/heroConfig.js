import {
  GUARDIAN_SPECS,
  getMapaeSpec,
  ensureGuardianSaveState
} from "../systems/GuardianSystem.js";

export const HERO_CONFIG = {
  id: "amhaeng_eosa",
  displayName: "야행어사",
  tier: 1, // 1~5단계 승급 (목마패 -> 1마패 -> 3마패 -> 5마패 -> 옥마패)

  // 기본 전투 스탯 (레벨·장비·특산물 도감 보너스 합산 전 베이스)
  baseStats: {
    maxHp: 500,
    atk: 45,
    atkSpeed: 1.2,      // 초당 공격 횟수
    moveSpeed: 180,     // px/sec
    critRate: 0.10,     // 10%
    critDamage: 1.5,    // 150%
    accuracy: 100,      // 도깨비불 회피 파훼용 명중 수치
    potionThreshold: 0.5 // HP 50% 이하 시 홍삼 회복제 자동 사용
  },

  // 판정 및 평타 3연격 세팅
  combat: {
    hurtboxRadius: 14,
    detectRange: 360,
    comboSteps: [
      { step: 1, range: 90, arcDeg: 120, dmgMult: 1.0, maxTargets: 5, knockback: 8 },
      { step: 2, range: 95, arcDeg: 120, dmgMult: 1.1, maxTargets: 5, knockback: 8 },
      { step: 3, range: 115, arcDeg: 140, dmgMult: 1.4, maxTargets: 7, knockback: 14, spawnTalismans: 2 }
    ]
  },

  // 고유 궁극기: 마패 게이지 & 어사출두 피버
  mapaeSystem: {
    maxGauge: 100,
    gainPerHit: 1.5,
    gainPerKill: 5,
    autoCast: true,
    feverDurationSec: 10,
    feverBuffs: { atkSpeedMult: 1.5, moveSpeedMult: 1.3, summonGuardianId: "hipmang_spirit" }
  },

  // 6레이어 분리형 에셋 경로 (WebP 기준)
  visualLayers: {
    aura: "assets/hero/aura_tier1.webp",
    cloak: "assets/hero/cloak_tier1.webp",
    body: "assets/hero/body_tier1.webp",
    mapae: "assets/hero/mapae_wood.webp",
    weapon: "assets/hero/sword_saingeom_01.webp",
    palette: { primary: "#1B263B", accent: "#D94E34", vfx: "#38E4AE", ult: "#FFD166" }
  }
};

export const MAPAE_TIERS = [
  { tier: 1, name: "목마패", horses: 0, atkMult: 1.00, hpMult: 1.00, accBonus: 0, goldCost: 0, soulCost: 0, auraColor: "#38E4AE" },
  { tier: 2, name: "일마패", horses: 1, atkMult: 1.22, hpMult: 1.20, accBonus: 10, goldCost: 1200, soulCost: 25, auraColor: "#4CC9F0" },
  { tier: 3, name: "삼마패", horses: 3, atkMult: 1.50, hpMult: 1.45, accBonus: 22, goldCost: 4200, soulCost: 80, auraColor: "#FFD166" },
  { tier: 4, name: "오마패", horses: 5, atkMult: 1.85, hpMult: 1.75, accBonus: 36, goldCost: 12000, soulCost: 200, auraColor: "#FF9F1C" },
  { tier: 5, name: "옥마패", horses: 7, atkMult: 2.35, hpMult: 2.20, accBonus: 55, goldCost: 30000, soulCost: 450, auraColor: "#A8FFDB" }
];

export const HERO_SKILLS = [
  {
    id: "crescent",
    name: "청염 반월참",
    cooldown: 5.0,
    dmgMult: 2.5,
    range: 175,
    arcDeg: 165,
    knockback: 22,
    desc: "전방 넓은 부채꼴 범위에 250% 청염 검기를 폭발시킵니다."
  },
  {
    id: "talisman",
    name: "오방 부적진",
    cooldown: 8.0,
    dmgMult: 1.45,
    maxTargets: 6,
    range: 340,
    desc: "주변 적 최대 6기에게 추적 오방 부적을 연속 사출합니다."
  },
  {
    id: "thunder",
    name: "천벌 사인뢰",
    cooldown: 12.0,
    dmgMult: 2.8,
    maxTargets: 8,
    range: 300,
    stunSec: 1.5,
    desc: "범위 내 적 머리 위에 황금 벼락을 낙하시켜 280% 피해와 1.5초 기절을 부여합니다."
  }
];

export const UPGRADE_DEFS = [
  {
    id: "atk",
    name: "사인검 검기 단련",
    emoji: "🗡️",
    desc: "기본 공격력이 레벨당 +6 증가합니다.",
    perLevel: 6,
    unit: "공격력",
    baseGold: 90,
    goldGrowth: 1.24,
    soulEvery: 5
  },
  {
    id: "maxHp",
    name: "홍삼 단전 호흡",
    emoji: "❤️",
    desc: "최대 체력이 레벨당 +65 증가합니다.",
    perLevel: 65,
    unit: "최대체력",
    baseGold: 80,
    goldGrowth: 1.22,
    soulEvery: 5
  },
  {
    id: "accuracy",
    name: "심안(心眼) 명중 수련",
    emoji: "🎯",
    desc: "도깨비 회피를 꿰뚫는 명중이 레벨당 +4 증가합니다.",
    perLevel: 4,
    unit: "명중",
    baseGold: 110,
    goldGrowth: 1.26,
    soulEvery: 4
  },
  {
    id: "crit",
    name: "어사 급소 베기",
    emoji: "💥",
    desc: "치명타 확률 +1.2%, 치명타 피해 +4% 증가합니다.",
    perLevel: 1.2,
    unit: "치명타%",
    baseGold: 140,
    goldGrowth: 1.28,
    soulEvery: 3,
    maxLevel: 30
  },
  {
    id: "agility",
    name: "야행 축지 경공",
    emoji: "💨",
    desc: "공격속도 +0.04/s, 이동속도 +4 증가합니다.",
    perLevel: 0.04,
    unit: "공속",
    baseGold: 150,
    goldGrowth: 1.30,
    soulEvery: 3,
    maxLevel: 25
  }
];

export function getUpgradeCost(def, currentLv) {
  const gold = Math.floor(def.baseGold * Math.pow(def.goldGrowth, currentLv));
  const soul = currentLv > 0 && (currentLv + 1) % def.soulEvery === 0
    ? Math.max(1, Math.floor((currentLv + 1) / def.soulEvery) * 3)
    : 0;
  return { gold, soul };
}

export function getExpRequired(level) {
  return Math.floor(85 * Math.pow(1.26, level - 1));
}

/**
 * 기본 스탯 + 레벨 성장 + 무예 단련 + 도감 영구 보너스 + 마패 5단계 승급 + 동행 수호령 패시브 + 주막 음식 + 피버 합산
 */
export function computeHeroStats(saveState, codexItems, isFever = false, activeBuffs = {}, accDebuff = 0) {
  ensureGuardianSaveState(saveState);
  const base = HERO_CONFIG.baseStats;
  const lv = saveState.level || 1;
  const upg = saveState.upgrades || {};

  // 마패 5단계 승급 스펙
  const mapaeSpec = getMapaeSpec(saveState.tier || 1);
  const mb = mapaeSpec.bonuses;

  // 장착 수호령 패시브 & 레벨 보너스
  const eqId = saveState.guardians.equippedId || "guardian_hipmang";
  const gSpec = GUARDIAN_SPECS[eqId] || GUARDIAN_SPECS.guardian_hipmang;
  const gLv = saveState.guardians.levels[eqId] || 1;
  const gPassive = gSpec.passive;
  const guardianLvAtk = (gLv - 1) * 3;

  // 도감 영구 합산 보너스 (단일 및 복합 스탯 모두 합산)
  let codexAtk = 0;
  let codexHp = 0;
  let codexAcc = 0;
  let codexCrit = 0;
  let codexDef = 0;
  const regMap = saveState.codexRegistered || {};
  for (const item of codexItems) {
    if (regMap[item.id]) {
      const b = item.bonuses || {};
      codexAtk += b.atk || (item.statType === "atk" ? item.bonusValue || 0 : 0);
      codexHp += b.maxHp || (item.statType === "maxHp" ? item.bonusValue || 0 : 0);
      codexAcc += b.accuracy || (item.statType === "accuracy" ? item.bonusValue || 0 : 0);
      codexCrit += b.critRate || 0;
      codexDef += b.def || 0;
    }
  }

  // 레벨 성장치
  const lvAtk = (lv - 1) * 4;
  const lvHp = (lv - 1) * 38;
  const lvAcc = Math.floor((lv - 1) * 1.5);

  // 강화 성장치
  const upgAtk = (upg.atk || 0) * 6;
  const upgHp = (upg.maxHp || 0) * 65;
  const upgAcc = (upg.accuracy || 0) * 4;
  const upgCritRate = (upg.crit || 0) * 0.012;
  const upgCritDmg = (upg.crit || 0) * 0.04;
  const upgAtkSpd = (upg.agility || 0) * 0.04;
  const upgMoveSpd = (upg.agility || 0) * 4;

  // 주막 음식 버프
  const foodAcc = (activeBuffs.buckwheat_jelly || 0) > 0 ? 15 : 0;
  const foodAtkMult = (activeBuffs.seongsu_makgeolli || 0) > 0 ? 1.20 : 1.0;
  const foodAspdMult = (activeBuffs.black_ginseng_tea || 0) > 0 ? 1.20 : 1.0;

  // 피버 버프
  const feverAspdMult = isFever ? HERO_CONFIG.mapaeSystem.feverBuffs.atkSpeedMult : 1.0;
  const feverMoveMult = isFever ? HERO_CONFIG.mapaeSystem.feverBuffs.moveSpeedMult : 1.0;

  const maxHp = Math.round(base.maxHp + lvHp + upgHp + codexHp);
  const rawAtk = base.atk + lvAtk + upgAtk + codexAtk + mb.atkFlat + guardianLvAtk;
  const atk = Math.round(rawAtk * (1 + gPassive.atkMult) * foodAtkMult);

  const accuracy = Math.max(
    10,
    Math.round(base.accuracy + lvAcc + upgAcc + codexAcc + mb.accFlat + gPassive.accFlat + foodAcc - (accDebuff || 0))
  );

  const atkSpeed = Number(
    ((base.atkSpeed + upgAtkSpd) * (1 + mb.aspdAddPct + gPassive.atkSpdMult) * foodAspdMult * feverAspdMult).toFixed(2)
  );
  const moveSpeed = Math.round((base.moveSpeed + upgMoveSpd) * (1 + gPassive.moveSpdMult) * feverMoveMult);
  const critRate = Math.min(
    0.85,
    Number((base.critRate + upgCritRate + codexCrit + mb.critRateAdd + gPassive.critRateAdd).toFixed(3))
  );
  const critDamage = Number((base.critDamage + upgCritDmg + mb.critDmgAdd).toFixed(2));
  const def = codexDef;

  const combatPower = Math.round(
    atk * 8.5 * atkSpeed * (1 + critRate * (critDamage - 1)) +
    maxHp * 0.42 +
    accuracy * 3.2 +
    def * 12
  );

  return {
    maxHp,
    atk,
    atkSpeed,
    moveSpeed,
    critRate,
    critDamage,
    accuracy,
    def,
    combatPower,
    comboRangeMult: mb.comboRangeMult || 1.0,
    piercingWave3rd: Boolean(mb.piercingWave3rd),
    slashColor: mapaeSpec.slashColor || "#38E4AE",
    slash3rdColor: mapaeSpec.slash3rdColor || "#FFD166",
    tierInfo: {
      tier: mapaeSpec.tier,
      name: mapaeSpec.name,
      badgeText: mapaeSpec.badgeText
    },
    guardianSpec: gSpec,
    codexBonuses: { atk: codexAtk, maxHp: codexHp, accuracy: codexAcc, critRate: codexCrit, def: codexDef }
  };
}
