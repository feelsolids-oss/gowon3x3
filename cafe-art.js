// ============================================================================
// 진안고원 작은 카페 — 공간 업그레이드 카탈로그, 등급, 진안 이웃 카페, SVG 디오라마 렌더러
// ============================================================================

(function (global) {
  'use strict';

  const CAFE_SLOTS = [
    {
      id: 'wall',
      name: '진안 벽지 & 조명',
      icon: '💡',
      desc: '진안고원의 따뜻한 정취를 담아내는 벽면과 감성 펜던트 조명입니다.',
      costs: [40, 85, 145, 220, 320],
      charms: [20, 45, 80, 125, 180],
      tierNames: [
        '소박한 황토 미장 벽면',
        '따뜻한 진안 고원 벽지',
        '편백 몰딩 & 1구 펜던트 조명',
        '은은한 3구 카페 조명',
        '진안 시그니처 메뉴보드',
        '고원 갤러리 월 & 감성 스트링 라이트'
      ],
      styles: [
        { id: 'cream', name: '한옥 황토크림', swatch: '#F5E6D3', wall: '#F6EADF', lower: '#DFC5A8', accent: '#B87A4B' },
        { id: 'brick', name: '마이산 돌담', swatch: '#B9836D', wall: '#EBD6C9', lower: '#A86E58', accent: '#754332' },
        { id: 'sage', name: '고원 편백민트', swatch: '#92B398', wall: '#E3EFE5', lower: '#95B59B', accent: '#486E52' }
      ]
    },
    {
      id: 'window',
      name: '진안 명소 창문',
      icon: '⛰️',
      desc: '마이산·용담호·구봉산의 사계절 절경이 한눈에 펼쳐지는 통창입니다.',
      costs: [50, 95, 160, 240, 340],
      charms: [25, 55, 95, 145, 210],
      tierNames: [
        '마이산이 살짝 보이는 기본 창',
        '원목 프레임 진안 전망창',
        '아치형 고원 감성 통창',
        '린넨 커튼 & 아침 햇살 드리움',
        '사계절 진안 절경 파노라마',
        '윤슬이 반짝이는 명소 액자 통창'
      ],
      styles: [
        { id: 'maisan_spring', name: '마이산 벚꽃길', swatch: '#F7C6D0', skyTop: '#B9E2FA', skyBot: '#FFF3E8', accent: '#F29BB2' },
        { id: 'yongdam_sunset', name: '용담호 노을', swatch: '#F29E63', skyTop: '#DF845E', skyBot: '#FCE2AE', accent: '#4A8BB3' },
        { id: 'gubong_autumn', name: '구봉산 구름다리', swatch: '#D97B59', skyTop: '#8FB2CC', skyBot: '#F7DFC4', accent: '#D64B42' }
      ]
    },
    {
      id: 'bar',
      name: '홍삼·커피 로스터리 바',
      icon: '☕',
      desc: '진안 홍삼라떼와 향긋한 고원 원두를 내리는 사장님의 메인 바입니다.',
      costs: [45, 90, 155, 235, 335],
      charms: [25, 55, 95, 145, 215],
      tierNames: [
        '소박한 고원 핸드드립 테이블',
        '편백 카운터 & 드립 주전자',
        '1구 클래식 에스프레소 머신',
        '2구 로스터리 머신 & 그라인더',
        '진안 홍삼청 & 원두 캐니스터',
        '진안고원 마스터 시그니처 커피 바'
      ],
      styles: [
        { id: 'oak', name: '진안 편백나무', swatch: '#C99563', counter: '#C89260', top: '#FFF7EC', machine: '#754634' },
        { id: 'marble', name: '고원 화이트', swatch: '#EAE6DF', counter: '#E7E2DA', top: '#FFFFFF', machine: '#435058' },
        { id: 'walnut', name: '깊은 월넛', swatch: '#6F4A34', counter: '#6B4732', top: '#F0DEC7', machine: '#B85A3A' }
      ]
    },
    {
      id: 'showcase',
      name: '진안 특산 디저트대',
      icon: '🍎',
      desc: '진안 고원 사과파이, 홍삼 마들렌, 벚꽃 마카롱이 가득한 진열대입니다.',
      costs: [55, 105, 175, 260, 360],
      charms: [25, 60, 105, 160, 230],
      tierNames: [
        '소박한 나무 디저트 접시',
        '유리 돔 고원 사과파이 트레이',
        '홍삼 케이크 & 표고 스콘 추가',
        '2단 진안 특산 베이커리 쇼케이스',
        '마이산 벚꽃 마카롱 & 꿀쿠키',
        '진안 명물 시그니처 디저트 바'
      ],
      styles: [
        { id: 'apple_pie', name: '고원 사과파이', swatch: '#E88B56', trim: '#B3683A', plate: '#FFFDF8' },
        { id: 'maisan_pink', name: '마이산 벚꽃', swatch: '#EB8CA0', trim: '#C9687E', plate: '#FFF4F7' },
        { id: 'hongsam_choco', name: '진안 홍삼·흑임자', swatch: '#8A4E3B', trim: '#5E3826', plate: '#FBF2E9' }
      ]
    },
    {
      id: 'seating',
      name: '고원 창가 테이블석',
      icon: '🪑',
      desc: '마이산 바람을 느끼며 여행객과 동네 주민이 쉬어가는 아늑한 좌석입니다.',
      costs: [50, 100, 165, 245, 350],
      charms: [25, 55, 95, 150, 220],
      tierNames: [
        '간이 편백 원목 스툴',
        '2인 미니 창가 테이블',
        '푹신한 방석 의자 & 들꽃 화병',
        '아늑한 패브릭 창가 소파석',
        '홍삼라떼 & 사과파이 티세트',
        '진안 단골들이 사랑하는 힐링 라운지'
      ],
      styles: [
        { id: 'rattan', name: '편백 라탄', swatch: '#D6AA72', wood: '#B9834E', fabric: '#F4DFC1' },
        { id: 'olive', name: '고원 숲그린', swatch: '#769168', wood: '#7D573B', fabric: '#7B966D' },
        { id: 'terracotta', name: '홍삼 테라코타', swatch: '#D47B68', wood: '#7A4F3C', fabric: '#D97F6C' }
      ]
    },
    {
      id: 'plants',
      name: '고원 편백 & 꽃정원',
      icon: '🌿',
      desc: '청정 진안고원의 피톤치드와 벚꽃 향기를 채워주는 플랜테리어입니다.',
      costs: [35, 75, 130, 200, 290],
      charms: [20, 45, 80, 125, 185],
      tierNames: [
        '작은 고원 들꽃 화분',
        '토분 편백 묘목 화분',
        '싱그러운 진안 편백나무 화분',
        '천장 행잉 아이비 덩굴',
        '마이산 벚꽃 가지 & 야생화 코너',
        '도심 속 작은 진안고원 식물원'
      ],
      styles: [
        { id: 'green', name: '청정 편백숲', swatch: '#5B9264', leaf1: '#4D8757', leaf2: '#7AB47A', pot: '#C77A52' },
        { id: 'oliveTree', name: '운일암 이끼정원', swatch: '#8BA685', leaf1: '#6D8A6B', leaf2: '#A2BA99', pot: '#E2D4C3' },
        { id: 'flower', name: '마이산 벚꽃정원', swatch: '#E991A3', leaf1: '#558B5E', leaf2: '#F29BB0', pot: '#D48F6A' }
      ]
    },
    {
      id: 'music',
      name: 'LP & 마이산 돌탑 선반',
      icon: '🎵',
      desc: '잔잔한 음악과 마이산 미니 돌탑·진안 풍경 액자가 놓이는 감성 코너입니다.',
      costs: [45, 90, 150, 225, 320],
      charms: [20, 50, 85, 135, 195],
      tierNames: [
        '작은 탁상 라디오',
        '우드 스피커 & 마이산 미니 돌탑',
        '빈티지 LP 턴테이블',
        '진안 명소 액자 갤러리 선반',
        '따뜻한 진공관 오디오',
        '진안고원 감성 LP 북카페 코너'
      ],
      styles: [
        { id: 'vinyl', name: '빈티지 우드', swatch: '#9E663B', body: '#8D5834', accent: '#E5B244' },
        { id: 'creamAudio', name: '크림 레트로', swatch: '#F0E2CC', body: '#EBDAC3', accent: '#C6744C' },
        { id: 'midnight', name: '용담호 야경블루', swatch: '#42526B', body: '#3B4A61', accent: '#E5B769' }
      ]
    },
    {
      id: 'mascot',
      name: '진안 카페 마스코트',
      icon: '🐷',
      desc: '손님들의 미소를 부르는 사랑스러운 진안군 대표 마스코트 친구입니다.',
      costs: [70, 130, 210, 310, 440],
      charms: [35, 75, 130, 200, 290],
      tierNames: [
        '포근한 빈 방석',
        '낮잠 자는 아기 마스코트',
        '리본 달고 반겨주는 마스코트',
        '전용 놀이터 & 간식 코너',
        '단짝 아기 친구 깜짝 합류',
        '진안읍 유명인사 마스코트 가족'
      ],
      styles: [
        { id: 'heukdwaeji', name: '진안 흑돼지', swatch: '#4B4752', fur: '#4A464F', ear: '#343038', cushion: '#D87C6A' },
        { id: 'maisan_cat', name: '마이산 치즈냥', swatch: '#F0A854', fur: '#EEA34D', ear: '#D98632', cushion: '#789A80' },
        { id: 'yongdam_otter', name: '용담호 수달', swatch: '#8D6950', fur: '#8E6A50', ear: '#694C38', cushion: '#5E8FA8' }
      ]
    }
  ];

  const SLOT_MAP = Object.fromEntries(CAFE_SLOTS.map((s) => [s.id, s]));

  const CAFE_GRADES = [
    { level: 1, title: 'Lv.1 진안읍 첫 오픈 카페', minCharm: 0 },
    { level: 2, title: 'Lv.2 마이산 길목 단골 카페', minCharm: 150 },
    { level: 3, title: 'Lv.3 용담호 드라이브 명소', minCharm: 400 },
    { level: 4, title: 'Lv.4 진안고원 감성 핫플레이스', minCharm: 750 },
    { level: 5, title: 'Lv.5 전북 대표 시그니처 카페', minCharm: 1200 },
    { level: 6, title: 'Lv.6 마이산이 품은 모두의 카페', minCharm: 1650 }
  ];

  const GUEST_QUOTES = [
    '마이산 등산 후 마시는 홍삼라떼가 최고예요 ☕',
    '창밖으로 암마이봉·수마이봉이 보여서 힐링이에요 ⛰️',
    '용담호 드라이브하다 꼭 들르는 단골 카페예요 ✨',
    '진안 고원 사과파이가 정말 아삭하고 달콤해요 🍎',
    '마이산 탑사 벚꽃 보고 쉬어가기 딱 좋네요 🌸',
    '구봉산 구름다리 건너고 왔는데 피로가 싹 풀려요!',
    '진안 마스코트가 너무 귀여워서 매일 와요 🐷',
    '진안읍 로터리 지나다가 커피 향에 이끌려 왔어요 💛'
  ];

  // 진안군 이웃 & 지인 카페 3곳
  const PRESET_FRIENDS = [
    {
      id: 'friend_maisan',
      owner: '마이산 벚꽃 찻집',
      avatar: '🌸',
      motto: '마이산 탑사 벚꽃길에서 따뜻한 꿀차 한 잔 🌸',
      hearts: 24,
      slots: {
        wall: { level: 3, style: 'sage' },
        window: { level: 4, style: 'maisan_spring' },
        bar: { level: 2, style: 'oak' },
        showcase: { level: 3, style: 'maisan_pink' },
        seating: { level: 3, style: 'olive' },
        plants: { level: 5, style: 'flower' },
        music: { level: 2, style: 'creamAudio' },
        mascot: { level: 3, style: 'maisan_cat' }
      },
      guestbook: [
        { author: '진안읍 단골', text: '창밖 마이산 벚꽃 뷰가 진짜 예술이에요! 🌸', time: '어제' },
        { author: '탑사 여행객', text: '사천성 돌탑 스테이지 깨고 놀러왔어요 ㅎㅎ', time: '2일 전' }
      ]
    },
    {
      id: 'friend_yongdam',
      owner: '용담호 노을 LP 다방',
      avatar: '🌅',
      motto: '용담호 물안개와 노을 아래 재즈 한 곡',
      hearts: 39,
      slots: {
        wall: { level: 4, style: 'brick' },
        window: { level: 5, style: 'yongdam_sunset' },
        bar: { level: 4, style: 'walnut' },
        showcase: { level: 2, style: 'hongsam_choco' },
        seating: { level: 4, style: 'terracotta' },
        plants: { level: 2, style: 'oliveTree' },
        music: { level: 5, style: 'midnight' },
        mascot: { level: 4, style: 'yongdam_otter' }
      },
      guestbook: [
        { author: '주천면 이웃', text: '용담호 수달 마스코트 너무 귀엽다 🦦🎵', time: '3시간 전' },
        { author: '드라이버', text: '노을 질 때 들르기 최고인 진안 감성 카페!', time: '어제' }
      ]
    },
    {
      id: 'friend_hongsam',
      owner: '진안읍 홍삼 베이커리',
      avatar: '🐷',
      motto: '진안 홍삼라떼와 고원 사과파이 굽는 집 🍎',
      hearts: 52,
      slots: {
        wall: { level: 5, style: 'cream' },
        window: { level: 4, style: 'gubong_autumn' },
        bar: { level: 5, style: 'marble' },
        showcase: { level: 5, style: 'apple_pie' },
        seating: { level: 4, style: 'rattan' },
        plants: { level: 4, style: 'green' },
        music: { level: 3, style: 'vinyl' },
        mascot: { level: 5, style: 'heukdwaeji' }
      },
      guestbook: [
        { author: '구봉산 산악회', text: '구름다리 보고 홍삼라떼 한 잔 딱 좋아요 ☕', time: '방금 전' },
        { author: '고원 주민', text: '아기 흑돼지 가족 보러 매일 출석 도장 찍어요 🐷', time: '5시간 전' }
      ]
    }
  ];

  function calcTotalCharm(slotsState) {
    let total = 0;
    for (const slot of CAFE_SLOTS) {
      const st = slotsState[slot.id];
      const lvl = st ? st.level : 0;
      if (lvl > 0) {
        total += slot.charms[lvl - 1];
      }
    }
    return total;
  }

  function calcTotalLevel(slotsState) {
    return CAFE_SLOTS.reduce((acc, s) => acc + ((slotsState[s.id] && slotsState[s.id].level) || 0), 0);
  }

  function getGradeInfo(charm) {
    let current = CAFE_GRADES[0];
    let next = null;
    for (let i = 0; i < CAFE_GRADES.length; i++) {
      if (charm >= CAFE_GRADES[i].minCharm) {
        current = CAFE_GRADES[i];
        next = CAFE_GRADES[i + 1] || null;
      }
    }
    return { current, next };
  }

  function getStyleObj(slotId, styleId) {
    const slot = SLOT_MAP[slotId];
    return slot.styles.find((st) => st.id === styleId) || slot.styles[0];
  }

  /**
   * 진안군 테마 8개 공간의 레벨(0~5)과 스타일이 실시간 반영되는 카페 인테리어 SVG
   */
  function renderCafeScene(slotsState, cafeName, selectedSlotId, interactive) {
    const g = (id) => slotsState[id] || { level: 0, style: SLOT_MAP[id].styles[0].id };

    const wall = g('wall');
    const win = g('window');
    const bar = g('bar');
    const show = g('showcase');
    const seat = g('seating');
    const plant = g('plants');
    const music = g('music');
    const mascot = g('mascot');

    const wallSt = getStyleObj('wall', wall.style);
    const winSt = getStyleObj('window', win.style);
    const barSt = getStyleObj('bar', bar.style);
    const showSt = getStyleObj('showcase', show.style);
    const seatSt = getStyleObj('seating', seat.style);
    const plantSt = getStyleObj('plants', plant.style);
    const musicSt = getStyleObj('music', music.style);
    const mascotSt = getStyleObj('mascot', mascot.style);

    const charm = calcTotalCharm(slotsState);
    const spotCls = (id) =>
      interactive ? `scene-hotspot ${selectedSlotId === id ? 'selected-spot' : ''}` : '';
    const spotAttr = (id) => (interactive ? `data-slot-id="${id}"` : '');

    const wallBg = wall.level === 0 ? '#E8E0D6' : wallSt.wall;
    const lowerBg = wall.level === 0 ? '#D8CEC2' : wallSt.lower;

    // 1. 벽지 & 조명 + 진안 메뉴보드
    let wallExtra = '';
    if (wall.level >= 1 && wallSt.id === 'brick') {
      wallExtra += `
        <g opacity="0.2" stroke="#7A5243" stroke-width="1.4" fill="none">
          <path d="M0 70h800M0 105h800M0 140h800M0 175h800M0 210h800"/>
          <path d="M80 70v35M200 70v35M340 70v35M520 70v35M660 70v35M140 105v35M280 105v35M460 105v35M600 105v35M720 105v35"/>
        </g>`;
    }
    if (wall.level >= 2) {
      wallExtra += `
        <rect x="0" y="258" width="800" height="8" fill="${wallSt.accent}" opacity="0.55"/>
        <rect x="0" y="266" width="800" height="90" fill="${lowerBg}"/>`;
      const lampXs = wall.level >= 3 ? [210, 400, 610] : [400];
      lampXs.forEach((lx) => {
        wallExtra += `
          <g>
            <line x1="${lx}" y1="0" x2="${lx}" y2="62" stroke="#4D3729" stroke-width="2.5"/>
            <path d="M${lx - 22} 80 C${lx - 18} 60, ${lx + 18} 60, ${lx + 22} 80 Z" fill="${wallSt.accent}" stroke="#4D3729" stroke-width="2"/>
            <ellipse cx="${lx}" cy="82" rx="10" ry="4" fill="#FFF2B8"/>
            <polygon points="${lx - 18},82 ${lx + 18},82 ${lx + 65},220 ${lx - 65},220" fill="url(#lampGlow)" opacity="${wall.level >= 5 ? 0.42 : 0.24}"/>
          </g>`;
      });
    }
    if (wall.level >= 4) {
      const safeName = (cafeName || '진안고원 작은 카페').slice(0, 12);
      wallExtra += `
        <g transform="translate(468, 90)">
          <rect x="0" y="0" width="166" height="90" rx="8" fill="#3B2B23" stroke="#9B6B43" stroke-width="4"/>
          <text x="83" y="25" text-anchor="middle" fill="#FBE1A8" font-size="11.5" font-weight="700" font-family="Gowun Batang, serif">${escapeXml(safeName)}</text>
          <line x1="18" y1="34" x2="148" y2="34" stroke="#7A5A46" stroke-width="1"/>
          <text x="18" y="51" fill="#EFE4D6" font-size="9.5">• 진안 홍삼라떼 ...... 5.5</text>
          <text x="18" y="66" fill="#EFE4D6" font-size="9.5">• 마이산 아메리카노 .. 4.5</text>
          <text x="18" y="81" fill="#F5C97B" font-size="9.2">• 고원 사과파이 ...... 4.2</text>
        </g>`;
    }
    if (wall.level >= 5) {
      wallExtra += `
        <path d="M20 26 Q200 60 400 32 T780 28" fill="none" stroke="#6E4E37" stroke-width="1.6" opacity="0.7"/>
        ${[70, 140, 210, 285, 360, 440, 520, 600, 680, 745]
          .map((bx, i) => `<circle cx="${bx}" cy="${34 + (i % 2) * 8}" r="4" fill="#FFE68A" opacity="0.95"/>`)
          .join('')}`;
    }

    // 2. 진안 명소 창문 (마이산 쌍봉 / 용담호 노을 / 구봉산 구름다리)
    let windowSvg = '';
    if (win.level === 0) {
      windowSvg = `
        <rect x="95" y="102" width="135" height="110" rx="6" fill="#CFE4F0" stroke="#9C8A78" stroke-width="6"/>
        <!-- 기본 창에서도 멀리 마이산 쌍봉 실루엣 -->
        <path d="M105 208 L138 148 Q144 140 150 148 L170 208 Z" fill="#7D9F86" opacity="0.72"/>
        <path d="M150 208 L182 152 Q188 144 194 152 L220 208 Z" fill="#6B8E74" opacity="0.72"/>
        <line x1="162" y1="102" x2="162" y2="212" stroke="#9C8A78" stroke-width="4"/>
        <line x1="95" y1="157" x2="230" y2="157" stroke="#9C8A78" stroke-width="4"/>`;
    } else {
      const isArch = win.level >= 2;
      const winPath = isArch
        ? 'M78 232 V132 A86 68 0 0 1 250 132 V232 Z'
        : 'M82 95 H246 V228 H82 Z';

      let scenery = '';
      if (winSt.id === 'maisan_spring') {
        // 마이산 암마이봉·수마이봉 + 벚꽃길
        scenery = `
          <circle cx="212" cy="108" r="14" fill="#FFE694" opacity="0.9"/>
          <!-- 마이산 쌍봉 -->
          <path d="M90 222 L134 126 Q142 114 150 126 L178 222 Z" fill="#5D8A66"/>
          <path d="M148 222 L188 132 Q196 120 204 132 L242 222 Z" fill="#4A7554"/>
          <!-- 하단 언덕 & 벚꽃 -->
          <ellipse cx="164" cy="226" rx="102" ry="26" fill="#8EBC7F"/>
          <circle cx="102" cy="186" r="22" fill="#F9B5C8" opacity="0.92"/>
          <circle cx="226" cy="184" r="24" fill="#FAD0DC" opacity="0.92"/>
          ${win.level >= 4 ? '<circle cx="136" cy="166" r="3" fill="#FFF"/><circle cx="182" cy="154" r="3" fill="#FFE0EA"/><circle cx="158" cy="182" r="2.5" fill="#FFF"/>' : ''}`;
      } else if (winSt.id === 'yongdam_sunset') {
        // 용담호 수면 & 황금빛 노을
        scenery = `
          <circle cx="164" cy="158" r="24" fill="#FFE296" opacity="0.94"/>
          <path d="M74 188 Q125 148 175 182 T258 176 L258 232 L74 232 Z" fill="#8A6968" opacity="0.72"/>
          <!-- 용담호 호수 -->
          <rect x="74" y="182" width="184" height="54" fill="#518CB0"/>
          <ellipse cx="164" cy="194" rx="34" ry="4" fill="#FFD98A" opacity="0.72"/>
          <ellipse cx="164" cy="206" rx="22" ry="3" fill="#FFE8A8" opacity="0.65"/>
          <path d="M100 216 Q130 212 155 216 M185 214 Q210 210 232 214" stroke="#E0F4FF" stroke-width="1.6" fill="none" opacity="0.6"/>`;
      } else {
        // 구봉산 봉우리 + 빨간 구름다리 + 단풍
        scenery = `
          <path d="M74 226 L108 148 L138 226 Z" fill="#8C6650"/>
          <path d="M122 226 L154 134 L184 226 Z" fill="#A8694C"/>
          <path d="M174 226 L210 130 L248 226 Z" fill="#7D5845"/>
          <!-- 구봉산 빨간 구름다리 -->
          <path d="M150 152 Q180 168 210 150" fill="none" stroke="#D9453B" stroke-width="4" stroke-linecap="round"/>
          <line x1="165" y1="158" x2="165" y2="148" stroke="#D9453B" stroke-width="1.6"/>
          <line x1="180" y1="160" x2="180" y2="150" stroke="#D9453B" stroke-width="1.6"/>
          <line x1="195" y1="158" x2="195" y2="148" stroke="#D9453B" stroke-width="1.6"/>
          <!-- 단풍 언덕 -->
          <ellipse cx="164" cy="226" rx="102" ry="20" fill="#C97347"/>`;
      }

      windowSvg = `
        <defs>
          <clipPath id="winClip"><path d="${winPath}"/></clipPath>
          <linearGradient id="winSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${winSt.skyTop}"/>
            <stop offset="100%" stop-color="${winSt.skyBot}"/>
          </linearGradient>
        </defs>
        <path d="${winPath}" fill="url(#winSky)"/>
        <g clip-path="url(#winClip)">
          ${scenery}
          ${win.level >= 3 ? `<polygon points="75,90 135,90 95,235 65,235" fill="#FFF" opacity="0.16"/>` : ''}
        </g>
        <path d="${winPath}" fill="none" stroke="#7A5236" stroke-width="7"/>
        <line x1="164" y1="${isArch ? 68 : 95}" x2="164" y2="232" stroke="#7A5236" stroke-width="3.6"/>
        <line x1="78" y1="168" x2="250" y2="168" stroke="#7A5236" stroke-width="3.6"/>
        <rect x="68" y="229" width="192" height="11" rx="4" fill="#8E603F"/>
        ${win.level >= 3 ? `
          <path d="M72 95 C92 140 84 190 74 232 L64 232 L64 95 Z" fill="#FFF7EB" opacity="0.88"/>
          <path d="M256 95 C236 140 244 190 254 232 L264 232 L264 95 Z" fill="#FFF7EB" opacity="0.88"/>` : ''}
        ${win.level >= 5 ? `<polygon points="88,236 244,236 330,445 140,445" fill="#FFF5C8" opacity="0.14"/>` : ''}`;
    }

    // 3. 음악 & 마이산 돌탑 선반
    let musicSvg = '';
    if (music.level === 0) {
      musicSvg = `
        <rect x="315" y="218" width="90" height="8" rx="3" fill="#BFA993"/>
        <rect x="342" y="196" width="36" height="22" rx="4" fill="#9E8B7A"/>
        <circle cx="354" cy="207" r="5" fill="#63554A"/>`;
    } else {
      musicSvg = `
        <rect x="296" y="228" width="136" height="9" rx="3" fill="#8E5F3E"/>
        ${music.level >= 2 ? `
          <rect x="308" y="206" width="58" height="22" rx="4" fill="${musicSt.body}" stroke="#4E3524" stroke-width="1.8"/>
          <ellipse cx="332" cy="206" rx="16" ry="4" fill="#2A2626"/>
          <circle cx="332" cy="206" r="4.5" fill="${musicSt.accent}"/>
          <line x1="358" y1="201" x2="342" y2="206" stroke="#D4C2B0" stroke-width="2"/>` : `
          <rect x="316" y="200" width="42" height="28" rx="5" fill="${musicSt.body}"/>
          <circle cx="330" cy="214" r="6.5" fill="${musicSt.accent}"/>`}
        <!-- 마이산 미니 돌탑 오브제 -->
        <g transform="translate(376, 198)">
          <rect x="0" y="24" width="20" height="6" rx="3" fill="#8C8076"/>
          <rect x="2.5" y="18" width="15" height="6" rx="3" fill="#9F9389"/>
          <rect x="5" y="12" width="10" height="6" rx="3" fill="#8C8076"/>
          <circle cx="10" cy="9" r="3.5" fill="#A69A8F"/>
        </g>
        <!-- 진안 여행 책자 -->
        <rect x="403" y="202" width="8" height="26" rx="1.5" fill="#C9563A"/>
        <rect x="412" y="206" width="8" height="22" rx="1.5" fill="#5D8766"/>
        ${music.level >= 3 ? `
          <!-- 상단 진안 명소 액자 선반 -->
          <rect x="304" y="162" width="120" height="7" rx="3" fill="#8E5F3E"/>
          <!-- 마이산 액자 -->
          <rect x="314" y="122" width="34" height="40" rx="2" fill="#E6F3FA" stroke="#7A5236" stroke-width="2.5"/>
          <path d="M318 156 L327 136 L334 156 Z M329 156 L337 139 L344 156 Z" fill="#5D8766"/>
          <!-- 용담호 액자 -->
          <rect x="355" y="128" width="32" height="34" rx="2" fill="#FCE5C4" stroke="#7A5236" stroke-width="2.5"/>
          <rect x="357" y="147" width="28" height="13" fill="#4E8EB5"/>
          <circle cx="371" cy="141" r="5" fill="#F29E63"/>
          <!-- LP 자켓 -->
          <rect x="394" y="125" width="25" height="37" rx="2" fill="#3B2F2B"/>
          <circle cx="406" cy="143" r="7.5" fill="#E09B4B"/>` : ''}
        ${music.level >= 4 ? `
          <text x="334" y="190" fill="${musicSt.accent}" font-size="15" font-weight="700" opacity="0.9">♪</text>
          <text x="358" y="182" fill="#9E663B" font-size="13" font-weight="700" opacity="0.8">♫</text>` : ''}
        ${music.level >= 5 ? `
          <rect x="318" y="237" width="92" height="58" rx="5" fill="${musicSt.body}" opacity="0.92"/>
          <circle cx="342" cy="266" r="14" fill="#2A2422" stroke="${musicSt.accent}" stroke-width="2"/>
          <circle cx="386" cy="266" r="14" fill="#2A2422" stroke="${musicSt.accent}" stroke-width="2"/>` : ''}`;
    }

    // 4. 홍삼·커피 로스터리 바
    let barSvg = '';
    if (bar.level === 0) {
      barSvg = `
        <rect x="470" y="290" width="240" height="82" rx="6" fill="#C9B7A3" stroke="#8C7B6B" stroke-width="2"/>
        <rect x="462" y="282" width="256" height="12" rx="4" fill="#DFD1C1"/>
        <path d="M560 282 L565 256 H585 L590 282 Z" fill="#7D6B5D"/>`;
    } else {
      barSvg = `
        <rect x="456" y="286" width="292" height="92" rx="8" fill="${barSt.counter}" stroke="#593B28" stroke-width="2.2"/>
        <g stroke="#000" stroke-opacity="0.1" stroke-width="2">
          <line x1="495" y1="296" x2="495" y2="372"/>
          <line x1="535" y1="296" x2="535" y2="372"/>
          <line x1="575" y1="296" x2="575" y2="372"/>
          <line x1="615" y1="296" x2="615" y2="372"/>
          <line x1="655" y1="296" x2="655" y2="372"/>
          <line x1="695" y1="296" x2="695" y2="372"/>
        </g>
        <rect x="448" y="276" width="308" height="14" rx="5" fill="${barSt.top}" stroke="#7A5A43" stroke-width="1.8"/>
        ${bar.level === 1 ? `
          <path d="M585 276 L592 246 H616 L622 276 Z" fill="#B57A4B" stroke="#5A3921" stroke-width="2"/>
          <path d="M620 256 C632 256 632 270 620 270" fill="none" stroke="#5A3921" stroke-width="2.5"/>` : `
          <rect x="572" y="222" width="${bar.level >= 3 ? 86 : 64}" height="54" rx="7" fill="${barSt.machine}" stroke="#332218" stroke-width="2.2"/>
          <rect x="582" y="232" width="${bar.level >= 3 ? 66 : 44}" height="14" rx="3" fill="#D9D3CC"/>
          <circle cx="595" cy="239" r="3.5" fill="#E5A93C"/>
          ${bar.level >= 3 ? '<circle cx="628" cy="239" r="3.5" fill="#E5A93C"/>' : ''}
          <rect x="588" y="264" width="16" height="12" rx="2" fill="#FFF8EE"/>
          ${bar.level >= 3 ? '<rect x="620" y="264" width="16" height="12" rx="2" fill="#FFF8EE"/>' : ''}`}
        ${bar.level >= 3 ? `
          <rect x="668" y="244" width="28" height="32" rx="4" fill="#47362C"/>
          <polygon points="670,244 694,244 689,224 675,224" fill="#8C5B38" opacity="0.88"/>` : ''}
        ${bar.level >= 4 ? `
          <!-- 진안 홍삼청 병 & 고원 원두통 -->
          <rect x="706" y="246" width="19" height="30" rx="5" fill="#C9563A" stroke="#6E2818" stroke-width="1.6"/>
          <rect x="709" y="254" width="13" height="10" rx="2" fill="#FFF3D9"/>
          <rect x="729" y="253" width="16" height="23" rx="4" fill="#5D8766" stroke="#35523C" stroke-width="1.6"/>` : ''}
        <g stroke="#FFF8EE" stroke-width="2.2" fill="none" stroke-linecap="round">
          <path class="steam-path" d="M596 254 Q592 246 598 238"/>
          <path class="steam-path-2" d="M628 254 Q632 245 626 237"/>
        </g>`;
    }

    // 5. 진안 특산 디저트 진열대
    let showcaseSvg = '';
    if (show.level === 0) {
      showcaseSvg = `
        <ellipse cx="508" cy="276" rx="26" ry="5" fill="#E5D9CA" stroke="#A69483" stroke-width="1.5"/>`;
    } else {
      showcaseSvg = `
        <rect x="462" y="${show.level >= 3 ? 214 : 236}" width="96" height="${show.level >= 3 ? 62 : 40}" rx="8" fill="#FFFFFF" fill-opacity="0.58" stroke="${showSt.trim}" stroke-width="2.5"/>
        <!-- 고원 사과파이 & 홍삼 마들렌 -->
        <ellipse cx="485" cy="264" rx="13" ry="6" fill="#E08B45" stroke="#8F4F1C" stroke-width="1.4"/>
        <circle cx="485" cy="261" r="3" fill="#E0444B"/>
        <ellipse cx="514" cy="264" rx="12" ry="6" fill="#D9824A" stroke="#8F4A1E" stroke-width="1.4"/>
        ${show.level >= 2 ? `
          <rect x="530" y="254" width="20" height="14" rx="2" fill="#FFF7EE" stroke="#C98A7A" stroke-width="1.2"/>
          <rect x="530" y="260" width="20" height="3" fill="#C9563A"/>
          <circle cx="540" cy="252" r="3.5" fill="#E63956"/>` : ''}
        ${show.level >= 3 ? `
          <line x1="464" y1="244" x2="556" y2="244" stroke="${showSt.trim}" stroke-width="2"/>
          <circle cx="482" cy="234" r="7" fill="#F9B5C8"/>
          <circle cx="500" cy="234" r="7" fill="#F5C97B"/>
          <circle cx="518" cy="234" r="7" fill="#89C292"/>
          <circle cx="538" cy="233" r="8" fill="#6B3D26"/>
          <circle cx="538" cy="233" r="3" fill="#FFF"/>` : ''}
        ${show.level >= 4 ? `
          <text x="508" y="208" text-anchor="middle" fill="${showSt.trim}" font-size="10.5" font-weight="800">✦ JINAN BAKERY ✦</text>` : ''}`;
    }

    // 6. 손님 테이블석
    let seatSvg = '';
    if (seat.level === 0) {
      seatSvg = `
        <ellipse cx="215" cy="402" rx="26" ry="9" fill="#C9A886" stroke="#7E5E42" stroke-width="2"/>
        <line x1="202" y1="410" x2="196" y2="444" stroke="#7E5E42" stroke-width="5" stroke-linecap="round"/>
        <line x1="228" y1="410" x2="234" y2="444" stroke="#7E5E42" stroke-width="5" stroke-linecap="round"/>`;
    } else {
      seatSvg = `
        ${seat.level >= 3 ? `<ellipse cx="222" cy="436" rx="112" ry="30" fill="${seatSt.fabric}" opacity="0.35"/>` : ''}
        ${seat.level >= 3 ? `
          <rect x="108" y="346" width="66" height="58" rx="14" fill="${seatSt.fabric}" stroke="${seatSt.wood}" stroke-width="2.5"/>
          <rect x="116" y="382" width="50" height="28" rx="8" fill="#FFF" opacity="0.22"/>
          <line x1="120" y1="404" x2="116" y2="434" stroke="${seatSt.wood}" stroke-width="5" stroke-linecap="round"/>
          <line x1="162" y1="404" x2="166" y2="434" stroke="${seatSt.wood}" stroke-width="5" stroke-linecap="round"/>` : `
          <rect x="128" y="366" width="38" height="36" rx="8" fill="${seatSt.fabric}" stroke="${seatSt.wood}" stroke-width="2.2"/>
          <line x1="136" y1="402" x2="134" y2="432" stroke="${seatSt.wood}" stroke-width="4.5" stroke-linecap="round"/>
          <line x1="158" y1="402" x2="160" y2="432" stroke="${seatSt.wood}" stroke-width="4.5" stroke-linecap="round"/>`}
        <rect x="278" y="366" width="42" height="36" rx="9" fill="${seatSt.fabric}" stroke="${seatSt.wood}" stroke-width="2.2"/>
        <line x1="286" y1="402" x2="284" y2="432" stroke="${seatSt.wood}" stroke-width="4.5" stroke-linecap="round"/>
        <line x1="312" y1="402" x2="314" y2="432" stroke="${seatSt.wood}" stroke-width="4.5" stroke-linecap="round"/>
        <ellipse cx="222" cy="378" rx="${seat.level >= 4 ? 54 : 46}" ry="16" fill="${seatSt.wood}" stroke="#5A3921" stroke-width="2.2"/>
        <rect x="216" y="392" width="12" height="44" fill="#6B4428"/>
        <ellipse cx="222" cy="436" rx="26" ry="7" fill="#5A3921"/>
        ${seat.level >= 2 ? `
          <rect x="216" y="362" width="10" height="14" rx="3" fill="#FFF7EB" stroke="#B68B6B" stroke-width="1.4"/>
          <circle cx="221" cy="358" r="5" fill="#F29BB2"/>` : ''}
        ${seat.level >= 4 ? `
          <rect x="192" y="368" width="13" height="10" rx="2.5" fill="#A94F35" stroke="#5E2918" stroke-width="1.4"/>
          <ellipse cx="246" cy="374" rx="10" ry="5" fill="#E39B43"/>` : ''}`;
    }

    // 7. 고원 편백 & 꽃정원
    let plantSvg = '';
    if (plant.level === 0) {
      plantSvg = `
        <polygon points="44,398 70,398 66,422 48,422" fill="#C78A63"/>
        <circle cx="57" cy="390" r="9" fill="#6F9F6C"/>`;
    } else {
      plantSvg = `
        <polygon points="32,374 82,374 74,424 40,424" fill="${plantSt.pot}" stroke="#6B3F28" stroke-width="2"/>
        <rect x="28" y="366" width="58" height="10" rx="4" fill="${plantSt.pot}" stroke="#6B3F28" stroke-width="2"/>
        <ellipse cx="57" cy="342" rx="26" ry="28" fill="${plantSt.leaf1}"/>
        <ellipse cx="42" cy="350" rx="18" ry="20" fill="${plantSt.leaf2}"/>
        <ellipse cx="72" cy="348" rx="18" ry="20" fill="${plantSt.leaf2}"/>
        ${plant.level >= 2 ? `
          <path d="M57 366 V295" stroke="#5D422C" stroke-width="4" stroke-linecap="round"/>
          <circle cx="57" cy="296" r="24" fill="${plantSt.leaf1}"/>
          <circle cx="42" cy="308" r="16" fill="${plantSt.leaf2}"/>
          <circle cx="72" cy="308" r="16" fill="${plantSt.leaf2}"/>` : ''}
        ${plant.level >= 3 ? `
          <line x1="726" y1="0" x2="726" y2="66" stroke="#7A5A43" stroke-width="2"/>
          <path d="M706 66 H746 L738 88 H714 Z" fill="${plantSt.pot}" stroke="#6B3F28" stroke-width="1.8"/>
          <path d="M712 72 Q696 104 706 132 M726 72 Q728 110 720 142 M740 72 Q754 102 742 128" fill="none" stroke="${plantSt.leaf1}" stroke-width="4.5" stroke-linecap="round"/>` : ''}
        ${plant.level >= 4 ? `
          <circle cx="48" cy="292" r="5" fill="#FFD1DC"/>
          <circle cx="67" cy="304" r="5" fill="#FFF3B8"/>
          <circle cx="56" cy="322" r="4.5" fill="#FFD1DC"/>` : ''}`;
    }

    // 8. 진안 카페 마스코트 (진안 흑돼지 / 마이산 치즈냥 / 용담호 수달)
    let mascotSvg = '';
    if (mascot.level === 0) {
      mascotSvg = `
        <ellipse cx="628" cy="444" rx="42" ry="15" fill="#DFC7B0" stroke="#A68B73" stroke-width="2" stroke-dasharray="5 4"/>
        <text x="628" y="448" text-anchor="middle" fill="#8C735D" font-size="11" font-weight="700">진안 마스코트 자리</text>`;
    } else {
      const renderPet = (styleId, fur, ear) => {
        if (styleId === 'heukdwaeji') {
          return `
            <ellipse cx="626" cy="434" rx="26" ry="18" fill="${fur}" stroke="#242026" stroke-width="2"/>
            <path d="M652 432 Q662 426 658 436 Q664 438 666 432" fill="none" stroke="${fur}" stroke-width="3.5" stroke-linecap="round"/>
            <circle cx="614" cy="414" r="16.5" fill="${fur}" stroke="#242026" stroke-width="2"/>
            <polygon points="599,405 602,390 612,399" fill="${ear}" stroke="#242026" stroke-width="1.8"/>
            <polygon points="617,399 627,390 629,405" fill="${ear}" stroke="#242026" stroke-width="1.8"/>
            <circle cx="608" cy="411" r="2" fill="#FFF"/>
            <circle cx="620" cy="411" r="2" fill="#FFF"/>
            <ellipse cx="614" cy="419" rx="7.5" ry="5" fill="#F2A7B5" stroke="#B56A78" stroke-width="1.5"/>
            <circle cx="611.5" cy="419" r="1.4" fill="#6E3B47"/>
            <circle cx="616.5" cy="419" r="1.4" fill="#6E3B47"/>`;
        }
        if (styleId === 'yongdam_otter') {
          return `
            <ellipse cx="626" cy="434" rx="26" ry="17" fill="${fur}" stroke="#4A3222" stroke-width="2"/>
            <ellipse cx="624" cy="436" rx="15" ry="10" fill="#E8D2BA"/>
            <path d="M651 438 Q674 436 672 424" fill="none" stroke="${fur}" stroke-width="7.5" stroke-linecap="round"/>
            <circle cx="614" cy="414" r="16" fill="${fur}" stroke="#4A3222" stroke-width="2"/>
            <circle cx="601" cy="403" r="5" fill="${ear}" stroke="#4A3222" stroke-width="1.8"/>
            <circle cx="627" cy="403" r="5" fill="${ear}" stroke="#4A3222" stroke-width="1.8"/>
            <ellipse cx="614" cy="419" rx="9" ry="6.5" fill="#F4E3CE"/>
            <circle cx="608" cy="412" r="2" fill="#2A1C15"/>
            <circle cx="620" cy="412" r="2" fill="#2A1C15"/>
            <ellipse cx="614" cy="417" rx="3" ry="2" fill="#3B2418"/>`;
        }
        // maisan_cat
        return `
          <ellipse cx="626" cy="434" rx="25" ry="17" fill="${fur}" stroke="#4E3524" stroke-width="2"/>
          <path d="M650 436 Q674 426 668 410" fill="none" stroke="${fur}" stroke-width="7" stroke-linecap="round"/>
          <circle cx="614" cy="414" r="16" fill="${fur}" stroke="#4E3524" stroke-width="2"/>
          <polygon points="600,404 603,390 612,399" fill="${ear}" stroke="#4E3524" stroke-width="1.8"/>
          <polygon points="618,399 627,390 629,404" fill="${ear}" stroke="#4E3524" stroke-width="1.8"/>
          <path d="M606 414 Q609 411 612 414" fill="none" stroke="#3B2418" stroke-width="2" stroke-linecap="round"/>
          <path d="M617 414 Q620 411 623 414" fill="none" stroke="#3B2418" stroke-width="2" stroke-linecap="round"/>
          <circle cx="614.5" cy="418" r="2" fill="#E07B8B"/>`;
      };

      mascotSvg = `
        <ellipse cx="628" cy="446" rx="48" ry="18" fill="${mascotSt.cushion}" stroke="#59352A" stroke-width="2"/>
        <ellipse cx="628" cy="442" rx="38" ry="12" fill="#FFF" opacity="0.18"/>
        <g class="npc-bob">
          ${renderPet(mascotSt.id, mascotSt.fur, mascotSt.ear)}
          ${mascot.level >= 2 ? `
            <polygon points="606,427 615,431 606,435" fill="#E85D75"/>
            <polygon points="624,427 615,431 624,435" fill="#E85D75"/>
            <circle cx="615" cy="431" r="2.6" fill="#FFD166"/>` : ''}
        </g>
        ${mascot.level >= 4 ? `
          <g transform="translate(237, 130) scale(0.72)">
            ${renderPet(mascotSt.id, mascotSt.fur, mascotSt.ear)}
          </g>` : ''}`;
    }

    // 9. 단골 손님 NPC
    let guestsSvg = '';
    if (charm >= 70 && seat.level >= 1) {
      guestsSvg += `
        <g class="npc-bob" transform="translate(130, 316)">
          <circle cx="18" cy="18" r="15" fill="#FAD7BD" stroke="#6E4A36" stroke-width="2"/>
          <path d="M4 16 C6 2 30 2 32 16 C28 11 8 11 4 16 Z" fill="#5A3D2E"/>
          <circle cx="13" cy="19" r="1.8" fill="#3B2418"/>
          <circle cx="23" cy="19" r="1.8" fill="#3B2418"/>
          <path d="M15 24 Q18 27 21 24" fill="none" stroke="#8C4A3B" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M4 50 C4 36 32 36 32 50 Z" fill="#D9896C" stroke="#6E4A36" stroke-width="2"/>
        </g>`;
    }
    if (charm >= 280 && seat.level >= 2) {
      guestsSvg += `
        <g class="npc-bob" transform="translate(281, 316)">
          <circle cx="18" cy="18" r="14" fill="#FBE0C8" stroke="#6E4A36" stroke-width="2"/>
          <path d="M4 17 C6 3 30 3 32 17 Z" fill="#3C363B"/>
          <circle cx="13" cy="19" r="1.8" fill="#3B2418"/>
          <circle cx="23" cy="19" r="1.8" fill="#3B2418"/>
          <path d="M15 24 Q18 26.5 21 24" fill="none" stroke="#8C4A3B" stroke-width="1.6" stroke-linecap="round"/>
          <path d="M4 50 C4 36 32 36 32 50 Z" fill="#6E9478" stroke="#3D5944" stroke-width="2"/>
        </g>`;
    }

    return `
      <svg viewBox="0 0 800 500" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="진안고원 작은 카페 공간">
        <defs>
          <radialGradient id="lampGlow" cx="50%" cy="0%" r="100%">
            <stop offset="0%" stop-color="#FFEBA1" stop-opacity="0.9"/>
            <stop offset="100%" stop-color="#FFEBA1" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="woodFloor" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#D7B48E"/>
            <stop offset="100%" stop-color="#C0966B"/>
          </linearGradient>
        </defs>

        <g class="${spotCls('wall')}" ${spotAttr('wall')}>
          <rect x="0" y="0" width="800" height="352" fill="${wallBg}"/>
          ${wallExtra}
        </g>

        <rect x="0" y="352" width="800" height="148" fill="url(#woodFloor)"/>
        <g stroke="#9D724B" stroke-opacity="0.28" stroke-width="1.6">
          <line x1="0" y1="382" x2="800" y2="382"/>
          <line x1="0" y1="416" x2="800" y2="416"/>
          <line x1="0" y1="454" x2="800" y2="454"/>
          <line x1="120" y1="352" x2="120" y2="382"/>
          <line x1="340" y1="352" x2="340" y2="382"/>
          <line x1="580" y1="352" x2="580" y2="382"/>
          <line x1="220" y1="382" x2="220" y2="416"/>
          <line x1="470" y1="382" x2="470" y2="416"/>
          <line x1="690" y1="382" x2="690" y2="416"/>
        </g>

        <g class="${spotCls('window')}" ${spotAttr('window')}>
          ${windowSvg}
        </g>

        <g class="${spotCls('music')}" ${spotAttr('music')}>
          ${musicSvg}
        </g>

        <g class="${spotCls('bar')}" ${spotAttr('bar')}>
          ${barSvg}
        </g>

        <g class="${spotCls('showcase')}" ${spotAttr('showcase')}>
          ${showcaseSvg}
        </g>

        ${guestsSvg}

        <g class="${spotCls('seating')}" ${spotAttr('seating')}>
          ${seatSvg}
        </g>

        <g class="${spotCls('plants')}" ${spotAttr('plants')}>
          ${plantSvg}
        </g>

        <g class="${spotCls('mascot')}" ${spotAttr('mascot')}>
          ${mascotSvg}
        </g>
      </svg>`;
  }

  function escapeXml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  global.CafeArt = {
    CAFE_SLOTS,
    SLOT_MAP,
    CAFE_GRADES,
    GUEST_QUOTES,
    PRESET_FRIENDS,
    calcTotalCharm,
    calcTotalLevel,
    getGradeInfo,
    renderCafeScene
  };
})(window);
