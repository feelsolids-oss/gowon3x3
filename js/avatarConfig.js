// ============================================================================
// js/avatarConfig.js — 나만의 아바타 꾸미기 파츠 카탈로그 · 8색 헤어 팔레트 · 로컬/클라우드 상태 관리
// ============================================================================

(function (global) {
  'use strict';

  const AVATAR_STORAGE_KEY = 'gowon_avatar_state';

  // 8색상 헤어 컬러 팔레트 (모자 착용 시 모자 색상은 고정되고 머리카락 레이어만 동적 염색)
  const HAIR_COLORS = [
    { id: 'dark_brown', name: '다크 브라운', hex: '#4A3222' },
    { id: 'black', name: '블랙', hex: '#1E1E24' },
    { id: 'caramel_blonde', name: '카라멜 블론드', hex: '#D49B4B' },
    { id: 'ash_gray', name: '애쉬 그레이', hex: '#8E949E' },
    { id: 'burgundy', name: '버건디', hex: '#8B2635' },
    { id: 'pastel_pink', name: '파스텔 핑크', hex: '#F2A6B8' },
    { id: 'mint', name: '민트', hex: '#6CC4A1' },
    { id: 'royal_blue', name: '로열 블루', hex: '#2E5B9A' }
  ];

  const HAIR_COLOR_HEX_SET = new Set(HAIR_COLORS.map((c) => c.hex.toUpperCase()));
  const DEFAULT_HAIR_COLOR = '#D49B4B';
  const AVATAR_ASSET_ROOT = 'assets/avatar';
  const AVATAR_ASSET_VER = '20261215j';
  const avImg = (relPath) => `${AVATAR_ASSET_ROOT}/${relPath}?v=${AVATAR_ASSET_VER}`;
  const AVATAR_BASE_IMG = avImg('base/base_body.png');

  // 5레이어 + 칭호 파츠 카탈로그 (PNG 에셋 imgSrc / hairSrc / hatSrc 우선 렌더링, 미존재 시 SVG 자동 폴백)
  const AVATAR_PARTS = {
    face: [
      {
        id: 'face_smile',
        category: 'face',
        name: '기본 미소',
        rarityStars: 1,
        costGold: 0,
        defaultOwned: true,
        imgSrc: `${AVATAR_ASSET_ROOT}/base/face_smile.png`,
        imageUrl: null,
        desc: '따뜻한 커피향처럼 반갑게 맞이하는 기본 미소'
      },
      {
        id: 'face_focus',
        category: 'face',
        name: '초집중 눈빛',
        rarityStars: 2,
        costGold: 600,
        defaultOwned: false,
        imgSrc: `${AVATAR_ASSET_ROOT}/base/face_focus.png`,
        imageUrl: null,
        desc: '오픈런 사천성 20콤보를 노리는 반짝이는 집중 눈빛'
      },
      {
        id: 'face_wink',
        category: 'face',
        name: '상큼 윙크',
        rarityStars: 2,
        costGold: 900,
        defaultOwned: false,
        imgSrc: `${AVATAR_ASSET_ROOT}/base/face_wink.png`,
        imageUrl: null,
        desc: '단골 손님에게 기분 좋은 하루를 선물하는 윙크'
      },
      {
        id: 'face_sleepy',
        category: 'face',
        name: '졸린 반달눈',
        rarityStars: 2,
        costGold: 1000,
        defaultOwned: false,
        imgSrc: `${AVATAR_ASSET_ROOT}/base/face_sleepy.png`,
        imageUrl: null,
        desc: '새벽 로스팅을 마친 나른하고 포근한 표정'
      }
    ],

    hair: [
      {
        id: 'hair_neat_brown',
        category: 'hair',
        name: '단정한 브라운 헤어',
        rarityStars: 1,
        costGold: 0,
        defaultOwned: true,
        hasHat: false,
        imgSrc: avImg('hair/hair_neat_brown.png'),
        hairSrc: avImg('hair/hair_neat_brown.png'),
        hatSrc: null,
        imageUrl: null,
        hatImageUrl: null,
        desc: '깔끔하고 단정한 바리스타 기본 헤어스타일'
      },
      {
        id: 'hair_twin_braids',
        category: 'hair',
        name: '양갈래 벼머리',
        rarityStars: 1,
        costGold: 1200,
        defaultOwned: false,
        hasHat: false,
        imgSrc: avImg('hair/hair_twin_braids.png'),
        hairSrc: avImg('hair/hair_twin_braids.png'),
        hatSrc: null,
        imageUrl: null,
        hatImageUrl: null,
        desc: '귀엽고 활동적인 양갈래 로우 트윈 헤어'
      },
      {
        id: 'hair_fluffy_wave',
        category: 'hair',
        name: '폭신한 웨이브',
        rarityStars: 2,
        costGold: 1500,
        defaultOwned: false,
        hasHat: false,
        imgSrc: avImg('hair/hair_fluffy_wave.png'),
        hairSrc: avImg('hair/hair_fluffy_wave.png'),
        hatSrc: null,
        imageUrl: null,
        hatImageUrl: null,
        desc: '라떼 거품처럼 부드럽고 볼륨감 있는 컬 헤어'
      },
      {
        id: 'hair_ponytail',
        category: 'hair',
        name: '하이 포니테일',
        rarityStars: 2,
        costGold: 1800,
        defaultOwned: false,
        hasHat: false,
        imgSrc: avImg('hair/hair_ponytail.png'),
        hairSrc: avImg('hair/hair_ponytail.png'),
        hatSrc: null,
        imageUrl: null,
        hatImageUrl: null,
        desc: '상큼하고 발랄하게 높이 묶은 하이 포니테일'
      },
      {
        id: 'hair_double_buns',
        category: 'hair',
        name: '양갈래 만두머리',
        rarityStars: 2,
        costGold: 1800,
        defaultOwned: false,
        hasHat: false,
        imgSrc: avImg('hair/hair_double_buns.png'),
        hairSrc: avImg('hair/hair_double_buns.png'),
        hatSrc: null,
        imageUrl: null,
        hatImageUrl: null,
        desc: '동글동글 귀엽게 말아 올린 양갈래 만두머리'
      },
      {
        id: 'hair_long_straight',
        category: 'hair',
        name: '내추럴 긴 생머리',
        rarityStars: 2,
        costGold: 2000,
        defaultOwned: false,
        hasHat: false,
        imgSrc: avImg('hair/hair_long_straight.png'),
        hairSrc: avImg('hair/hair_long_straight.png'),
        hatSrc: null,
        imageUrl: null,
        hatImageUrl: null,
        desc: '어깨 아래로 차분하게 흐르는 내추럴 긴 생머리'
      },
      {
        id: 'hair_parted_perm',
        category: 'hair',
        name: '가르마 펌',
        rarityStars: 2,
        costGold: 1600,
        defaultOwned: false,
        hasHat: false,
        imgSrc: avImg('hair/hair_parted_perm.png'),
        hairSrc: avImg('hair/hair_parted_perm.png'),
        hatSrc: null,
        imageUrl: null,
        hatImageUrl: null,
        desc: '자연스러운 5:5 볼륨 컬이 살아있는 감성 가르마 펌'
      },
      {
        id: 'hair_wolf_cut',
        category: 'hair',
        name: '트렌디 울프컷',
        rarityStars: 3,
        costGold: 2400,
        defaultOwned: false,
        hasHat: false,
        imgSrc: avImg('hair/hair_wolf_cut.png'),
        hairSrc: avImg('hair/hair_wolf_cut.png'),
        hatSrc: null,
        imageUrl: null,
        hatImageUrl: null,
        desc: '가벼운 레이어드와 시크한 실루엣의 트렌디 울프컷'
      },
      {
        id: 'hair_ginseng_band',
        category: 'hair',
        name: '인삼 새싹 머리띠',
        rarityStars: 3,
        costGold: 1500,
        defaultOwned: false,
        hasHat: true,
        imgSrc: avImg('hair/hair_ginseng_band_hat.png'),
        hairSrc: avImg('hair/hair_ginseng_band_hair.png'),
        hatSrc: avImg('hair/hair_ginseng_band_hat.png'),
        imageUrl: null,
        hatImageUrl: null,
        desc: '진안 명물 인삼 새싹이 파릇하게 돋아난 행운 머리띠'
      }
    ],

    outfit: [
      {
        id: 'outfit_basic_tee',
        category: 'outfit',
        name: '기본 크림 티셔츠',
        rarityStars: 1,
        costGold: 0,
        defaultOwned: true,
        imgSrc: `${AVATAR_ASSET_ROOT}/outfit/outfit_basic_tee.png`,
        imageUrl: null,
        desc: '편안하고 산뜻한 데일리 크림 코튼 티셔츠'
      },
      {
        id: 'outfit_brew_apron',
        category: 'outfit',
        name: '브루랩 바리스타 앞치마',
        rarityStars: 2,
        costGold: 0,
        defaultOwned: true,
        imgSrc: `${AVATAR_ASSET_ROOT}/outfit/outfit_brew_apron.png`,
        imageUrl: null,
        desc: 'BREW 명찰과 테이크아웃 컵을 든 정통 바리스타 유니폼'
      },
      {
        id: 'outfit_farmer_overall',
        category: 'outfit',
        name: '고원 농부 멜빵',
        rarityStars: 2,
        costGold: 1800,
        defaultOwned: false,
        imgSrc: `${AVATAR_ASSET_ROOT}/outfit/outfit_farmer_overall.png`,
        imageUrl: null,
        desc: '진안고원 특산물 수확에 딱 맞는 데님 멜빵 작업복'
      },
      {
        id: 'outfit_hiker_jacket',
        category: 'outfit',
        name: '마이산 등산복 재킷',
        rarityStars: 3,
        costGold: 2400,
        defaultOwned: false,
        imgSrc: `${AVATAR_ASSET_ROOT}/outfit/outfit_hiker_jacket.png`,
        imageUrl: null,
        desc: '마이산 바람길 트레킹용 머플러 & 아웃도어 사파리 재킷'
      }
    ],

    pet: [
      {
        id: 'pet_none',
        category: 'pet',
        name: '파트너 없음',
        rarityStars: 1,
        costGold: 0,
        defaultOwned: true,
        imgSrc: null,
        imageUrl: null,
        desc: '파트너 펫을 동행하지 않습니다'
      },
      {
        id: 'pet_mini_hipmangi',
        category: 'pet',
        name: '미니 힙망이(흑삼)',
        rarityStars: 3,
        costGold: 2500,
        defaultOwned: false,
        imgSrc: `${AVATAR_ASSET_ROOT}/pet/pet_mini_hipmangi.png`,
        imageUrl: null,
        desc: '새싹 잎사귀를 달고 둥실 떠다니는 귀염둥이 흑삼 정령'
      },
      {
        id: 'pet_mini_ppamangi',
        category: 'pet',
        name: '미니 빠망이',
        rarityStars: 3,
        costGold: 2500,
        defaultOwned: false,
        imgSrc: `${AVATAR_ASSET_ROOT}/pet/pet_mini_ppamangi.png`,
        imageUrl: null,
        desc: '진안 홍삼 에너지를 가득 품은 발랄한 단짝 빠망이'
      },
      {
        id: 'pet_bean_fairy',
        category: 'pet',
        name: '원두 요정',
        rarityStars: 3,
        costGold: 3000,
        defaultOwned: false,
        imgSrc: `${AVATAR_ASSET_ROOT}/pet/pet_bean_fairy.png`,
        imageUrl: null,
        desc: '고소한 로스팅 향기를 흩날리는 날개 달린 원두 요정'
      },
      {
        id: 'pet_bumbawi_tiger',
        category: 'pet',
        name: '범바위 아기 호랑이',
        rarityStars: 3,
        costGold: 4500,
        defaultOwned: false,
        imgSrc: avImg('pet/pet_bumbawi_tiger.png'),
        imageUrl: null,
        desc: '운일암반일암 범바위 전설에서 내려온 용감한 아기 호랑이'
      },
      {
        id: 'pet_yongdam_mir',
        category: 'pet',
        name: '용담호 아기 미르',
        rarityStars: 4,
        costGold: 5000,
        defaultOwned: false,
        imgSrc: avImg('pet/pet_yongdam_mir.png'),
        imageUrl: null,
        desc: '용담호 깊은 물속에서 여의주를 품고 승천을 기다리는 수호 아기 청룡'
      },
      {
        id: 'pet_maisan_spirit',
        category: 'pet',
        name: "마이산 아기 산신령 '마이'",
        rarityStars: 4,
        costGold: 5000,
        defaultOwned: false,
        imgSrc: avImg('pet/pet_maisan_spirit.png'),
        imageUrl: null,
        desc: '숫마이봉과 암마이봉 전설을 품고 구름 위를 떠다니는 푸근한 아기 산신령'
      },
      {
        id: 'pet_eunsusa_pear',
        category: 'pet',
        name: '은수사 청실배 요정',
        rarityStars: 3,
        costGold: 3000,
        defaultOwned: false,
        imgSrc: avImg('pet/pet_eunsusa_pear.png'),
        imageUrl: null,
        desc: '태조 이성계의 기도와 은수사 천연기념물 청실배나무 설화에서 태어난 황금빛 검을 든 요정'
      },
      {
        id: 'pet_dokkebi',
        category: 'pet',
        name: "도깨비 폭포 '깨비'",
        rarityStars: 3,
        costGold: 3000,
        defaultOwned: false,
        imgSrc: avImg('pet/pet_dokkebi.png'),
        imageUrl: null,
        desc: '마이산 도깨비 폭포의 물보라와 함께 나타나 행운의 방망이를 흔드는 장난꾸러기 물도깨비'
      },
      {
        id: 'pet_geumdang_turtle',
        category: 'pet',
        name: "금당사 금빛 거북이 '금당이'",
        rarityStars: 3,
        costGold: 3000,
        defaultOwned: false,
        imgSrc: avImg('pet/pet_geumdang_turtle.png'),
        imageUrl: null,
        desc: '백제 고찰 금당사의 금빛 연못 전설 속 연꽃과 복주머니를 품은 황금 거북이'
      }
    ],

    frame: [
      {
        id: 'frame_wood',
        category: 'frame',
        name: '기본 원목 프레임',
        rarityStars: 1,
        costGold: 0,
        defaultOwned: true,
        accent: '#A47148',
        borderBg: 'linear-gradient(135deg, #DDB892 0%, #9C6644 100%)',
        imgSrc: `${AVATAR_ASSET_ROOT}/frame/frame_wood.png`,
        imageUrl: null,
        desc: '따뜻한 카페 우드 데크 감성의 기본 프로필 테두리'
      },
      {
        id: 'frame_bean',
        category: 'frame',
        name: '원두 로스팅 테두리',
        rarityStars: 2,
        costGold: 1500,
        defaultOwned: false,
        accent: '#6F4518',
        borderBg: 'linear-gradient(135deg, #C68B59 0%, #582F0E 55%, #D4A373 100%)',
        imgSrc: `${AVATAR_ASSET_ROOT}/frame/frame_bean.png`,
        imageUrl: null,
        desc: '향긋한 에스프레소 원두 장식이 둘러진 바리스타 테두리'
      },
      {
        id: 'frame_golden_maisan',
        category: 'frame',
        name: '황금 마이산 프레임',
        rarityStars: 3,
        costGold: 4000,
        defaultOwned: false,
        accent: '#D97706',
        borderBg: 'linear-gradient(135deg, #FFF3B0 0%, #F59E0B 48%, #B45309 100%)',
        imgSrc: `${AVATAR_ASSET_ROOT}/frame/frame_golden_maisan.png`,
        imageUrl: null,
        desc: '마이산 황금 월계관과 별빛이 빛나는 최고급 명예 프레임'
      }
    ],

    title: [
      {
        id: 'title_rookie',
        category: 'title',
        name: '새내기 바리스타',
        badgeText: '새내기 바리스타',
        badgeColor: '#7F5539',
        badgeBg: '#F8EDEB',
        rarityStars: 1,
        costGold: 0,
        defaultOwned: true,
        desc: '진안고원에 첫 카페를 오픈한 설레는 바리스타'
      },
      {
        id: 'title_roaster',
        category: 'title',
        name: '고원 로스팅 장인',
        badgeText: '로스팅 장인',
        badgeColor: '#9C4221',
        badgeBg: '#FEEBC8',
        rarityStars: 2,
        costGold: 1200,
        defaultOwned: false,
        desc: '깊고 진한 원두 풍미를 뽑아내는 로스팅 전문가'
      },
      {
        id: 'title_vroom_rider',
        category: 'title',
        name: '커피부릉 라이더',
        badgeText: '커피부릉 라이더',
        badgeColor: '#975A16',
        badgeBg: '#FEFCBF',
        rarityStars: 2,
        costGold: 2000,
        defaultOwned: false,
        desc: '1읍 10면 어디든 달려가는 커피부릉 베스트 드라이버'
      },
      {
        id: 'title_maisan_guardian',
        category: 'title',
        name: '마이산 돌탑 수호자',
        badgeText: '마이산 수호자',
        badgeColor: '#2B6CB0',
        badgeBg: '#EBF8FF',
        rarityStars: 3,
        costGold: 3200,
        defaultOwned: false,
        desc: '천년 돌탑의 기운으로 흔들림 없는 콤보를 쌓는 고수'
      },
      {
        id: 'title_gowon_champion',
        category: 'title',
        name: '진안고원 챔피언',
        badgeText: '진안고원 챔피언',
        badgeColor: '#744210',
        badgeBg: 'linear-gradient(180deg, #FFF9DB 0%, #FFE066 100%)',
        rarityStars: 3,
        costGold: 5000,
        defaultOwned: false,
        desc: '진안고원 사천성 정상을 향해 도전하는 황금빛 칭호'
      }
    ]
  };

  const CATEGORIES = ['face', 'hair', 'outfit', 'pet', 'frame', 'title'];

  const PART_MAP = {};
  CATEGORIES.forEach((cat) => {
    (AVATAR_PARTS[cat] || []).forEach((item) => {
      PART_MAP[item.id] = item;
    });
  });

  const TOTAL_PARTS_COUNT = Object.keys(PART_MAP).length;

  function createDefaultEquipped() {
    return {
      face: 'face_smile',
      hair: 'hair_neat_brown',
      baseHair: 'hair_neat_brown',
      hairColor: DEFAULT_HAIR_COLOR,
      outfit: 'outfit_brew_apron',
      pet: 'pet_none',
      frame: 'frame_wood',
      title: 'title_rookie'
    };
  }

  function createDefaultOwnedMap() {
    const owned = {};
    CATEGORIES.forEach((cat) => {
      owned[cat] = (AVATAR_PARTS[cat] || [])
        .filter((p) => p.defaultOwned)
        .map((p) => p.id);
    });
    return owned;
  }

  function normalizeHairColor(hex) {
    const clean = String(hex || '').trim().toUpperCase();
    if (HAIR_COLOR_HEX_SET.has(clean)) return clean;
    if (/^#[0-9A-F]{6}$/.test(clean)) return clean;
    return DEFAULT_HAIR_COLOR;
  }

  function sanitizeAvatarConfig(raw, fallbackSeed = '') {
    const def = createDefaultEquipped();
    if (!raw || typeof raw !== 'object') {
      if (fallbackSeed) return buildSeededAvatarConfig(fallbackSeed);
      return def;
    }
    const validId = (cat, val) => {
      const id = String(val || '').trim();
      const found = PART_MAP[id];
      return found && found.category === cat ? id : def[cat];
    };
    const resolvedHair = validId('hair', raw.hair);
    const resolvedHairPart = PART_MAP[resolvedHair];
    const rawBaseHairId = String(raw.baseHair || '').trim();
    const rawBaseHairPart = PART_MAP[rawBaseHairId];
    const resolvedBaseHair = rawBaseHairPart && rawBaseHairPart.category === 'hair' && !rawBaseHairPart.hasHat
      ? rawBaseHairId
      : (resolvedHairPart && !resolvedHairPart.hasHat ? resolvedHair : 'hair_neat_brown');
    return {
      face: validId('face', raw.face),
      hair: resolvedHair,
      baseHair: resolvedBaseHair,
      hairColor: normalizeHairColor(raw.hairColor),
      outfit: validId('outfit', raw.outfit),
      pet: validId('pet', raw.pet),
      frame: validId('frame', raw.frame),
      title: validId('title', raw.title)
    };
  }

  // 아직 커스텀 아바타를 저장하지 않은 기존 랭킹 유저용 결정적(Seed) 프리셋
  function buildSeededAvatarConfig(seedStr) {
    const s = String(seedStr || 'jinan');
    let h = 2166136261;
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const u = h >>> 0;
    const pick = (arr, shift) => arr[((u >>> shift) % arr.length + arr.length) % arr.length];
    return {
      face: pick(AVATAR_PARTS.face, 0).id,
      hair: pick(AVATAR_PARTS.hair, 3).id,
      hairColor: pick(HAIR_COLORS, 6).hex,
      outfit: pick(AVATAR_PARTS.outfit, 9).id,
      pet: pick(AVATAR_PARTS.pet, 12).id,
      frame: pick(AVATAR_PARTS.frame, 15).id,
      title: pick(AVATAR_PARTS.title, 18).id
    };
  }

  let avatarState = null;

  function hydrateState(raw) {
    const defOwned = createDefaultOwnedMap();
    const src = raw && typeof raw === 'object' ? raw : {};
    const srcOwned = src.owned && typeof src.owned === 'object' ? src.owned : {};
    const mergedOwned = {};
    CATEGORIES.forEach((cat) => {
      const set = new Set(defOwned[cat] || []);
      if (Array.isArray(srcOwned[cat])) {
        srcOwned[cat].forEach((id) => {
          if (PART_MAP[id] && PART_MAP[id].category === cat) set.add(id);
        });
      }
      mergedOwned[cat] = Array.from(set);
    });

    const equipped = sanitizeAvatarConfig(src.equipped);
    // 장착 중인 파츠는 보유 목록에도 안전 포함
    CATEGORIES.forEach((cat) => {
      const eqId = equipped[cat];
      if (eqId && PART_MAP[eqId] && !mergedOwned[cat].includes(eqId)) {
        mergedOwned[cat].push(eqId);
      }
    });

    return {
      owned: mergedOwned,
      equipped,
      updatedAt: Number(src.updatedAt) || Date.now()
    };
  }

  function loadAvatarState() {
    let localParsed = null;
    try {
      const raw = localStorage.getItem(AVATAR_STORAGE_KEY);
      if (raw) localParsed = JSON.parse(raw);
    } catch {
      localParsed = null;
    }

    // CBState 클라우드 세이브 백업본이 더 최신이거나 로컬 키가 비어 있으면 병합 복원
    let cloudParsed = null;
    try {
      const st = global.CBState && global.CBState.get ? global.CBState.get() : null;
      if (st && st.avatarState && typeof st.avatarState === 'object') {
        cloudParsed = st.avatarState;
      }
    } catch {
      cloudParsed = null;
    }

    if (localParsed && cloudParsed) {
      const useCloud = (Number(cloudParsed.updatedAt) || 0) > (Number(localParsed.updatedAt) || 0);
      const base = hydrateState(useCloud ? cloudParsed : localParsed);
      const other = hydrateState(useCloud ? localParsed : cloudParsed);
      CATEGORIES.forEach((cat) => {
        other.owned[cat].forEach((id) => {
          if (!base.owned[cat].includes(id)) base.owned[cat].push(id);
        });
      });
      avatarState = base;
    } else {
      avatarState = hydrateState(localParsed || cloudParsed || null);
    }
    return avatarState;
  }

  function saveAvatarState(immediateCloudSync = false) {
    if (!avatarState) loadAvatarState();
    avatarState.updatedAt = Date.now();
    try {
      localStorage.setItem(AVATAR_STORAGE_KEY, JSON.stringify(avatarState));
    } catch {
      // ignore quota error
    }
    try {
      if (global.CBState && global.CBState.get) {
        const st = global.CBState.get();
        st.avatarState = {
          owned: avatarState.owned,
          equipped: { ...avatarState.equipped },
          updatedAt: avatarState.updatedAt
        };
        if (global.CBState.save) {
          global.CBState.save(immediateCloudSync ? { immediate: true } : undefined);
        }
      }
    } catch {
      // ignore
    }
    return avatarState;
  }

  function getAvatarState() {
    if (!avatarState) return loadAvatarState();
    return avatarState;
  }

  function getEquippedConfig() {
    return { ...getAvatarState().equipped };
  }

  function isPartOwned(partId) {
    const part = PART_MAP[partId];
    if (!part) return false;
    if (part.defaultOwned) return true;
    const st = getAvatarState();
    return Array.isArray(st.owned[part.category]) && st.owned[part.category].includes(partId);
  }

  function getOwnedCountInfo() {
    const st = getAvatarState();
    let ownedCount = 0;
    CATEGORIES.forEach((cat) => {
      ownedCount += Array.isArray(st.owned[cat]) ? st.owned[cat].length : 0;
    });
    return { ownedCount, totalCount: TOTAL_PARTS_COUNT };
  }

  function buyAvatarPart(partId) {
    const part = PART_MAP[partId];
    if (!part) return { ok: false, reason: '존재하지 않는 아바타 파츠입니다.' };
    if (isPartOwned(partId)) return { ok: true, alreadyOwned: true, part };

    const gameSt = global.CBState && global.CBState.get ? global.CBState.get() : null;
    if (!gameSt) return { ok: false, reason: '게임 상태를 불러올 수 없습니다.' };

    const cost = Math.max(0, Math.floor(Number(part.costGold) || 0));
    if ((Number(gameSt.gold) || 0) < cost) {
      return { ok: false, reason: `골드가 부족해요! (필요: ${cost.toLocaleString()}G)` };
    }

    gameSt.gold = Math.max(0, Math.floor(Number(gameSt.gold) || 0) - cost);
    const av = getAvatarState();
    if (!av.owned[part.category].includes(partId)) {
      av.owned[part.category].push(partId);
    }
    saveAvatarState(true);
    return { ok: true, purchased: true, cost, part };
  }

  function setEquippedConfig(nextConfig, persistImmediate = true) {
    const av = getAvatarState();
    const clean = sanitizeAvatarConfig({ ...av.equipped, ...(nextConfig || {}) });
    // 미보유 파츠는 장착 방지 (기본 보유로 안전 폴백)
    CATEGORIES.forEach((cat) => {
      if (!isPartOwned(clean[cat])) {
        clean[cat] = av.equipped[cat];
      }
    });
    av.equipped = clean;
    saveAvatarState(persistImmediate);
    return { ...av.equipped };
  }

  function buildRandomOwnedConfig() {
    const av = getAvatarState();
    const pickRandom = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const out = {};
    CATEGORIES.forEach((cat) => {
      const list = (av.owned[cat] || []).filter((id) => PART_MAP[id]);
      out[cat] = list.length > 0 ? pickRandom(list) : createDefaultEquipped()[cat];
    });
    out.hairColor = pickRandom(HAIR_COLORS).hex;
    return out;
  }

  function getPartById(partId) {
    return PART_MAP[partId] || null;
  }

  function getTitlePart(config) {
    const id = config && config.title ? config.title : 'title_rookie';
    return PART_MAP[id] || AVATAR_PARTS.title[0];
  }

  function getFramePart(config) {
    const id = config && config.frame ? config.frame : 'frame_wood';
    return PART_MAP[id] || AVATAR_PARTS.frame[0];
  }

  // 이벤트·튜토리얼 선물용 무료 지급 (골드 차감 없음). opts.equip === true 이면 즉시 장착
  function grantAvatarPart(partId, opts = {}) {
    const part = PART_MAP[partId];
    if (!part) return { ok: false, reason: '존재하지 않는 아바타 파츠입니다.' };
    const av = getAvatarState();
    if (!av.owned[part.category]) av.owned[part.category] = [];
    if (!av.owned[part.category].includes(partId)) {
      av.owned[part.category].push(partId);
    }
    if (opts && opts.equip) {
      av.equipped = sanitizeAvatarConfig({ ...av.equipped, [part.category]: partId });
    }
    saveAvatarState(Boolean(opts && opts.immediate));
    return { ok: true, part };
  }

  global.CBAvatarConfig = {
    AVATAR_STORAGE_KEY,
    AVATAR_ASSET_ROOT,
    AVATAR_BASE_IMG,
    HAIR_COLORS,
    DEFAULT_HAIR_COLOR,
    AVATAR_PARTS,
    CATEGORIES,
    PART_MAP,
    TOTAL_PARTS_COUNT,
    createDefaultEquipped,
    normalizeHairColor,
    sanitizeAvatarConfig,
    buildSeededAvatarConfig,
    loadAvatarState,
    saveAvatarState,
    getAvatarState,
    getEquippedConfig,
    isPartOwned,
    getOwnedCountInfo,
    buyAvatarPart,
    grantAvatarPart,
    setEquippedConfig,
    buildRandomOwnedConfig,
    getPartById,
    getTitlePart,
    getFramePart
  };
})(window);
