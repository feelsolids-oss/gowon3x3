// ============================================================================
// 커피브루 키우기 — 10평형 스페셜티 카페 2D 일러스트 & 실시간 손님 오버레이 렌더러
// - 따뜻한 우드 & 아이보리 톤
// - CAFE_ITEMS[i].imageUrl 이 설정되면 SVG 대신 PNG 이미지를 즉시 표시
// ============================================================================

(function (global) {
  'use strict';

  // 10평형 매장 내 최대 6개 좌석 좌표 (뷰포트 % 기준 — SVG 테이블/바 스툴과 정확히 일치)
  const SEAT_POSITIONS = [
    { id: 0, x: 22, y: 74, minLevel: 1, label: '원목 테이블 좌' },
    { id: 1, x: 38, y: 74, minLevel: 1, label: '원목 테이블 우' },
    { id: 2, x: 16, y: 54, minLevel: 2, label: '마이산 창가석' },
    { id: 3, x: 54, y: 78, minLevel: 3, label: '중앙 브런치석' },
    { id: 4, x: 30, y: 56, minLevel: 4, label: '라탄 소파석' },
    { id: 5, x: 68, y: 77, minLevel: 5, label: '스페셜티 바석' }
  ];

  // 전 세대 친근한 손님 외형 팔레트 (학생, 직장인, 어르신, 여행객 등)
  const GUEST_LOOKS = [
    { name: '대학생 손님', hair: '#4A3428', shirt: '#D9866A', skin: '#FCE0C8', emoji: '😊' },
    { name: '마이산 여행객', hair: '#2F2C33', shirt: '#5F8C6D', skin: '#F9D9BE', emoji: '⛰️' },
    { name: '동네 어르신', hair: '#B8B4B0', shirt: '#7A8BA8', skin: '#F7D7BC', emoji: '🥰' },
    { name: '진안 단골', hair: '#5E3D28', shirt: '#DFAB55', skin: '#FCE3CC', emoji: '✨' },
    { name: '브런치 손님', hair: '#3B2820', shirt: '#C97284', skin: '#FBE0CA', emoji: '💛' },
    { name: '커피 애호가', hair: '#4B3A32', shirt: '#6C8496', skin: '#F9D8BD', emoji: '☕' }
  ];

  function renderOptionalPng(item, x, y, w, h) {
    if (!item || !item.imageUrl) return null;
    return `<image href="${item.imageUrl}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>`;
  }

  /**
   * 10평형 스페셜티 카페 정면 단면 2D 일러스트 SVG 생성
   */
  function renderCafeBackdrop(ownedLevels) {
    const { ITEM_MAP } = global.CoffeeBrewData;
    const lv = (id) => ownedLevels[id] || 0;

    const barLv = Math.max(1, lv('coffee_bar'));
    const brunchLv = lv('brunch_showcase');
    const seatLv = Math.max(1, lv('seating_set'));

    const hasPlant = lv('prop_plant') > 0;
    const hasFrame = lv('prop_maisan_frame') > 0;
    const hasSign = lv('prop_sign') > 0;
    const hasLight = lv('prop_lighting') > 0;
    const hasLp = lv('prop_lp_shelf') > 0;

    // 1. 조명 (prop_lighting)
    let lightingSvg = '';
    if (hasLight) {
      lightingSvg =
        renderOptionalPng(ITEM_MAP.prop_lighting, 60, 0, 680, 120) ||
        `<g>
          <path d="M24 22 Q200 54 400 28 T776 24" fill="none" stroke="#6E4E37" stroke-width="1.6" opacity="0.65"/>
          ${[80, 160, 240, 320, 400, 480, 560, 640, 720]
            .map((bx, i) => `<circle cx="${bx}" cy="${29 + (i % 2) * 8}" r="4.2" fill="#FFE68A" opacity="0.95"/>`)
            .join('')}
          ${[210, 440, 640]
            .map(
              (lx) => `
            <line x1="${lx}" y1="0" x2="${lx}" y2="56" stroke="#4D3729" stroke-width="2.4"/>
            <path d="M${lx - 20} 74 C${lx - 16} 56, ${lx + 16} 56, ${lx + 20} 74 Z" fill="#C47C43" stroke="#4D3729" stroke-width="2"/>
            <ellipse cx="${lx}" cy="75" rx="9" ry="3.5" fill="#FFF3BD"/>
            <polygon points="${lx - 16},76 ${lx + 16},76 ${lx + 64},225 ${lx - 64},225" fill="url(#cbLampGlow)" opacity="0.34"/>`
            )
            .join('')}
        </g>`;
    } else {
      lightingSvg = `
        <line x1="400" y1="0" x2="400" y2="52" stroke="#5E4636" stroke-width="2.2"/>
        <path d="M382 68 C386 52, 414 52, 418 68 Z" fill="#D4B596" stroke="#5E4636" stroke-width="2"/>
        <ellipse cx="400" cy="69" rx="8" ry="3" fill="#FFF4C7"/>`;
    }

    // 2. 마이산 수채화 액자 (prop_maisan_frame)
    let frameSvg = '';
    if (hasFrame) {
      frameSvg =
        renderOptionalPng(ITEM_MAP.prop_maisan_frame, 290, 92, 118, 86) ||
        `<g transform="translate(294, 94)">
          <rect x="0" y="0" width="112" height="80" rx="5" fill="#FBF7F0" stroke="#7A5033" stroke-width="5"/>
          <rect x="7" y="7" width="98" height="66" fill="#DCEFF9"/>
          <circle cx="84" cy="22" r="7" fill="#FFE082"/>
          <path d="M12 68 L38 25 Q43 19 48 25 L62 68 Z" fill="#5D8C67"/>
          <path d="M46 68 L68 29 Q73 23 78 29 L98 68 Z" fill="#497652"/>
          <path d="M7 64 Q55 54 105 64 L105 73 H7 Z" fill="#8BB87E"/>
          <text x="56" y="70" text-anchor="middle" fill="#FFFDF9" font-size="7.5" font-weight="700">MAISAN · JINAN</text>
        </g>`;
    }

    // 3. LP 턴테이블 & 마이산 돌탑 선반 (prop_lp_shelf)
    let lpSvg = '';
    if (hasLp) {
      lpSvg =
        renderOptionalPng(ITEM_MAP.prop_lp_shelf, 286, 186, 130, 62) ||
        `<g transform="translate(288, 190)">
          <rect x="0" y="34" width="124" height="8" rx="3" fill="#8C5B38"/>
          <!-- LP 플레이어 -->
          <rect x="8" y="13" width="54" height="21" rx="4" fill="#6F4730" stroke="#3E2618" stroke-width="1.6"/>
          <ellipse cx="30" cy="13" rx="15" ry="3.5" fill="#272426"/>
          <circle cx="30" cy="13" r="4" fill="#E5AE44"/>
          <line x1="54" y1="8" x2="39" y2="13" stroke="#E0CBB4" stroke-width="1.8"/>
          <!-- 마이산 미니 돌탑 -->
          <g transform="translate(70, 5)">
            <rect x="0" y="23" width="20" height="6" rx="3" fill="#8E8176"/>
            <rect x="2.5" y="17" width="15" height="6" rx="3" fill="#A3968B"/>
            <rect x="5" y="11" width="10" height="6" rx="3" fill="#8E8176"/>
            <circle cx="10" cy="8" r="3.2" fill="#ABA095"/>
          </g>
          <!-- 작은 진안 책자 -->
          <rect x="96" y="10" width="8" height="24" rx="1.5" fill="#C9563A"/>
          <rect x="105" y="14" width="8" height="20" rx="1.5" fill="#5D8766"/>
          <text x="30" y="4" fill="#B96E38" font-size="13" font-weight="700">♪</text>
        </g>`;
    }

    // 4. 커피브루 우드 간판 & 메뉴판 (prop_sign)
    let signSvg = '';
    if (hasSign) {
      signSvg =
        renderOptionalPng(ITEM_MAP.prop_sign, 468, 84, 210, 96) ||
        `<g transform="translate(476, 86)">
          <rect x="0" y="0" width="194" height="92" rx="9" fill="#37261E" stroke="#A66D3F" stroke-width="4.5"/>
          <text x="97" y="26" text-anchor="middle" fill="#FCE2A6" font-size="13.5" font-weight="800" letter-spacing="1.2">COFFEE BREW</text>
          <text x="97" y="40" text-anchor="middle" fill="#C9A886" font-size="8.5" font-weight="600">JINAN SPECIALTY ROASTERY</text>
          <line x1="18" y1="47" x2="176" y2="47" stroke="#6E4E3B" stroke-width="1"/>
          <text x="20" y="63" fill="#F6EBDD" font-size="9.5">• 아메리카노 / 카페라떼</text>
          <text x="20" y="79" fill="#F2C879" font-size="9.5">• 진안 브런치 샌드위치 · 샐러드</text>
        </g>`;
    } else {
      signSvg = `
        <g transform="translate(514, 108)">
          <rect x="0" y="0" width="120" height="44" rx="7" fill="#F5EBDC" stroke="#B68F6B" stroke-width="2.5"/>
          <text x="60" y="27" text-anchor="middle" fill="#63422D" font-size="12" font-weight="800">COFFEE BREW</text>
        </g>`;
    }

    // 5. 커피머신 & 브루잉 바 (coffee_bar Lv.1~5)
    const barSvg =
      renderOptionalPng(ITEM_MAP.coffee_bar, 438, 206, 336, 178) ||
      `<g>
        <!-- 카운터 본체 (따뜻한 우드 + 아이보리 대리석 상판) -->
        <rect x="448" y="276" width="312" height="96" rx="9" fill="${barLv >= 4 ? '#7E5134' : '#B98352'}" stroke="#543622" stroke-width="2.2"/>
        <g stroke="#000" stroke-opacity="0.1" stroke-width="2">
          <line x1="488" y1="286" x2="488" y2="366"/>
          <line x1="528" y1="286" x2="528" y2="366"/>
          <line x1="568" y1="286" x2="568" y2="366"/>
          <line x1="608" y1="286" x2="608" y2="366"/>
          <line x1="648" y1="286" x2="648" y2="366"/>
          <line x1="688" y1="286" x2="688" y2="366"/>
          <line x1="728" y1="286" x2="728" y2="366"/>
        </g>
        <rect x="440" y="266" width="328" height="14" rx="5" fill="#FFF9F0" stroke="#855D3F" stroke-width="2"/>

        <!-- 바리스타 캐릭터 (바 뒤에서 커피 제조) -->
        <g class="barista-bob" transform="translate(652, 198)">
          <circle cx="20" cy="20" r="14" fill="#FCE0C8" stroke="#5A3A28" stroke-width="2"/>
          <path d="M6 19 C8 5 32 5 34 19 Z" fill="#3D2A20"/>
          <circle cx="15" cy="21" r="1.7" fill="#2D1B12"/>
          <circle cx="25" cy="21" r="1.7" fill="#2D1B12"/>
          <path d="M17 26 Q20 28.5 23 26" fill="none" stroke="#8C4A3B" stroke-width="1.6" stroke-linecap="round"/>
          <!-- 앞치마 -->
          <path d="M5 68 V42 C5 34 35 34 35 42 V68 Z" fill="#4E6E58" stroke="#2D4535" stroke-width="2"/>
          <rect x="13" y="47" width="14" height="12" rx="2" fill="#FFF8EE" opacity="0.25"/>
        </g>

        <!-- 커피 머신 단계별 진화 -->
        ${barLv === 1 ? `
          <path d="M582 266 L589 236 H613 L620 266 Z" fill="#B57A4B" stroke="#5A3921" stroke-width="2"/>
          <path d="M618 246 C629 246 629 260 618 260" fill="none" stroke="#5A3921" stroke-width="2.5"/>` : `
          <rect x="568" y="212" width="${barLv >= 3 ? 84 : 62}" height="54" rx="7" fill="${barLv >= 5 ? '#3C474F' : '#634332'}" stroke="#2C1D15" stroke-width="2.2"/>
          <rect x="578" y="222" width="${barLv >= 3 ? 64 : 42}" height="14" rx="3" fill="#E6DFD6"/>
          <circle cx="591" cy="229" r="3.4" fill="#E5A93C"/>
          ${barLv >= 3 ? '<circle cx="624" cy="229" r="3.4" fill="#E5A93C"/>' : ''}
          <rect x="584" y="254" width="15" height="12" rx="2" fill="#FFF9F0"/>
          ${barLv >= 3 ? '<rect x="615" y="254" width="15" height="12" rx="2" fill="#FFF9F0"/>' : ''}`}

        ${barLv >= 3 ? `
          <!-- 원두 그라인더 -->
          <rect x="698" y="236" width="26" height="30" rx="4" fill="#423228"/>
          <polygon points="700,236 722,236 717,218 705,218" fill="#8C5B38" opacity="0.9"/>` : ''}
        ${barLv >= 4 ? `
          <!-- 진안 스페셜티 원두 캐니스터 -->
          <rect x="730" y="242" width="15" height="24" rx="3.5" fill="#C9563A" stroke="#6E2818" stroke-width="1.5"/>
          <rect x="748" y="246" width="14" height="20" rx="3.5" fill="#5D8766" stroke="#35523C" stroke-width="1.5"/>` : ''}

        <!-- 커피 김 애니메이션 -->
        <g stroke="#FFF8EE" stroke-width="2.2" fill="none" stroke-linecap="round">
          <path class="steam-path" d="M592 246 Q588 238 594 230"/>
          <path class="steam-path-2" d="M622 246 Q626 238 620 230"/>
        </g>
      </g>`;

    // 6. 샌드위치·샐러드 쇼케이스 (brunch_showcase Lv.0~5)
    let brunchSvg = '';
    if (brunchLv === 0) {
      brunchSvg = `<ellipse cx="504" cy="266" rx="28" ry="5" fill="#E5D7C6" stroke="#AA9784" stroke-width="1.4"/>`;
    } else {
      brunchSvg =
        renderOptionalPng(ITEM_MAP.brunch_showcase, 452, 200, 108, 70) ||
        `<g>
          <rect x="454" y="${brunchLv >= 4 ? 204 : 226}" width="102" height="${brunchLv >= 4 ? 62 : 40}" rx="8" fill="#FFFFFF" fill-opacity="0.62" stroke="#9C6B3E" stroke-width="2.4"/>
          <!-- 크루아상 -->
          <ellipse cx="476" cy="254" rx="12" ry="6" fill="#E59A3E" stroke="#995814" stroke-width="1.4"/>
          <!-- 샌드위치 (Lv.2+) -->
          ${brunchLv >= 2 ? `
            <polygon points="496,258 508,242 520,258" fill="#F2C88B" stroke="#9E6A2E" stroke-width="1.4"/>
            <line x1="498" y1="258" x2="518" y2="258" stroke="#5EA352" stroke-width="3"/>` : ''}
          <!-- 샐러드 볼 (Lv.3+) -->
          ${brunchLv >= 3 ? `
            <circle cx="536" cy="249" r="7" fill="#6BB861"/>
            <circle cx="533" cy="248" r="2.2" fill="#EB4B55"/>
            <path d="M526 252h20c-1 6-5 9-10 9s-9-3-10-9z" fill="#FFF8EE" stroke="#9E7B58" stroke-width="1.4"/>` : ''}
          <!-- 2단 진열 선반 (Lv.4+) -->
          ${brunchLv >= 4 ? `
            <line x1="456" y1="234" x2="554" y2="234" stroke="#9C6B3E" stroke-width="2"/>
            <ellipse cx="478" cy="224" rx="10" ry="5" fill="#E59A3E"/>
            <circle cx="504" cy="224" r="6.5" fill="#F9B5C8"/>
            <circle cx="524" cy="224" r="6.5" fill="#FFE082"/>
            <circle cx="542" cy="224" r="6" fill="#6BB861"/>` : ''}
          ${brunchLv >= 5 ? `
            <text x="505" y="198" text-anchor="middle" fill="#8C5426" font-size="9.5" font-weight="800">✦ BRUNCH & SALAD ✦</text>` : ''}
        </g>`;
    }

    // 7. 테이블 & 의자 세트 (seating_set Lv.1~5 — 최대 6석)
    const seatSvg =
      renderOptionalPng(ITEM_MAP.seating_set, 80, 290, 560, 190) ||
      `<g>
        <!-- 바닥 따뜻한 원형 러그 (Lv.3+) -->
        ${seatLv >= 3 ? `<ellipse cx="265" cy="405" rx="145" ry="38" fill="#E8D3B8" opacity="0.48"/>` : ''}

        <!-- 좌석 0 & 1: 기본 2인 원목 테이블 (Lv.1+) -->
        <g>
          <rect x="148" y="366" width="38" height="34" rx="8" fill="#EAD4B8" stroke="#8C5B34" stroke-width="2"/>
          <line x1="156" y1="400" x2="154" y2="426" stroke="#8C5B34" stroke-width="4" stroke-linecap="round"/>
          <line x1="178" y1="400" x2="180" y2="426" stroke="#8C5B34" stroke-width="4" stroke-linecap="round"/>

          <rect x="284" y="366" width="38" height="34" rx="8" fill="#EAD4B8" stroke="#8C5B34" stroke-width="2"/>
          <line x1="292" y1="400" x2="290" y2="426" stroke="#8C5B34" stroke-width="4" stroke-linecap="round"/>
          <line x1="314" y1="400" x2="316" y2="426" stroke="#8C5B34" stroke-width="4" stroke-linecap="round"/>

          <ellipse cx="235" cy="378" rx="44" ry="15" fill="#B9824E" stroke="#633D1F" stroke-width="2.2"/>
          <rect x="230" y="392" width="10" height="38" fill="#704728"/>
          <ellipse cx="235" cy="430" rx="22" ry="6" fill="#59371E"/>
        </g>

        <!-- 좌석 2: 마이산 창가 바 테이블 & 스툴 (Lv.2+) -->
        ${seatLv >= 2 ? `
          <rect x="82" y="256" width="166" height="10" rx="4" fill="#A67042" stroke="#613D1F" stroke-width="1.8"/>
          <ellipse cx="128" cy="306" rx="18" ry="6.5" fill="#DFC09C" stroke="#7A4E2D" stroke-width="2"/>
          <line x1="120" y1="312" x2="116" y2="342" stroke="#7A4E2D" stroke-width="3.6" stroke-linecap="round"/>
          <line x1="136" y1="312" x2="140" y2="342" stroke="#7A4E2D" stroke-width="3.6" stroke-linecap="round"/>` : ''}

        <!-- 좌석 3: 중앙 브런치 보조 테이블 (Lv.3+) -->
        ${seatLv >= 3 ? `
          <rect x="412" y="388" width="40" height="32" rx="8" fill="#8EA684" stroke="#4D6646" stroke-width="2"/>
          <ellipse cx="478" cy="404" rx="34" ry="12" fill="#C48E5B" stroke="#633D1F" stroke-width="2"/>
          <rect x="474" y="416" width="8" height="30" fill="#704728"/>` : ''}

        <!-- 좌석 4: 라탄 소파석 (Lv.4+) -->
        ${seatLv >= 4 ? `
          <rect x="206" y="286" width="66" height="46" rx="13" fill="#D98B72" stroke="#7A4232" stroke-width="2.2"/>
          <rect x="214" y="314" width="50" height="18" rx="6" fill="#FFF" opacity="0.22"/>` : ''}

        <!-- 좌석 5: 바 앞 스페셜티 스툴 (Lv.5+) -->
        ${seatLv >= 5 ? `
          <ellipse cx="546" cy="402" rx="20" ry="7" fill="#E8C9A2" stroke="#7A4E2D" stroke-width="2"/>
          <line x1="538" y1="408" x2="534" y2="442" stroke="#7A4E2D" stroke-width="4" stroke-linecap="round"/>
          <line x1="554" y1="408" x2="558" y2="442" stroke="#7A4E2D" stroke-width="4" stroke-linecap="round"/>` : ''}
      </g>`;

    // 8. 화분 소품 (prop_plant)
    let plantSvg = '';
    if (hasPlant) {
      plantSvg =
        renderOptionalPng(ITEM_MAP.prop_plant, 16, 260, 86, 175) ||
        `<g>
          <polygon points="28,376 74,376 67,424 35,424" fill="#C77952" stroke="#6B3F28" stroke-width="2"/>
          <rect x="24" y="368" width="54" height="10" rx="4" fill="#C77952" stroke="#6B3F28" stroke-width="2"/>
          <ellipse cx="51" cy="340" rx="24" ry="26" fill="#4D8757"/>
          <ellipse cx="36" cy="350" rx="16" ry="18" fill="#74B074"/>
          <ellipse cx="66" cy="348" rx="16" ry="18" fill="#74B074"/>
          <path d="M51 366 V296" stroke="#5D422C" stroke-width="3.6" stroke-linecap="round"/>
          <circle cx="51" cy="296" r="22" fill="#4D8757"/>
          <!-- 우측 천장 행잉 아이비 -->
          <line x1="744" y1="0" x2="744" y2="62" stroke="#7A5A43" stroke-width="2"/>
          <path d="M726 62 H762 L755 82 H733 Z" fill="#C77952" stroke="#6B3F28" stroke-width="1.8"/>
          <path d="M732 68 Q718 98 726 126 M744 68 Q746 106 738 136 M756 68 Q768 96 758 122" fill="none" stroke="#538C5C" stroke-width="4.2" stroke-linecap="round"/>
        </g>`;
    }

    return `
      <svg viewBox="0 0 800 470" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="커피브루 10평형 스페셜티 카페 매장">
        <defs>
          <radialGradient id="cbLampGlow" cx="50%" cy="0%" r="100%">
            <stop offset="0%" stop-color="#FFEBA1" stop-opacity="0.9"/>
            <stop offset="100%" stop-color="#FFEBA1" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="cbFloor" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#DBB994"/>
            <stop offset="100%" stop-color="#C59C70"/>
          </linearGradient>
          <linearGradient id="cbMaisanSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#BCE2F7"/>
            <stop offset="100%" stop-color="#FFF5E6"/>
          </linearGradient>
          <clipPath id="cbWinClip">
            <path d="M84 226 V126 A82 62 0 0 1 248 126 V226 Z"/>
          </clipPath>
        </defs>

        <!-- 따뜻한 아이보리 벽면 & 우드 하부 몰딩 -->
        <rect x="0" y="0" width="800" height="332" fill="#FAF2E6"/>
        <rect x="0" y="246" width="800" height="8" fill="#C79F78" opacity="0.6"/>
        <rect x="0" y="254" width="800" height="78" fill="#EBDAC4"/>

        <!-- 우드 마루 바닥 -->
        <rect x="0" y="332" width="800" height="138" fill="url(#cbFloor)"/>
        <g stroke="#9E734B" stroke-opacity="0.26" stroke-width="1.5">
          <line x1="0" y1="364" x2="800" y2="364"/>
          <line x1="0" y1="398" x2="800" y2="398"/>
          <line x1="0" y1="434" x2="800" y2="434"/>
          <line x1="140" y1="332" x2="140" y2="364"/>
          <line x1="390" y1="332" x2="390" y2="364"/>
          <line x1="620" y1="332" x2="620" y2="364"/>
          <line x1="250" y1="364" x2="250" y2="398"/>
          <line x1="510" y1="364" x2="510" y2="398"/>
        </g>

        <!-- 진안 마이산이 내다보이는 아치형 창문 -->
        <path d="M84 226 V126 A82 62 0 0 1 248 126 V226 Z" fill="url(#cbMaisanSky)"/>
        <g clip-path="url(#cbWinClip)">
          <circle cx="212" cy="106" r="13" fill="#FFE694"/>
          <path d="M90 220 L134 128 Q141 116 148 128 L174 220 Z" fill="#5D8A66"/>
          <path d="M146 220 L186 134 Q193 122 200 134 L240 220 Z" fill="#497553"/>
          <ellipse cx="166" cy="222" rx="96" ry="22" fill="#8AB87C"/>
          <circle cx="104" cy="186" r="19" fill="#F9B8CA" opacity="0.9"/>
          <circle cx="226" cy="186" r="20" fill="#FAD2DE" opacity="0.9"/>
          <polygon points="84,96 138,96 102,226 74,226" fill="#FFF" opacity="0.16"/>
        </g>
        <path d="M84 226 V126 A82 62 0 0 1 248 126 V226 Z" fill="none" stroke="#855A3B" stroke-width="7"/>
        <line x1="166" y1="68" x2="166" y2="226" stroke="#855A3B" stroke-width="3.4"/>
        <line x1="84" y1="164" x2="248" y2="164" stroke="#855A3B" stroke-width="3.4"/>
        <rect x="74" y="223" width="184" height="10" rx="4" fill="#966845"/>

        <!-- 인테리어 소품 & 설비 레이어 -->
        ${lightingSvg}
        ${frameSvg}
        ${lpSvg}
        ${signSvg}
        ${barSvg}
        ${brunchSvg}
        ${seatSvg}
        ${plantSvg}
      </svg>`;
  }

  /**
   * 실시간 손님 캐릭터 HTML 생성 (주문 말풍선 + 자동 서빙 프로그레스 포함)
   */
  function renderGuestNode(guest) {
    const seat = SEAT_POSITIONS[guest.seatId];
    const look = GUEST_LOOKS[guest.lookIdx % GUEST_LOOKS.length];
    const isServed = guest.status === 'served';

    return `
      <div class="guest-actor ${isServed ? 'is-served' : 'is-ordering'}" data-guest-uid="${guest.uid}" style="left:${seat.x}%; top:${seat.y}%;">
        <div class="order-bubble ${isServed ? 'served-bubble' : ''}">
          <span class="order-ico">${isServed ? '💛' : guest.orderIcon}</span>
          <span class="order-txt">${isServed ? guest.happyText : guest.orderName}</span>
          ${!isServed ? `<span class="brew-mini-bar"><i style="width:${Math.round(guest.progress * 100)}%"></i></span>` : ''}
        </div>
        <svg viewBox="0 0 54 62" class="guest-svg" aria-hidden="true">
          <ellipse cx="27" cy="57" rx="14" ry="4" fill="#3B2418" opacity="0.18"/>
          <path d="M11 55 C11 38 43 38 43 55 Z" fill="${look.shirt}" stroke="#4E3426" stroke-width="2"/>
          <circle cx="27" cy="23" r="14" fill="${look.skin}" stroke="#4E3426" stroke-width="2"/>
          <path d="M13 21 C15 7 39 7 41 21 C36 16 18 16 13 21 Z" fill="${look.hair}"/>
          <circle cx="22" cy="24" r="1.8" fill="#2E1C13"/>
          <circle cx="32" cy="24" r="1.8" fill="#2E1C13"/>
          <path d="M24 29 Q27 32 30 29" fill="none" stroke="#8C4A3B" stroke-width="1.8" stroke-linecap="round"/>
        </svg>
      </div>`;
  }

  global.CafeScene = {
    SEAT_POSITIONS,
    GUEST_LOOKS,
    renderCafeBackdrop,
    renderGuestNode
  };
})(window);
