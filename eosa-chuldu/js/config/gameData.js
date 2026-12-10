export const WORLD_CONFIG = {
  width: 1600,
  height: 1600,
  bossSummonKills: 15,
  potionCooldownSec: 1.5,
  potionHealRatio: 0.48,
  potionFlatHeal: 75
};

/**
 * 보스 소환 기믹(분신/호위병)에서 즉시 참조할 수 있는 몬스터 원형 카탈로그
 */
export const SUMMON_MONSTER_TEMPLATES = {
  monster_fire_clone: {
    id: "monster_fire_clone",
    type: "monster_fire",
    name: "둔갑 자색 도깨비불",
    color: "#9D4EDD",
    accent: "#E0AAFF",
    hp: 340,
    atk: 18,
    evasion: 118,
    speed: 96,
    radius: 16,
    isRanged: true,
    attackRange: 215,
    exp: 12,
    gold: [10, 18],
    soulChance: 0.08,
    drops: []
  },
  monster_pojol_guard: {
    id: "monster_pojol_guard",
    type: "monster_pojol",
    name: "흑사또 호위 포졸귀",
    color: "#4A4E69",
    accent: "#D94E34",
    hp: 1350,
    atk: 34,
    evasion: 155,
    speed: 94,
    radius: 20,
    exp: 35,
    gold: [30, 50],
    soulChance: 0.10,
    drops: []
  }
};

/**
 * 제1장 진안고원 5대 설화·탐관오리 토벌 사냥터
 */
