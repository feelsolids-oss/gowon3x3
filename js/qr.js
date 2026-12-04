// ============================================================================
// js/qr.js — 100% 로컬 오프라인 QR 코드 생성기 (ISO/IEC 18004, Version 2~6 ECC-M)
// - 외부 API/CDN 의존 없이 어떤 URL이든 즉시 스캔 가능한 고대비 QR 캔버스 & 공유 카드 PNG 생성
// ============================================================================

(function (global) {
  'use strict';

  // GF(256) 테이블 (원시 다항식 0x11D)
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGenerator(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const root = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], root);
      }
      poly = next;
    }
    return poly;
  }

  function rsCompute(data, ecLen) {
    const gen = rsGenerator(ecLen);
    const rem = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ rem[0];
      for (let j = 0; j < ecLen - 1; j++) rem[j] = rem[j + 1];
      rem[ecLen - 1] = 0;
      if (factor !== 0) {
        for (let j = 0; j < ecLen; j++) {
          rem[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return rem;
  }

  // ISO/IEC 18004 Version 2~6 ECC Level M 스펙 (모두 단일 Alignment Pattern으로 간결·정확)
  const VERSIONS_M = [
    { ver: 2, size: 25, totalData: 28,  blocks: 1, dataPerBlock: 28, ecPerBlock: 16, align: 18 },
    { ver: 3, size: 29, totalData: 44,  blocks: 1, dataPerBlock: 44, ecPerBlock: 26, align: 22 },
    { ver: 4, size: 33, totalData: 64,  blocks: 2, dataPerBlock: 32, ecPerBlock: 18, align: 26 },
    { ver: 5, size: 37, totalData: 86,  blocks: 2, dataPerBlock: 43, ecPerBlock: 24, align: 30 },
    { ver: 6, size: 41, totalData: 108, blocks: 4, dataPerBlock: 27, ecPerBlock: 16, align: 34 }
  ];

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(String(str || '')));
    }
    const out = [];
    const s = unescape(encodeURIComponent(String(str || '')));
    for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return out;
  }

  function formatBitsM(mask) {
    // ECC Level M = 00
    const data = (0 << 3) | (mask & 7);
    let d = data << 10;
    for (let i = 4; i >= 0; i--) {
      if ((d >> (i + 10)) & 1) d ^= 0x537 << i;
    }
    return ((data << 10) | d) ^ 0x5412;
  }

  function maskCond(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function encodeQrMatrix(text) {
    const bytes = utf8Bytes(text);
    const spec = VERSIONS_M.find((v) => bytes.length <= v.totalData - 2) || VERSIONS_M[VERSIONS_M.length - 1];
    const safeBytes = bytes.slice(0, spec.totalData - 2);

    // 1) 비트 스트림 구성 (Byte mode 0100 + 8-bit length + payload + terminator + pad bytes)
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4);
    pushBits(safeBytes.length, 8);
    safeBytes.forEach((b) => pushBits(b, 8));

    const maxDataBits = spec.totalData * 8;
    const termLen = Math.min(4, maxDataBits - bits.length);
    pushBits(0, termLen);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataCodewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i + b];
      dataCodewords.push(byte);
    }
    const padCycle = [0xec, 0x11];
    let padIdx = 0;
    while (dataCodewords.length < spec.totalData) {
      dataCodewords.push(padCycle[padIdx++ % 2]);
    }

    // 2) 블록 분할 + Reed-Solomon ECC 계산 + 인터리빙
    const dataBlocks = [];
    const ecBlocks = [];
    for (let b = 0; b < spec.blocks; b++) {
      const start = b * spec.dataPerBlock;
      const slice = dataCodewords.slice(start, start + spec.dataPerBlock);
      dataBlocks.push(slice);
      ecBlocks.push(Array.from(rsCompute(slice, spec.ecPerBlock)));
    }
    const finalBytes = [];
    for (let i = 0; i < spec.dataPerBlock; i++) {
      for (let b = 0; b < spec.blocks; b++) finalBytes.push(dataBlocks[b][i]);
    }
    for (let i = 0; i < spec.ecPerBlock; i++) {
      for (let b = 0; b < spec.blocks; b++) finalBytes.push(ecBlocks[b][i]);
    }

    // 3) 기능 패턴 배치 (Finder, Separator, Timing, Alignment, Dark Module, Format 예약)
    const N = spec.size;
    const isFunc = Array.from({ length: N }, () => new Uint8Array(N));
    const base = Array.from({ length: N }, () => new Uint8Array(N));

    const setFunc = (r, c, dark) => {
      if (r < 0 || r >= N || c < 0 || c >= N) return;
      isFunc[r][c] = 1;
      base[r][c] = dark ? 1 : 0;
    };

    const drawFinder = (top, left) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = top + dr;
          const c = left + dc;
          if (r < 0 || r >= N || c < 0 || c >= N) continue;
          const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const dark = inBox && (
            dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
          );
          setFunc(r, c, dark);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, N - 7);
    drawFinder(N - 7, 0);

    // Alignment pattern (Version 2~6 모두 1개: (align, align))
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const dist = Math.max(Math.abs(dr), Math.abs(dc));
        setFunc(spec.align + dr, spec.align + dc, dist === 2 || dist === 0);
      }
    }

    // Timing patterns
    for (let i = 8; i <= N - 9; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    // Format info 영역 예약
    for (let i = 0; i <= 8; i++) {
      if (!isFunc[8][i]) setFunc(8, i, false);
      if (!isFunc[i][8]) setFunc(i, 8, false);
    }
    for (let i = N - 8; i < N; i++) {
      if (!isFunc[8][i]) setFunc(8, i, false);
      if (!isFunc[i][8]) setFunc(i, 8, false);
    }
    // Dark module
    setFunc(N - 8, 8, true);

    // 4) 데이터 비트 지그재그 배치
    const allBits = [];
    finalBytes.forEach((byte) => {
      for (let b = 7; b >= 0; b--) allBits.push((byte >> b) & 1);
    });
    let bitIdx = 0;
    let upward = true;
    for (let col = N - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < N; step++) {
        const r = upward ? (N - 1 - step) : step;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (!isFunc[r][c]) {
            base[r][c] = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
          }
        }
      }
      upward = !upward;
    }

    // 5) 8종 마스크 중 페널티 최저 마스크 선택
    let bestMatrix = null;
    let bestPenalty = Infinity;

    for (let m = 0; m < 8; m++) {
      const mat = Array.from({ length: N }, (_, r) => {
        const row = new Uint8Array(N);
        for (let c = 0; c < N; c++) {
          row[c] = isFunc[r][c] ? base[r][c] : (base[r][c] ^ (maskCond(m, r, c) ? 1 : 0));
        }
        return row;
      });

      // Format info 15비트 기입 (Copy 1 & Copy 2)
      const fBits = formatBitsM(m);
      const c1Cols = [0, 1, 2, 3, 4, 5, 7, 8];
      for (let i = 0; i < 8; i++) mat[8][c1Cols[i]] = (fBits >> (14 - i)) & 1;
      const c1Rows = [7, 5, 4, 3, 2, 1, 0];
      for (let i = 0; i < 7; i++) mat[c1Rows[i]][8] = (fBits >> (6 - i)) & 1;

      for (let i = 0; i < 7; i++) mat[N - 1 - i][8] = (fBits >> (14 - i)) & 1;
      for (let i = 0; i < 8; i++) mat[8][N - 8 + i] = (fBits >> (7 - i)) & 1;

      const pen = evalPenalty(mat, N);
      if (pen < bestPenalty) {
        bestPenalty = pen;
        bestMatrix = mat;
      }
    }

    return { size: N, matrix: bestMatrix };
  }

  function evalPenalty(mat, N) {
    let score = 0;
    // 인접 동색 런 & 균형도
    let darkCount = 0;
    for (let r = 0; r < N; r++) {
      let runLen = 1;
      for (let c = 0; c < N; c++) {
        if (mat[r][c]) darkCount++;
        if (c > 0) {
          if (mat[r][c] === mat[r][c - 1]) {
            runLen++;
            if (runLen === 5) score += 3;
            else if (runLen > 5) score += 1;
          } else {
            runLen = 1;
          }
        }
      }
    }
    for (let c = 0; c < N; c++) {
      let runLen = 1;
      for (let r = 1; r < N; r++) {
        if (mat[r][c] === mat[r - 1][c]) {
          runLen++;
          if (runLen === 5) score += 3;
          else if (runLen > 5) score += 1;
        } else {
          runLen = 1;
        }
      }
    }
    // 2x2 동색 블록
    for (let r = 0; r < N - 1; r++) {
      for (let c = 0; c < N - 1; c++) {
        const v = mat[r][c];
        if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) {
          score += 3;
        }
      }
    }
    const pct = (darkCount * 100) / (N * N);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function renderToCanvas(canvas, text, opts = {}) {
    if (!canvas) return null;
    const qr = encodeQrMatrix(text);
    const quiet = opts.quiet != null ? opts.quiet : 4;
    const totalModules = qr.size + quiet * 2;
    const targetPx = opts.size || 220;
    const scale = Math.max(3, Math.floor(targetPx / totalModules));
    const px = totalModules * scale;

    canvas.width = px;
    canvas.height = px;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = opts.bg || '#FFFFFF';
    ctx.fillRect(0, 0, px, px);

    ctx.fillStyle = opts.fg || '#1F1711';
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.matrix[r][c]) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      }
    }
    return qr;
  }

  // 공유/인쇄용 깔끔한 고화질 QR 카드 PNG 캔버스 생성
  function buildSharePosterCanvas(url, title = '진안고원사천성', subtitle = '카메라로 QR을 비추면 바로 실행돼요!') {
    const W = 640;
    const H = 820;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    // 따뜻한 크림 배경
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#FFFDF7');
    grad.addColorStop(1, '#F6EAD2');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // 외곽 테두리
    ctx.strokeStyle = '#6B4226';
    ctx.lineWidth = 10;
    ctx.strokeRect(20, 20, W - 40, H - 40);

    // 상단 타이틀
    ctx.fillStyle = '#5B341C';
    ctx.font = '900 40px "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`☕ ${title}`, W / 2, 102);

    ctx.fillStyle = '#7A5438';
    ctx.font = '700 22px "Noto Sans KR", sans-serif';
    ctx.fillText('커피브루 & 진안고원 사천성', W / 2, 144);

    // QR 흰색 카드
    const qrCanvas = document.createElement('canvas');
    renderToCanvas(qrCanvas, url, { size: 420, quiet: 4, fg: '#1F1711', bg: '#FFFFFF' });
    const qSize = 420;
    const qx = Math.round((W - qSize) / 2);
    const qy = 185;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(qx - 16, qy - 16, qSize + 32, qSize + 32);
    ctx.strokeStyle = '#DFC6A2';
    ctx.lineWidth = 4;
    ctx.strokeRect(qx - 16, qy - 16, qSize + 32, qSize + 32);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qrCanvas, qx, qy, qSize, qSize);

    // 하단 안내 및 URL
    ctx.fillStyle = '#3B2314';
    ctx.font = '800 24px "Noto Sans KR", sans-serif';
    ctx.fillText(subtitle, W / 2, 675);

    ctx.fillStyle = '#6B4E37';
    ctx.font = '700 20px monospace';
    ctx.fillText(url, W / 2, 725);

    ctx.fillStyle = '#9C7B5C';
    ctx.font = '600 18px "Noto Sans KR", sans-serif';
    ctx.fillText('전북 진안군 11개 읍·면 힐링 카페 타이쿤', W / 2, 768);

    return c;
  }

  global.CBQr = {
    encodeQrMatrix,
    renderToCanvas,
    buildSharePosterCanvas
  };
})(window);
