// ============================================================================
// 나만의 작은 카페 — 공간 업그레이드 카탈로그, 등급, 지인 카페, SVG 디오라마 렌더러
// ============================================================================

(function (global) {
  'use strict';

  const CAFE_SLOTS = [
    {
      id: 'wall',
      name: '벽지 & 조명',
      icon: '💡',
      desc: '카페의 첫인상을 결정하는 벽면과 따뜻한 펜던트 조명입니다.',
      costs: [40, 85, 145, 220, 320],
      charms: [20, 45, 80, 125, 180],
      tierNames: [
        '기본 미장 벽면',
        '따뜻한 톤 벽지',
        '우드 몰딩 & 1구 조명',
        '감성 트윈 펜던트 조명',
        '간판 네온 & 메뉴보드',
        '시그니처 갤러리 월 & 은은한 간접등'
      ],
      styles: [
        { id: 'cream', name: '크림 우드', swatch: '#F5E6D3', wall: '#F6EADF', lower: '#DFC5A8', accent: '#B87A4B' },
        { id: 'brick', name: '빈티지 벽돌', swatch: '#C97B63', wall: '#EBD3C5', lower: '#B76850', accent: '#7D3E2D' },
        { id: 'sage', name: '세이지 민트', swatch: '#9BB8A0', wall: '#E4EFE5', lower: '#9FB9A3', accent: '#4C7257' }
      ]
    },
    {
      id: 'window',
      name: '창문 & 바깥풍경',
      icon: '🪟',
      desc: '사계절의 햇살과 바깥 풍경을 담아내는 카페의 창문입니다.',
      costs: [50, 95, 160, 240, 340],
      charms: [25, 55, 95, 145, 210],
      tierNames: [
        '작은 기본 창',
        '원목 프레임 창문',
        '아치형 감성 통창',
        '햇살 커튼 & 햇빛 드리움',
        '창밖 계절 풍경 & 어닝',
        '파노라마 통창 & 반짝이는 윤슬'
      ],
      styles: [
        { id: 'spring', name: '봄날 벚꽃', swatch: '#F7C6D0', skyTop: '#B9E2FA', skyBot: '#FFF3E8', accent: '#F29BB2' },
        { id: 'sunset', name: '노을 거리', swatch: '#F29E63', skyTop: '#E58A65', skyBot: '#FCE2AE', accent: '#D86A42' },
        { id: 'rainy', name: '비오는 오후', swatch: '#7C9CB5', skyTop: '#7691A8', skyBot: '#CBD8E3', accent: '#4E6B84' }
      ]
    },
    {
      id: 'bar',
      name: '커피바 & 머신',
      icon: '☕',
      desc: '향긋한 원두를 내리는 사장님의 메인 바 공간입니다.',
      costs: [45, 90, 155, 235, 335],
      charms: [25, 55, 95, 145, 215],
      tierNames: [
        '소박한 핸드드립 테이블',
        '원목 카운터 & 드립 주전자',
        '1구 클래식 에스프레소 머신',
        '2구 로스터리 머신 & 그라인더',
        '원두 저장고 & 라떼 바리스타 툴',
        '마스터 시그니처 커피 바'
      ],
      styles: [
        { id: 'oak', name: '내추럴 오크', swatch: '#C99563', counter: '#C89260', top: '#FFF7EC', machine: '#6B4E3D' },
        { id: 'marble', name: '모던 화이트', swatch: '#EAE6DF', counter: '#E7E2DA', top: '#FFFFFF', machine: '#435058' },
        { id: 'walnut', name: '딥 월넛', swatch: '#6F4A34', counter: '#6B4732', top: '#F0DEC7', machine: '#B87333' }
      ]
    },
    {
      id: 'showcase',
      name: '디저트 진열대',
      icon: '🥐',
      desc: '갓 구운 크루아상과 케이크가 손님을 반기는 베이커리 코너입니다.',
      costs: [55, 105, 175, 260, 360],
      charms: [25, 60, 105, 160, 230],
      tierNames: [
        '빈 접시 트레이',
        '유리 돔 크루아상 트레이',
        '딸기 케이크 & 머핀 추가',
        '2단 유리 베이커리 진열장',
        '마카롱 타워 & 수제 쿠키병',
        '호텔급 시그니처 디저트 쇼케이스'
      ],
      styles: [
        { id: 'bakery', name: '프렌치 베이커리', swatch: '#E8A856', trim: '#B3783A', plate: '#FFFDF8' },
        { id: 'berry', name: '스트로베리 핑크', swatch: '#EB8CA0', trim: '#C9687E', plate: '#FFF4F7' },
        { id: 'choco', name: '카카오 브라운', swatch: '#7C4F38', trim: '#5E3826', plate: '#FBF2E9' }
      ]
    },
    {
      id: 'seating',
      name: '손님 테이블석',
      icon: '🪑',
      desc: '손님들이 오래 머물며 이야기를 나누는 아늑한 좌석입니다.',
      costs: [50, 100, 165, 245, 350],
      charms: [25, 55, 95, 150, 220],
      tierNames: [
        '간이 원목 스툴',
        '2인 미니 원형 테이블',
        '푹신한 쿠션 의자 & 화병',
        '아늑한 패브릭 소파석',
        '테이블 램프 & 라떼 세트',
        '단골들이 사랑하는 시그니처 라운지'
      ],
      styles: [
        { id: 'rattan', name: '라탄 내추럴', swatch: '#D6AA72', wood: '#B9834E', fabric: '#F4DFC1' },
        { id: 'olive', name: '올리브 그린', swatch: '#769168', wood: '#7D573B', fabric: '#7B966D' },
        { id: 'terracotta', name: '테라코타 로즈', swatch: '#D47B68', wood: '#7A4F3C', fabric: '#D97F6C' }
      ]
    },
    {
      id: 'plants',
      name: '플랜테리어',
      icon: '🌿',
      desc: '싱그러운 초록빛으로 공간에 생기를 불어넣는 반려식물입니다.',
      costs: [35, 75, 130, 200, 290],
      charms: [20, 45, 80, 125, 185],
      tierNames: [
        '작은 미니 다육이',
        '토분 몬스테라 화분',
        '키 큰 올리브 나무 화분',
        '천장 행잉 아이비 덩굴',
        '창가 허브 정원 코너',
        '도심 속 작은 보태니컬 카페'
      ],
      styles: [
        { id: 'green', name: '싱그러운 몬스테라', swatch: '#5B9264', leaf1: '#4D8757', leaf2: '#7AB47A', pot: '#C77A52' },
        { id: 'oliveTree', name: '은빛 올리브', swatch: '#8BA685', leaf1: '#6D8A6B', leaf2: '#A2BA99', pot: '#E2D4C3' },
        { id: 'flower', name: '꽃피는 정원', swatch: '#E991A3', leaf1: '#558B5E', leaf2: '#F29BB0', pot: '#D48F6A' }
      ]
    },
    {
      id: 'music',
      name: '음악 & 감성소품',
      icon: '🎵',
      desc: '카페의 온도를 높여주는 음악과 아기자기한 감성 소품입니다.',
      costs: [45, 90, 150, 225, 320],
      charms: [20, 50, 85, 135, 195],
      tierNames: [
        '작은 탁상 라디오',
        '우드 미니 스피커 & 책 몇 권',
        '빈티지 LP 턴테이블',
        '벽면 LP 선반 & 감성 액자',
        '따뜻한 진공관 오디오',
        '재즈가 흐르는 감성 북카페 코너'
      ],
      styles: [
        { id: 'vinyl', name: '빈티지 우드', swatch: '#9E663B', body: '#8D5834', accent: '#E5B244' },
        { id: 'creamAudio', name: '크림 레트로', swatch: '#F0E2CC', body: '#EBDAC3', accent: '#C6744C' },
        { id: 'midnight', name: '미드나잇 재즈', swatch: '#42526B', body: '#3B4A61', accent: '#E5B769' }
      ]
    },
    {
      id: 'mascot',
      name: '카페 마스코트',
      icon: '🐱',
      desc: '손님들의 미소를 부르는 사랑스러운 카페 마스코트입니다.',
      costs: [70, 130, 210, 310, 440],
      charms: [35, 75, 130, 200, 290],
      tierNames: [
        '포근한 빈 방석',
        '낮잠 자는 아기 고양이',
        '리본 달고 인사하는 마스코트 냥이',
        '캣타워 & 장난감 코너',
        '단짝 친구 고양이 등장',
        '동네 유명인사 카페 냥이 가족'
      ],
      styles: [
        { id: 'cheese', name: '치즈 태비', swatch: '#F0A854', fur: '#EEA34D', stripe: '#C57121', cushion: '#D87C6A' },
        { id: 'creamCat', name: '크림 샴냥이', swatch: '#F3E5D0', fur: '#F5E8D5', stripe: '#8C6A52', cushion: '#789A80' },
        { id: 'tuxedo', name: '턱시도 냥이', swatch: '#4B4A54', fur: '#3E3D47', stripe: '#FFFDF9', cushion: '#D9A74A' }
      ]
    }
  ];

  const SLOT_MAP = Object.fromEntries(CAFE_SLOTS.map((s) => [s.id, s]));

  const CAFE_GRADES = [
    { level: 1, title: 'Lv.1 첫 오픈 카페', minCharm: 0 },
    { level: 2, title: 'Lv.2 골목길 단골 카페', minCharm: 150 },
    { level: 3, title: 'Lv.3 동네 사랑방 카페', minCharm: 400 },
    { level: 4, title: 'Lv.4 SNS 숨은 감성 명소', minCharm: 750 },
    { level: 5, title: 'Lv.5 사계절 시그니처 카페', minCharm: 1200 },
    { level: 6, title: 'Lv.6 모두의 마음속 카페', minCharm: 1650 }
  ];

  const GUEST_QUOTES = [
    '커피 향이 골목 끝까지 나요 ☕',
    '창가 자리가 정말 힐링이에요 ✨',
    '크루아상이 겉바속촉 최고예요 🥐',
    '사장님 인테리어 센스가 남달라요!',
    '오늘도 잠깐 쉬다 가려고 들렀어요 🌿',
    '고양이가 너무 귀여워서 매일 와요 🐱',
    '음악 선곡이 카페랑 찰떡이에요 🎵',
    '가족이랑 주말에 또 놀러올게요 💛'
  ];

  // 지인 놀러가기 샘플 이웃 카페들 (실제 공유 링크 방문도 동일한 렌더러 사용)
  const PRESET_FRIENDS = [
    {
      id: 'friend_mom',
      owner: '엄마의 꽃향기 카페',
      avatar: '🌷',
      motto: '따뜻한 홍차 한 잔 하고 가세요 🌷',
      hearts: 24,
      slots: {
        wall: { level: 3, style: 'sage' },
        window: { level: 4, style: 'spring' },
        bar: { level: 2, style: 'oak' },
        showcase: { level: 3, style: 'berry' },
        seating: { level: 3, style: 'olive' },
        plants: { level: 5, style: 'flower' },
        music: { level: 2, style: 'creamAudio' },
        mascot: { level: 2, style: 'creamCat' }
      },
      guestbook: [
        { author: '딸래미', text: '엄마 카페 꽃 너무 예쁘다!! 💐', time: '어제' },
        { author: '이모', text: '사천성 몇 단계까지 갔어? ㅎㅎ', time: '2일 전' }
      ]
    },
    {
      id: 'friend_retro',
      owner: '민수의 노을 LP 다방',
      avatar: '🎷',
      motto: '노을 질 때 재즈 한 곡과 에스프레소',
      hearts: 39,
      slots: {
        wall: { level: 4, style: 'brick' },
        window: { level: 4, style: 'sunset' },
        bar: { level: 4, style: 'walnut' },
        showcase: { level: 2, style: 'choco' },
        seating: { level: 4, style: 'terracotta' },
        plants: { level: 2, style: 'oliveTree' },
        music: { level: 5, style: 'midnight' },
        mascot: { level: 3, style: 'tuxedo' }
      },
      guestbook: [
        { author: '지훈', text: 'LP 코너 풀업 실화냐 분위기 미쳤다 🎵', time: '3시간 전' },
        { author: '수진', text: '턱시도 냥이 보러 매일 출석해요!', time: '어제' }
      ]
    },
    {
      id: 'friend_cat',
      owner: '치즈냥이 빵굽는 집',
      avatar: '🥐',
      motto: '고양이와 크루아상이 있는 오후 🐱',
      hearts: 52,
      slots: {
        wall: { level: 5, style: 'cream' },
        window: { level: 3, style: 'rainy' },
        bar: { level: 5, style: 'marble' },
        showcase: { level: 5, style: 'bakery' },
        seating: { level: 4, style: 'rattan' },
        plants: { level: 4, style: 'green' },
        music: { level: 3, style: 'vinyl' },
        mascot: { level: 5, style: 'cheese' }
      },
      guestbook: [
        { author: '하늘', text: '여기 진짜 현실 카페로 차려주세요 🥐', time: '방금 전' },
        { author: '단골손님', text: '비 오는 날 창가 분위기가 최고예요', time: '5시간 전' }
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
   * 8개 공간의 레벨(0~5)과 선택 스타일이 실시간으로 반영되는 카페 인테리어 SVG 생성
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

    // 벽지 패턴 (레벨에 따라 미장 -> 따뜻한 벽 -> 몰딩 -> 벽돌/패널 -> 네온/간접조명)
    const wallBg = wall.level === 0 ? '#E8E0D6' : wallSt.wall;
    const lowerBg = wall.level === 0 ? '#D8CEC2' : wallSt.lower;

    // 1. 벽지 & 조명 레이어
    let wallExtra = '';
    if (wall.level >= 1 && wallSt.id === 'brick') {
      wallExtra += `
        <g opacity="0.22" stroke="#8C4A36" stroke-width="1.4" fill="none">
          <path d="M0 70h800M0 105h800M0 140h800M0 175h800M0 210h800"/>
          <path d="M80 70v35M200 70v35M340 70v35M520 70v35M660 70v35M140 105v35M280 105v35M460 105v35M600 105v35M720 105v35"/>
        </g>`;
    }
    if (wall.level >= 2) {
      // 웨인스코팅 우드 몰딩
      wallExtra += `
        <rect x="0" y="258" width="800" height="8" fill="${wallSt.accent}" opacity="0.55"/>
        <rect x="0" y="266" width="800" height="90" fill="${lowerBg}"/>`;
    }
    if (wall.level >= 2) {
      // 펜던트 조명 1구 (Lv.3 이상이면 3구)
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
      // 카페 메뉴 보드 & 간판
      const safeName = (cafeName || '마음속 작은 카페').slice(0, 12);
      wallExtra += `
        <g transform="translate(470, 92)">
          <rect x="0" y="0" width="160" height="88" rx="8" fill="#3B2B23" stroke="#9B6B43" stroke-width="4"/>
          <text x="80" y="26" text-anchor="middle" fill="#FBE1A8" font-size="12" font-weight="700" font-family="Gowun Batang, serif">${escapeXml(safeName)}</text>
          <line x1="20" y1="36" x2="140" y2="36" stroke="#7A5A46" stroke-width="1"/>
          <text x="20" y="53" fill="#EFE4D6" font-size="9.5">• 아메리카노 ........ 4.5</text>
          <text x="20" y="69" fill="#EFE4D6" font-size="9.5">• 카페라떼 .......... 5.0</text>
          <text x="20" y="81" fill="#F2C879" font-size="9">• 오늘의 크루아상 ... 3.8</text>
        </g>`;
    }
    if (wall.level >= 5) {
      // 감성 스트링 페어리 라이트
      wallExtra += `
        <path d="M20 26 Q200 60 400 32 T780 28" fill="none" stroke="#6E4E37" stroke-width="1.6" opacity="0.7"/>
        ${[70, 140, 210, 285, 360, 440, 520, 600, 680, 745]
          .map((bx, i) => `<circle cx="${bx}" cy="${34 + (i % 2) * 8}" r="4" fill="#FFE68A" opacity="0.95"/>`)
          .join('')}`;
    }

    // 2. 창문 & 바깥 풍경 레이어 (좌측 벽면 x=68..268, y=72..244)
    let windowSvg = '';
    if (win.level === 0) {
      windowSvg = `
        <rect x="95" y="102" width="135" height="110" rx="6" fill="#D5E3EC" stroke="#9C8A78" stroke-width="6"/>
        <line x1="162" y1="102" x2="162" y2="212" stroke="#9C8A78" stroke-width="4"/>
        <line x1="95" y1="157" x2="230" y2="157" stroke="#9C8A78" stroke-width="4"/>`;
    } else {
      const isArch = win.level >= 2;
      const winPath = isArch
        ? 'M78 232 V132 A86 68 0 0 1 250 132 V232 Z'
        : 'M82 95 H246 V228 H82 Z';

      let scenery = '';
      if (winSt.id === 'spring') {
        scenery = `
          <circle cx="115" cy="126" r="24" fill="#F9B8C9" opacity="0.9"/>
          <circle cx="145" cy="112" r="20" fill="#FAD2DD" opacity="0.9"/>
          <circle cx="222" cy="135" r="26" fill="#F8AFC3" opacity="0.88"/>
          <ellipse cx="164" cy="224" rx="100" ry="26" fill="#9BC38D"/>
          ${win.level >= 4 ? '<circle cx="135" cy="158" r="3" fill="#FFF"/><circle cx="195" cy="145" r="3" fill="#FFE1EA"/><circle cx="165" cy="175" r="2.5" fill="#FFF"/>' : ''}`;
      } else if (winSt.id === 'sunset') {
        scenery = `
          <circle cx="164" cy="168" r="28" fill="#FFE196" opacity="0.92"/>
          <rect x="85" y="176" width="38" height="58" fill="#8C5959" opacity="0.72"/>
          <rect x="130" y="186" width="44" height="48" fill="#73484C" opacity="0.72"/>
          <rect x="192" y="170" width="54" height="64" fill="#633D44" opacity="0.72"/>`;
      } else {
        scenery = `
          <ellipse cx="140" cy="125" rx="34" ry="14" fill="#DCE6EE" opacity="0.75"/>
          <ellipse cx="205" cy="136" rx="28" ry="12" fill="#DCE6EE" opacity="0.65"/>
          <g stroke="#EBF4FB" stroke-width="1.6" stroke-linecap="round" opacity="0.75">
            <line x1="110" y1="145" x2="102" y2="170"/>
            <line x1="142" y1="150" x2="134" y2="176"/>
            <line x1="178" y1="142" x2="170" y2="168"/>
            <line x1="214" y1="155" x2="206" y2="180"/>
            <line x1="155" y1="185" x2="147" y2="210"/>
          </g>`;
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
          ${win.level >= 3 ? `<polygon points="75,90 135,90 95,235 65,235" fill="#FFF" opacity="0.18"/>` : ''}
        </g>
        <path d="${winPath}" fill="none" stroke="#7A5236" stroke-width="7"/>
        <line x1="164" y1="${isArch ? 68 : 95}" x2="164" y2="232" stroke="#7A5236" stroke-width="4"/>
        <line x1="78" y1="168" x2="250" y2="168" stroke="#7A5236" stroke-width="4"/>
        <rect x="68" y="229" width="192" height="11" rx="4" fill="#8E603F"/>
        ${win.level >= 3 ? `
          <path d="M72 95 C92 140 84 190 74 232 L64 232 L64 95 Z" fill="#FFF7EB" opacity="0.88"/>
          <path d="M256 95 C236 140 244 190 254 232 L264 232 L264 95 Z" fill="#FFF7EB" opacity="0.88"/>` : ''}
        ${win.level >= 5 ? `<polygon points="88,236 244,236 330,445 140,445" fill="#FFF5C8" opacity="0.14"/>` : ''}`;
    }

    // 3. 음악 & 감성 소품 (중앙 벽 선반 x=290..438, y=120..248)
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
          <!-- LP 턴테이블 -->
          <rect x="312" y="206" width="62" height="22" rx="4" fill="${musicSt.body}" stroke="#4E3524" stroke-width="1.8"/>
          <ellipse cx="338" cy="206" rx="18" ry="4" fill="#2A2626"/>
          <circle cx="338" cy="206" r="5" fill="${musicSt.accent}"/>
          <line x1="364" y1="201" x2="348" y2="206" stroke="#D4C2B0" stroke-width="2"/>` : `
          <rect x="322" y="200" width="44" height="28" rx="5" fill="${musicSt.body}"/>
          <circle cx="337" cy="214" r="7" fill="${musicSt.accent}"/>`}
        <!-- 작은 책들 -->
        <rect x="384" y="202" width="9" height="26" rx="1.5" fill="#C9735B"/>
        <rect x="394" y="206" width="9" height="22" rx="1.5" fill="#6B8E72"/>
        <rect x="404" y="200" width="9" height="28" rx="1.5" fill="#DFB054"/>
        ${music.level >= 3 ? `
          <!-- 상단 LP/액자 선반 -->
          <rect x="304" y="162" width="120" height="7" rx="3" fill="#8E5F3E"/>
          <rect x="314" y="122" width="32" height="40" rx="2" fill="#F6E6CF" stroke="#7A5236" stroke-width="2.5"/>
          <circle cx="330" cy="142" r="9" fill="${musicSt.accent}" opacity="0.8"/>
          <rect x="354" y="128" width="30" height="34" rx="2" fill="#E8F1E8" stroke="#7A5236" stroke-width="2.5"/>
          <path d="M362 152 L369 138 L377 152 Z" fill="#6B8E72"/>
          <rect x="392" y="125" width="26" height="37" rx="2" fill="#3B2F2B"/>
          <circle cx="405" cy="143" r="8" fill="#E09B4B"/>` : ''}
        ${music.level >= 4 ? `
          <!-- 떠다니는 음표 장식 -->
          <text x="336" y="190" fill="${musicSt.accent}" font-size="15" font-weight="700" opacity="0.9">♪</text>
          <text x="362" y="182" fill="#9E663B" font-size="13" font-weight="700" opacity="0.8">♫</text>` : ''}
        ${music.level >= 5 ? `
          <!-- 진공관 앰프 스탠드 -->
          <rect x="318" y="237" width="92" height="58" rx="5" fill="${musicSt.body}" opacity="0.92"/>
          <circle cx="342" cy="266" r="14" fill="#2A2422" stroke="${musicSt.accent}" stroke-width="2"/>
          <circle cx="386" cy="266" r="14" fill="#2A2422" stroke="${musicSt.accent}" stroke-width="2"/>` : ''}`;
    }

    // 4. 커피 바 & 에스프레소 머신 (우측 x=438..768, y=220..368)
    let barSvg = '';
    if (bar.level === 0) {
      barSvg = `
        <rect x="470" y="290" width="240" height="82" rx="6" fill="#C9B7A3" stroke="#8C7B6B" stroke-width="2"/>
        <rect x="462" y="282" width="256" height="12" rx="4" fill="#DFD1C1"/>
        <path d="M560 282 L565 256 H585 L590 282 Z" fill="#7D6B5D"/>`;
    } else {
      barSvg = `
        <!-- 카운터 본체 -->
        <rect x="456" y="286" width="292" height="92" rx="8" fill="${barSt.counter}" stroke="#593B28" stroke-width="2.2"/>
        <!-- 우드 패널 세로선 -->
        <g stroke="#000" stroke-opacity="0.1" stroke-width="2">
          <line x1="495" y1="296" x2="495" y2="372"/>
          <line x1="535" y1="296" x2="535" y2="372"/>
          <line x1="575" y1="296" x2="575" y2="372"/>
          <line x1="615" y1="296" x2="615" y2="372"/>
          <line x1="655" y1="296" x2="655" y2="372"/>
          <line x1="695" y1="296" x2="695" y2="372"/>
        </g>
        <!-- 카운터 상판 -->
        <rect x="448" y="276" width="308" height="14" rx="5" fill="${barSt.top}" stroke="#7A5A43" stroke-width="1.8"/>
        <!-- 에스프레소 머신 / 드립 -->
        ${bar.level === 1 ? `
          <path d="M585 276 L592 246 H616 L622 276 Z" fill="#B57A4B" stroke="#5A3921" stroke-width="2"/>
          <path d="M620 256 C632 256 632 270 620 270" fill="none" stroke="#5A3921" stroke-width="2.5"/>` : `
          <rect x="572" y="222" width="${bar.level >= 3 ? 86 : 64}" height="54" rx="7" fill="${barSt.machine}" stroke="#332218" stroke-width="2.2"/>
          <rect x="582" y="232" width="${bar.level >= 3 ? 66 : 44}" height="14" rx="3" fill="#D9D3CC"/>
          <circle cx="595" cy="239" r="3.5" fill="#E5A93C"/>
          ${bar.level >= 3 ? '<circle cx="628" cy="239" r="3.5" fill="#E5A93C"/>' : ''}
          <rect x="588" y="264" width="16" height="12" rx="2" fill="#FFF8EE"/>
          ${bar.level >= 3 ? '<rect x="620" y="264" width="16" height="12" rx="2" fill="#FFF8EE"/>' : ''}`}
        <!-- 그라인더 & 원두통 (Lv.3+) -->
        ${bar.level >= 3 ? `
          <rect x="668" y="244" width="28" height="32" rx="4" fill="#47362C"/>
          <polygon points="670,244 694,244 689,224 675,224" fill="#8C5B38" opacity="0.88"/>` : ''}
        <!-- 로스터리 캐니스터 & 커피 김 (Lv.4+) -->
        ${bar.level >= 4 ? `
          <rect x="706" y="248" width="18" height="28" rx="4" fill="#D49A56" stroke="#6E461F" stroke-width="1.6"/>
          <rect x="728" y="254" width="16" height="22" rx="4" fill="#6E8E72" stroke="#3D5941" stroke-width="1.6"/>` : ''}
        <!-- 커피 김 애니메이션 -->
        <g stroke="#FFF8EE" stroke-width="2.2" fill="none" stroke-linecap="round">
          <path class="steam-path" d="M596 254 Q592 246 598 238"/>
          <path class="steam-path-2" d="M628 254 Q632 245 626 237"/>
        </g>`;
    }

    // 5. 디저트 진열대 (카운터 좌측 상단 x=456..560, y=214..276)
    let showcaseSvg = '';
    if (show.level === 0) {
      showcaseSvg = `
        <ellipse cx="508" cy="276" rx="26" ry="5" fill="#E5D9CA" stroke="#A69483" stroke-width="1.5"/>`;
    } else {
      showcaseSvg = `
        <rect x="462" y="${show.level >= 3 ? 214 : 236}" width="96" height="${show.level >= 3 ? 62 : 40}" rx="8" fill="#FFFFFF" fill-opacity="0.58" stroke="${showSt.trim}" stroke-width="2.5"/>
        <!-- 하단 트레이: 크루아상 & 머핀 -->
        <ellipse cx="485" cy="264" rx="13" ry="6" fill="#E39B43" stroke="#9A5B1A" stroke-width="1.4"/>
        <ellipse cx="514" cy="264" rx="12" ry="6" fill="#E39B43" stroke="#9A5B1A" stroke-width="1.4"/>
        ${show.level >= 2 ? `
          <!-- 딸기 케이크 -->
          <rect x="530" y="254" width="20" height="14" rx="2" fill="#FFF7EE" stroke="#C98A7A" stroke-width="1.2"/>
          <rect x="530" y="260" width="20" height="3" fill="#F06B82"/>
          <circle cx="540" cy="252" r="3.5" fill="#E63956"/>` : ''}
        ${show.level >= 3 ? `
          <!-- 2단 선반 & 마카롱/도넛 -->
          <line x1="464" y1="244" x2="556" y2="244" stroke="${showSt.trim}" stroke-width="2"/>
          <circle cx="482" cy="234" r="7" fill="#C78CE0"/>
          <circle cx="500" cy="234" r="7" fill="#F4A3B4"/>
          <circle cx="518" cy="234" r="7" fill="#89C292"/>
          <circle cx="538" cy="233" r="8" fill="#6B3D26"/>
          <circle cx="538" cy="233" r="3" fill="#FFF"/>` : ''}
        ${show.level >= 4 ? `
          <!-- 반짝임 & 미니 플래그 -->
          <text x="508" y="208" text-anchor="middle" fill="${showSt.trim}" font-size="11" font-weight="800">✦ BAKERY ✦</text>` : ''}`;
    }

    // 6. 손님 테이블 & 좌석 (좌측 중앙 바닥 x=115..345, y=318..455)
    let seatSvg = '';
    if (seat.level === 0) {
      seatSvg = `
        <ellipse cx="215" cy="402" rx="26" ry="9" fill="#C9A886" stroke="#7E5E42" stroke-width="2"/>
        <line x1="202" y1="410" x2="196" y2="444" stroke="#7E5E42" stroke-width="5" stroke-linecap="round"/>
        <line x1="228" y1="410" x2="234" y2="444" stroke="#7E5E42" stroke-width="5" stroke-linecap="round"/>`;
    } else {
      seatSvg = `
        <!-- 러그 (Lv.3+) -->
        ${seat.level >= 3 ? `<ellipse cx="222" cy="436" rx="112" ry="30" fill="${seatSt.fabric}" opacity="0.35"/>` : ''}
        <!-- 좌측 의자 / 소파 -->
        ${seat.level >= 3 ? `
          <rect x="108" y="346" width="66" height="58" rx="14" fill="${seatSt.fabric}" stroke="${seatSt.wood}" stroke-width="2.5"/>
          <rect x="116" y="382" width="50" height="28" rx="8" fill="#FFF" opacity="0.22"/>
          <line x1="120" y1="404" x2="116" y2="434" stroke="${seatSt.wood}" stroke-width="5" stroke-linecap="round"/>
          <line x1="162" y1="404" x2="166" y2="434" stroke="${seatSt.wood}" stroke-width="5" stroke-linecap="round"/>` : `
          <rect x="128" y="366" width="38" height="36" rx="8" fill="${seatSt.fabric}" stroke="${seatSt.wood}" stroke-width="2.2"/>
          <line x1="136" y1="402" x2="134" y2="432" stroke="${seatSt.wood}" stroke-width="4.5" stroke-linecap="round"/>
          <line x1="158" y1="402" x2="160" y2="432" stroke="${seatSt.wood}" stroke-width="4.5" stroke-linecap="round"/>`}
        <!-- 우측 의자 -->
        <rect x="278" y="366" width="42" height="36" rx="9" fill="${seatSt.fabric}" stroke="${seatSt.wood}" stroke-width="2.2"/>
        <line x1="286" y1="402" x2="284" y2="432" stroke="${seatSt.wood}" stroke-width="4.5" stroke-linecap="round"/>
        <line x1="312" y1="402" x2="314" y2="432" stroke="${seatSt.wood}" stroke-width="4.5" stroke-linecap="round"/>
        <!-- 중앙 원목 테이블 -->
        <ellipse cx="222" cy="378" rx="${seat.level >= 4 ? 54 : 46}" ry="16" fill="${seatSt.wood}" stroke="#5A3921" stroke-width="2.2"/>
        <rect x="216" y="392" width="12" height="44" fill="#6B4428"/>
        <ellipse cx="222" cy="436" rx="26" ry="7" fill="#5A3921"/>
        <!-- 테이블 위 소품 -->
        ${seat.level >= 2 ? `
          <rect x="216" y="362" width="10" height="14" rx="3" fill="#FFF7EB" stroke="#B68B6B" stroke-width="1.4"/>
          <circle cx="221" cy="358" r="5" fill="#F29BB2"/>` : ''}
        ${seat.level >= 4 ? `
          <!-- 커피잔 & 크루아상 -->
          <rect x="192" y="368" width="13" height="10" rx="2.5" fill="#FFFDF8" stroke="#6E4429" stroke-width="1.5"/>
          <ellipse cx="246" cy="374" rx="10" ry="5" fill="#E39B43"/>` : ''}`;
    }

    // 7. 플랜테리어 (좌측 구석 & 천장 행잉 x=18..96, y=280..420)
    let plantSvg = '';
    if (plant.level === 0) {
      plantSvg = `
        <polygon points="44,398 70,398 66,422 48,422" fill="#C78A63"/>
        <circle cx="57" cy="390" r="9" fill="#6F9F6C"/>`;
    } else {
      plantSvg = `
        <!-- 메인 화분 -->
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
          <!-- 천장 행잉 플랜트 -->
          <line x1="726" y1="0" x2="726" y2="66" stroke="#7A5A43" stroke-width="2"/>
          <path d="M706 66 H746 L738 88 H714 Z" fill="${plantSt.pot}" stroke="#6B3F28" stroke-width="1.8"/>
          <path d="M712 72 Q696 104 706 132 M726 72 Q728 110 720 142 M740 72 Q754 102 742 128" fill="none" stroke="${plantSt.leaf1}" stroke-width="4.5" stroke-linecap="round"/>` : ''}
        ${plant.level >= 4 ? `
          <!-- 꽃 포인트 / 추가 화분 -->
          <circle cx="48" cy="292" r="5" fill="#FFF3B8"/>
          <circle cx="67" cy="304" r="5" fill="#FFD1DC"/>
          <circle cx="56" cy="322" r="4.5" fill="#FFF3B8"/>` : ''}`;
    }

    // 8. 카페 마스코트 고양이 (우측 하단 방석 x=555..700, y=388..475)
    let mascotSvg = '';
    if (mascot.level === 0) {
      mascotSvg = `
        <ellipse cx="628" cy="444" rx="40" ry="15" fill="#DFC7B0" stroke="#A68B73" stroke-width="2" stroke-dasharray="5 4"/>
        <text x="628" y="448" text-anchor="middle" fill="#8C735D" font-size="11" font-weight="700">마스코트 자리</text>`;
    } else {
      mascotSvg = `
        <!-- 방석 -->
        <ellipse cx="628" cy="446" rx="48" ry="18" fill="${mascotSt.cushion}" stroke="#6E3D31" stroke-width="2"/>
        <ellipse cx="628" cy="442" rx="38" ry="12" fill="#FFF" opacity="0.18"/>
        <!-- 메인 고양이 -->
        <g class="npc-bob">
          <ellipse cx="626" cy="434" rx="25" ry="17" fill="${mascotSt.fur}" stroke="#4E3524" stroke-width="2"/>
          <!-- 꼬리 -->
          <path d="M650 436 Q674 426 668 410" fill="none" stroke="${mascotSt.fur}" stroke-width="7" stroke-linecap="round"/>
          <!-- 얼굴 -->
          <circle cx="614" cy="414" r="16" fill="${mascotSt.fur}" stroke="#4E3524" stroke-width="2"/>
          <!-- 귀 -->
          <polygon points="600,404 603,390 612,399" fill="${mascotSt.fur}" stroke="#4E3524" stroke-width="1.8"/>
          <polygon points="618,399 627,390 629,404" fill="${mascotSt.fur}" stroke="#4E3524" stroke-width="1.8"/>
          <!-- 눈 & 코 -->
          <path d="M606 414 Q609 411 612 414" fill="none" stroke="#3B2418" stroke-width="2" stroke-linecap="round"/>
          <path d="M617 414 Q620 411 623 414" fill="none" stroke="#3B2418" stroke-width="2" stroke-linecap="round"/>
          <circle cx="614.5" cy="418" r="2" fill="#E07B8B"/>
          ${mascot.level >= 2 ? `
            <!-- 귀여운 리본 -->
            <polygon points="606,427 615,431 606,435" fill="#E85D75"/>
            <polygon points="624,427 615,431 624,435" fill="#E85D75"/>
            <circle cx="615" cy="431" r="2.6" fill="#FFD166"/>` : ''}
        </g>
        ${mascot.level >= 4 ? `
          <!-- 단짝 아기 고양이 -->
          <g transform="translate(237, 130) scale(0.72)">
            <ellipse cx="626" cy="434" rx="24" ry="16" fill="#FFF4E4" stroke="#4E3524" stroke-width="2"/>
            <circle cx="614" cy="414" r="15" fill="#FFF4E4" stroke="#4E3524" stroke-width="2"/>
            <polygon points="600,404 603,390 612,399" fill="#E89E4A" stroke="#4E3524" stroke-width="1.8"/>
            <polygon points="618,399 627,390 629,404" fill="#4E3524" stroke="#4E3524" stroke-width="1.8"/>
            <circle cx="609" cy="414" r="2" fill="#3B2418"/>
            <circle cx="619" cy="414" r="2" fill="#3B2418"/>
          </g>` : ''}`;
    }

    // 9. 카페 매력도에 따라 자연스럽게 찾아오는 귀여운 단골 손님 NPC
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
      <svg viewBox="0 0 800 500" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="나만의 작은 카페 공간">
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

        <!-- 벽면 (클릭 시 벽지/조명 선택) -->
        <g class="${spotCls('wall')}" ${spotAttr('wall')}>
          <rect x="0" y="0" width="800" height="352" fill="${wallBg}"/>
          ${wallExtra}
        </g>

        <!-- 바닥 원목 마루 -->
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

        <!-- 창문 -->
        <g class="${spotCls('window')}" ${spotAttr('window')}>
          ${windowSvg}
        </g>

        <!-- 음악 & 소품 -->
        <g class="${spotCls('music')}" ${spotAttr('music')}>
          ${musicSvg}
        </g>

        <!-- 커피 바 -->
        <g class="${spotCls('bar')}" ${spotAttr('bar')}>
          ${barSvg}
        </g>

        <!-- 디저트 쇼케이스 -->
        <g class="${spotCls('showcase')}" ${spotAttr('showcase')}>
          ${showcaseSvg}
        </g>

        <!-- 손님 NPC (자연스러운 배경 생활감) -->
        ${guestsSvg}

        <!-- 손님 테이블석 -->
        <g class="${spotCls('seating')}" ${spotAttr('seating')}>
          ${seatSvg}
        </g>

        <!-- 플랜테리어 -->
        <g class="${spotCls('plants')}" ${spotAttr('plants')}>
          ${plantSvg}
        </g>

        <!-- 카페 마스코트 -->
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