export const STAGES = [
  {
    id: "1-1",
    index: 0,
    name: "1-1 밤안개 장터 고개",
    recAccuracy: 95,
    maxMonsters: 18,
    spawnInterval: 0.95,
    theme: {
      groundBase: "#161d2b",
      groundTile: "#1d2637",
      accentColor: "#e09f3e",
      fogColor: "rgba(25, 36, 58, 0.25)",
      propType: "market"
    },
    monsters: [
      {
        id: "dokkaebi_broom",
        type: "dokkaebi_broom",
        name: "몽당비 도깨비",
        color: "#8d6e63",
        accent: "#72efdd",
        hp: 155,
        atk: 12,
        evasion: 88,
        speed: 82,
        radius: 18,
        exp: 16,
        gold: [12, 20],
        soulChance: 0.10,
        drops: [
          { itemId: "old_paeraengi", chance: 0.14 }
        ]
      },
      {
        id: "monster_pojol",
        type: "monster_pojol",
        name: "장세 수탈 포졸귀",
        color: "#4a4e69",
        accent: "#d94e34",
        hp: 195,
        atk: 15,
        evasion: 95,
        speed: 86,
        radius: 19,
        exp: 20,
        gold: [16, 25],
        soulChance: 0.12,
        drops: [
          { itemId: "broken_yukmo_club", chance: 0.14 },
          { itemId: "old_paeraengi", chance: 0.08 }
        ]
      }
    ],
    boss: {
      id: "dokkaebi_ssireum",
      type: "dokkaebi_ssireum",
      name: "외다리 씨름꾼 도깨비",
      titleTag: "들배지기 괴력 두목",
      color: "#c84b31",
      accent: "#ffd166",
      hp: 3200,
      atk: 18,
      evasion: 98,
      speed: 98,
      radius: 34,
      bossScale: 1.9,
      knockbackImmune: true,
      pattern: "ssireum_charge",
      exp: 190,
      gold: [220, 310],
      soulCount: 5,
      drops: [
        { itemId: "old_paeraengi", chance: 0.70 },
        { itemId: "broken_yukmo_club", chance: 0.70 }
      ]
    }
  },
  {
    id: "1-2",
    index: 1,
    name: "1-2 하늘 삼나무 숲길",
    recAccuracy: 115,
    maxMonsters: 20,
    spawnInterval: 0.88,
    theme: {
      groundBase: "#101e24",
      groundTile: "#162932",
      accentColor: "#c77dff",
      fogColor: "rgba(56, 38, 98, 0.22)",
      propType: "forest"
    },
    monsters: [
      {
        id: "dokkaebi_broom_forest",
        type: "dokkaebi_broom",
        name: "몽당비 도깨비",
        color: "#8d6e63",
        accent: "#38e4ae",
        hp: 320,
        atk: 20,
        evasion: 112,
        speed: 92,
        radius: 18,
        exp: 32,
        gold: [26, 40],
        soulChance: 0.15,
        drops: [
          { itemId: "forged_ginseng_ledger", chance: 0.13 }
        ]
      },
      {
        id: "monster_fire",
        type: "monster_fire",
        name: "자색 도깨비불",
        color: "#9d4edd",
        accent: "#e0aaff",
        hp: 280,
        atk: 22,
        evasion: 119,
        speed: 96,
        radius: 17,
        isRanged: true,
        attackRange: 215,
        exp: 35,
        gold: [30, 46],
        soulChance: 0.18,
        drops: [
          { itemId: "fox_spirit_orb", chance: 0.13 },
          { itemId: "forged_ginseng_ledger", chance: 0.09 }
        ]
      }
    ],
    boss: {
      id: "dokkaebi_fox",
      type: "dokkaebi_fox",
      name: "백년 둔갑 호방 여우",
      titleTag: "산삼 공물장 위조범",
      color: "#5a189a",
      accent: "#e0aaff",
      hp: 6500,
      atk: 26,
      evasion: 125,
      speed: 105,
      radius: 34,
      bossScale: 1.95,
      knockbackImmune: false,
      pattern: "fox_illusion",
      exp: 390,
      gold: [450, 600],
      soulCount: 8,
      drops: [
        { itemId: "forged_ginseng_ledger", chance: 0.75 },
        { itemId: "fox_spirit_orb", chance: 0.65 }
      ]
    }
  },
  {
    id: "1-3",
    index: 2,
    name: "1-3 물안개 수몰 나루",
    recAccuracy: 135,
    maxMonsters: 20,
    spawnInterval: 0.85,
    theme: {
      groundBase: "#0f1a2c",
      groundTile: "#15253d",
      accentColor: "#4ea8de",
      fogColor: "rgba(38, 78, 128, 0.25)",
      propType: "river"
    },
    monsters: [
      {
        id: "monster_ajeon",
        type: "monster_ajeon",
        name: "환곡 장부 아전귀",
        color: "#6d3b5e",
        accent: "#ffd166",
        hp: 720,
        atk: 30,
        evasion: 134,
        speed: 90,
        radius: 19,
        exp: 60,
        gold: [54, 80],
        soulChance: 0.20,
        drops: [
          { itemId: "hole_grain_measure", chance: 0.14 },
          { itemId: "jinan_ginseng_root", chance: 0.10 }
        ]
      },
      {
        id: "monster_water",
        type: "monster_water",
        name: "수몰 안개 수귀",
        color: "#1b4965",
        accent: "#72efdd",
        hp: 790,
        atk: 33,
        evasion: 138,
        speed: 96,
        radius: 19,
        exp: 66,
        gold: [58, 86],
        soulChance: 0.22,
        drops: [
          { itemId: "yongdam_black_scale", chance: 0.13 },
          { itemId: "jinan_ginseng_root", chance: 0.10 }
        ]
      }
    ],
    boss: {
      id: "monster_imugi",
      type: "monster_imugi",
      name: "용담 흑린 이무기",
      titleTag: "수몰 나루의 독안개 재앙",
      color: "#1d3557",
      accent: "#ff4d6d",
      hp: 14000,
      atk: 38,
      evasion: 140,
      speed: 102,
      radius: 38,
      bossScale: 2.15,
      knockbackImmune: true,
      pattern: "imugi_poison_mist",
      exp: 760,
      gold: [900, 1200],
      soulCount: 12,
      drops: [
        { itemId: "hole_grain_measure", chance: 0.70 },
        { itemId: "yongdam_black_scale", chance: 0.70 },
        { itemId: "jinan_ginseng_root", chance: 0.65 }
      ]
    }
  },
  {
    id: "1-4",
    index: 3,
    name: "1-4 구름 벼랑 바위골",
    recAccuracy: 160,
    maxMonsters: 21,
    spawnInterval: 0.82,
    theme: {
      groundBase: "#1c1d27",
      groundTile: "#262836",
      accentColor: "#f4a261",
      fogColor: "rgba(70, 68, 86, 0.24)",
      propType: "cliff"
    },
    monsters: [
      {
        id: "dokkaebi_cauldron",
        type: "dokkaebi_cauldron",
        name: "솥뚜껑 방패 도깨비",
        color: "#6b705c",
        accent: "#e76f51",
        hp: 1550,
        atk: 42,
        evasion: 158,
        speed: 82,
        radius: 22,
        exp: 118,
        gold: [108, 152],
        soulChance: 0.25,
        drops: [
          { itemId: "jeongcheon_persimmon_pack", chance: 0.13 },
          { itemId: "broken_corrupt_seal", chance: 0.09 }
        ]
      },
      {
        id: "monster_golem",
        type: "monster_golem",
        name: "반일암 절벽 골렘",
        color: "#5c677d",
        accent: "#f4a261",
        hp: 1780,
        atk: 46,
        evasion: 163,
        speed: 75,
        radius: 23,
        exp: 132,
        gold: [118, 168],
        soulChance: 0.26,
        drops: [
          { itemId: "jeongcheon_persimmon_pack", chance: 0.12 },
          { itemId: "broken_corrupt_seal", chance: 0.11 }
        ]
      }
    ],
    boss: {
      id: "monster_satto",
      type: "monster_satto",
      name: "금두꺼비 흑사또",
      titleTag: "진안 고혈 수탈의 원흉",
      color: "#800f2f",
      accent: "#ffd166",
      hp: 29000,
      atk: 52,
      evasion: 165,
      speed: 90,
      radius: 40,
      bossScale: 2.2,
      knockbackImmune: true,
      pattern: "satto_seal_drop",
      exp: 1550,
      gold: [1850, 2450],
      soulCount: 18,
      drops: [
        { itemId: "jeongcheon_persimmon_pack", chance: 0.75 },
        { itemId: "broken_corrupt_seal", chance: 0.75 }
      ]
    }
  },
  {
    id: "1-5",
    index: 4,
    name: "1-5 천년 돌탑 봉우리",
    recAccuracy: 190,
    maxMonsters: 22,
    spawnInterval: 0.78,
    theme: {
      groundBase: "#181424",
      groundTile: "#231d33",
      accentColor: "#ffd166",
      fogColor: "rgba(92, 56, 114, 0.24)",
      propType: "pagoda"
    },
    monsters: [
      {
        id: "monster_pagoda",
        type: "monster_pagoda",
        name: "석탑 수호병",
        color: "#6c648b",
        accent: "#ffd166",
        hp: 3100,
        atk: 62,
        evasion: 187,
        speed: 86,
        radius: 22,
        exp: 225,
        gold: [215, 295],
        soulChance: 0.32,
        drops: [
          { itemId: "millennium_moss_stone", chance: 0.14 },
          { itemId: "maisan_tapsa_piece", chance: 0.11 }
        ]
      },
      {
        id: "monster_warrior",
        type: "monster_warrior",
        name: "흑염 도깨비 무사",
        color: "#3c096c",
        accent: "#ff5d8f",
        hp: 3550,
        atk: 68,
        evasion: 193,
        speed: 98,
        radius: 23,
        exp: 260,
        gold: [245, 340],
        soulChance: 0.36,
        drops: [
          { itemId: "maisan_tapsa_piece", chance: 0.12 },
          { itemId: "golden_geumcheok_shard", chance: 0.09 }
        ]
      }
    ],
    boss: {
      id: "monster_king",
      type: "monster_king",
      name: "금척을 삼킨 대도깨비 왕",
      titleTag: "마이산 신물 금척 찬탈자 · 승급 혼불 대량 보유",
      color: "#5a189a",
      accent: "#ffd166",
      hp: 64000,
      atk: 75,
      evasion: 195,
      speed: 98,
      radius: 44,
      bossScale: 2.4,
      knockbackImmune: true,
      pattern: "king_pagoda_thunder",
      exp: 3600,
      gold: [4500, 5900],
      soulCount: 30, // 2단계(일마패) 이상 마패 승급 재료 대량 드랍
      drops: [
        { itemId: "millennium_moss_stone", chance: 0.85 },
        { itemId: "golden_geumcheok_shard", chance: 0.80 },
        { itemId: "maisan_tapsa_piece", chance: 0.80 }
      ]
    }
  }
];

/**
 * 일일 던전: 탐관의 비밀 내아 (도깨비 엽전 금고 - 45초 타임어택)
 * 보너스 몬스터: 엽전 궤짝 도깨비 (공격하지 않고 도주하며 피격마다 대량 엽전 산란)
 */
export const DAILY_DUNGEON = {
  id: "secret_naea_vault",
  name: "탐관의 비밀 내아 (도깨비 엽전 금고)",
  durationSec: 45,
  dailyMaxTickets: 3,
  maxMonsters: 24,
  spawnInterval: 0.42,
  theme: {
    groundBase: "#21190d",
    groundTile: "#2e2312",
    accentColor: "#ffd166",
    fogColor: "rgba(255, 209, 102, 0.12)",
    propType: "vault"
  },
  monsters: [
    {
      id: "monster_mimic",
      type: "monster_mimic",
      name: "엽전 궤짝 도깨비",
      color: "#8d5524",
      accent: "#ffd166",
      hp: 420,
      atk: 0,
      evasion: 72,
      speed: 122,
      radius: 20,
      isMimic: true,
      hitGold: [18, 34],
      exp: 26,
      gold: [110, 175],
      soulChance: 0.30,
      drops: []
    },
    {
      id: "monster_mimic_giant",
      type: "monster_mimic",
      name: "대왕 엽전 궤짝 도깨비",
      titleTag: "탐관의 비자금 금고지기",
      color: "#b07d3b",
      accent: "#fff3b0",
      hp: 1450,
      atk: 0,
      evasion: 75,
      speed: 96,
      radius: 28,
      bossScale: 1.65,
      isMimic: true,
      hitGold: [42, 75],
      exp: 75,
      gold: [360, 540],
      soulChance: 0.75,
      drops: []
    }
  ]
};

/**
 * 주막 보급소 상점 데이터
 */
export const INN_SHOP = {
  potions: [
    { id: "pot_10", name: "진안 홍삼 진액 10병", emoji: "🧪", count: 10, priceGold: 120, desc: "최대 체력의 48% + 75를 즉시 회복하는 명품 홍삼 농축액입니다." },
    { id: "pot_50", name: "진안 홍삼 진액 50병 (묶음 할인)", emoji: "🏺", count: 50, priceGold: 540, desc: "장시간 자동 사냥을 위한 넉넉한 보급 꾸러미입니다. (10% 할인)" },
    { id: "pot_200", name: "진안 홍삼 진액 200병 (대상단 상자)", emoji: "📦", count: 200, priceGold: 1950, desc: "밤샘 방치 사냥에도 끄떡없는 대용량 보급 상자입니다." }
  ],
  foods: [
    {
      id: "buckwheat_jelly",
      name: "고원 메밀묵 사발",
      emoji: "🥣",
      durationSec: 300,
      priceGold: 220,
      statText: "5분간 명중 +15",
      desc: "머리를 맑게 해 상위 사냥터 도깨비와 여우의 회피를 파훼합니다."
    },
    {
      id: "seongsu_makgeolli",
      name: "성수 막걸리 한 동이",
      emoji: "🍶",
      durationSec: 300,
      priceGold: 260,
      statText: "5분간 공격력 +20%",
      desc: "호기로운 기운이 솟구쳐 검기와 도술 피해량이 20% 상승합니다."
    },
    {
      id: "black_ginseng_tea",
      name: "마이산 흑삼차",
      emoji: "🍵",
      durationSec: 300,
      priceGold: 260,
      statText: "5분간 공격속도 +20%",
      desc: "진안 구증구포 흑삼의 진기로 연격 속도가 20% 빨라집니다."
    }
  ]
};

/**
 * 진안 특산물 & 전리품 도감 (설화 12종, 복합 스탯 및 명중/공격력/최대체력 필터 완벽 지원)
 */
export const CODEX_ITEMS = [
  {
    id: "old_paeraengi",
    name: "낡은 패랭이",
    emoji: "👒",
    stageLabel: "1-1 장터 고개",
    reqCount: 3,
    statType: "accuracy",
    bonuses: { accuracy: 7 },
    statText: "명중 +7",
    desc: "밤안개 장터 고개를 떠돌던 몽당비 도깨비가 쓰던 낡은 패랭이."
  },
  {
    id: "broken_yukmo_club",
    name: "부러진 육모방망이",
    emoji: "🪵",
    stageLabel: "1-1 장터 고개",
    reqCount: 3,
    statType: "atk",
    bonuses: { atk: 10 },
    statText: "공격력 +10",
    desc: "장세를 억지로 뜯어내던 수탈 포졸귀가 휘두르다 부러진 방망이."
  },
  {
    id: "forged_ginseng_ledger",
    name: "위조된 산삼 공물장",
    emoji: "📜",
    stageLabel: "1-2 삼나무 숲길",
    reqCount: 3,
    statType: "accuracy",
    bonuses: { accuracy: 12 },
    statText: "명중 +12",
    desc: "호방 여우가 백성의 산삼 공물을 빼돌리기 위해 꾸민 이중 장부."
  },
  {
    id: "fox_spirit_orb",
    name: "백년 여우 구슬",
    emoji: "🔮",
    stageLabel: "1-2 삼나무 숲길",
    reqCount: 3,
    statType: "critRate",
    bonuses: { critRate: 0.01 },
    statText: "치명타율 +1%",
    desc: "백년 묵은 둔갑 여우의 요력이 응결되어 급소를 꿰뚫게 하는 영옥."
  },
  {
    id: "hole_grain_measure",
    name: "구멍 난 되박",
    emoji: "🪣",
    stageLabel: "1-3 수몰 나루",
    reqCount: 3,
    statType: "maxHp",
    bonuses: { maxHp: 40 },
    statText: "최대 체력 +40",
    desc: "환곡 아전귀가 눈속임으로 곡식을 착복할 때 쓰던 밑 빠진 되박."
  },
  {
    id: "yongdam_black_scale",
    name: "용담 흑린 비늘",
    emoji: "🐉",
    stageLabel: "1-3 수몰 나루",
    reqCount: 3,
    statType: "accuracy",
    bonuses: { accuracy: 14 },
    statText: "명중 +14",
    desc: "수몰 나루 깊은 물안개 속에서 빛을 반사하는 흑린 이무기의 비늘."
  },
  {
    id: "jinan_ginseng_root",
    name: "진안 홍삼 뿌리",
    emoji: "🥕",
    stageLabel: "1-3 수몰 나루",
    reqCount: 3,
    statType: "atk",
    bonuses: { atk: 15, maxHp: 50 },
    statText: "공격력 +15, 최대 체력 +50",
    desc: "진안고원의 서늘한 기운을 머금어 기혈과 근력을 함께 북돋는 명약."
  },
  {
    id: "jeongcheon_persimmon_pack",
    name: "정천 곶감 꾸러미",
    emoji: "🍊",
    stageLabel: "1-4 구름 벼랑",
    reqCount: 4,
    statType: "accuracy",
    bonuses: { accuracy: 15 },
    statText: "명중 +15",
    desc: "고원 찬 바람에 꾸덕하게 말려 눈을 맑게 해주는 정천면 특산 곶감."
  },
  {
    id: "broken_corrupt_seal",
    name: "탐관의 깨진 옥새",
    emoji: "🟥",
    stageLabel: "1-4 구름 벼랑",
    reqCount: 3,
    statType: "accuracy",
    bonuses: { atk: 22, accuracy: 10 },
    statText: "공격력 +22, 명중 +10",
    desc: "금두꺼비 흑사또가 수탈 문서마다 찍어대던 붉은 관인의 파편."
  },
  {
    id: "millennium_moss_stone",
    name: "천년 이끼 돌조각",
    emoji: "🪨",
    stageLabel: "1-5 돌탑 봉우리",
    reqCount: 4,
    statType: "def",
    bonuses: { def: 8 },
    statText: "방어력 +8",
    desc: "천년 세월 풍파를 견뎌내어 어사의 도포에 강인한 수호력을 더하는 돌."
  },
  {
    id: "golden_geumcheok_shard",
    name: "황금 금척 파편",
    emoji: "📏",
    stageLabel: "1-5 돌탑 봉우리",
    reqCount: 3,
    statType: "accuracy",
    bonuses: { atk: 30, accuracy: 18, maxHp: 100 },
    statText: "공격력 +30, 명중 +18, 최대 체력 +100",
    desc: "마이산 설화 속 하늘의 금자(金尺)에서 떨어져 나온 신비로운 황금 조각."
  },
  {
    id: "maisan_tapsa_piece",
    name: "마이산 탑사 돌탑 조각",
    emoji: "🗿",
    stageLabel: "1-5 돌탑 봉우리",
    reqCount: 4,
    statType: "accuracy",
    bonuses: { accuracy: 20 },
    statText: "명중 +20",
    desc: "폭풍우에도 흔들리지 않는 마이산 탑사의 영험한 기운이 서린 돌조각."
  }
];
