/**
 * 야행어사(7종) + 진안 설화·탐관오리 몬스터 시트(10종 + 보조 5종) UV 슬라이싱
 * - 최대 변 180px 비율 축소 OffscreenCanvas 크롭
 * - Int32Array 고정 큐 + head/tail 포인터 기반 4면 외곽 BFS Flood-Fill 배경 투명화
 * - IndexedDB(EosaSpriteCache_v1) 캐싱으로 새로고침 시 0.1초 이내 즉시 로드
 * - 로딩 전/실패 시 각 몬스터 특징(뿔, 패랭이, 솥뚜껑 방패, 여우 꼬리, 옥새, 돌탑 철퇴 등) 절차적 폴백 보장
 */

export const HERO_SPRITE_UVS = {
  front:    { x0: 0.028, x1: 0.213, y0: 0.180, y1: 0.840 },
  side:     { x0: 0.214, x1: 0.380, y0: 0.180, y1: 0.840 },
  back:     { x0: 0.382, x1: 0.555, y0: 0.180, y1: 0.840 },
  action:   { x0: 0.580, x1: 0.955, y0: 0.060, y1: 0.600 },
  sword:    { x0: 0.575, x1: 0.742, y0: 0.625, y1: 0.960 },
  mapae:    { x0: 0.726, x1: 0.858, y0: 0.650, y1: 0.955 },
  talisman: { x0: 0.858, x1: 0.975, y0: 0.670, y1: 0.940 }
};

export const MONSTER_SHEET_SPECS = [
  {
    sheetId: "dokkaebi_sheet",
    candidatePaths: [
      "./assets/monsters/REF4FA0001.webp",
      "./assets/monsters/REF4FA0001.jpg",
      "./assets/monsters/REF4FA0001.png",
      "./assets/REF4FA0001.jpg",
      "./REF4FA0001.jpg"
    ],
    crops: {
      dokkaebi_broom:    { x: 0.12, y: 0.04, w: 0.30, h: 0.44 },
      dokkaebi_ssireum:  { x: 0.58, y: 0.04, w: 0.30, h: 0.44 },
      dokkaebi_fox:      { x: 0.12, y: 0.52, w: 0.30, h: 0.44 },
      dokkaebi_cauldron: { x: 0.58, y: 0.52, w: 0.30, h: 0.44 }
    }
  },
  {
    sheetId: "corrupt_boss_sheet",
    candidatePaths: [
      "./assets/monsters/4xjpgx7e9e08.webp",
      "./assets/monsters/4xjpgx7e9e08.jpg",
      "./assets/monsters/4xjpgx7e9e08.png",
      "./assets/4xjpgx7e9e08.jpg",
      "./4xjpgx7e9e08.jpg"
    ],
    crops: {
      monster_pojol: { x: 0.06, y: 0.04, w: 0.27, h: 0.44 },
      monster_ajeon: { x: 0.38, y: 0.04, w: 0.24, h: 0.44 },
      monster_mimic: { x: 0.66, y: 0.04, w: 0.29, h: 0.44 },
      monster_imugi: { x: 0.03, y: 0.51, w: 0.30, h: 0.45 },
      monster_satto: { x: 0.36, y: 0.51, w: 0.28, h: 0.45 },
      monster_king:  { x: 0.66, y: 0.51, w: 0.30, h: 0.45 }
    }
  },
  {
    sheetId: "monster_guardian_sheet_3",
    candidatePaths: [
      "./assets/monsters/monster_sheet_3.webp",
      "./assets/monsters/monster_sheet_3.png",
      "./assets/monsters/monster_sheet_3.jpg",
      "./assets/monster_sheet_3.webp",
      "./assets/monster_sheet_3.png",
      "./assets/monster_sheet_3.jpg",
      "./monster_sheet_3.png",
      "./monster_sheet_3.jpg"
    ],
    crops: {
      monster_water:    { x: 0.06, y: 0.03, w: 0.26, h: 0.44 },
      monster_golem:    { x: 0.36, y: 0.03, w: 0.29, h: 0.44 },
      monster_pagoda:   { x: 0.67, y: 0.03, w: 0.26, h: 0.45 },
      monster_warrior:  { x: 0.07, y: 0.49, w: 0.26, h: 0.49 },
      guardian_hipmang: { x: 0.38, y: 0.49, w: 0.27, h: 0.49 },
      guardian_hyobi:   { x: 0.69, y: 0.51, w: 0.26, h: 0.47 }
    }
  }
];

const MAX_PART_SIDE = 180;
const IDB_NAME = "EosaSpriteCache_v2";
const IDB_STORE = "sprites";
const IDB_HERO_CACHE_KEY = "hero_parts_180_v2";
const IDB_MONSTER_CACHE_KEY = "monster_parts_180_v2";

const CANDIDATE_HERO_PATHS = [
  "./assets/hero/hero_sheet.webp",
  "./assets/hero/hero_sheet.png",
  "./assets/hero/hero_sheet.jpg",
  "./assets/hero_sheet.webp",
  "./assets/hero_sheet.png",
  "./hero_sheet.webp",
  "./hero_sheet.png"
];

function createCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function createOffscreenBuffer(w, h) {
  const cw = Math.max(1, Math.round(w));
  const ch = Math.max(1, Math.round(h));
  if (typeof OffscreenCanvas !== "undefined") {
    return new OffscreenCanvas(cw, ch);
  }
  return createCanvas(cw, ch);
}

/**
 * 4면 테두리에서 시작하는 고속 BFS Flood-Fill 흰색 배경 제거 + 1px 경계 안티앨리어싱
 * Int32Array(width * height) 고정 버퍼 및 head / tail 정수 포인터 방식으로 동작합니다.
 */
export function removeOuterWhiteBgBFS(surface, cleanCornerOverlap = false) {
  const ctx = surface.getContext("2d", { willReadFrequently: true });
  const w = surface.width;
  const h = surface.height;
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const total = w * h;

  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isBrightBgPixel = (idx) => {
    const o = idx * 4;
    const a = data[o + 3];
    if (a === 0) return true;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    if (r > 235 && g > 235 && b > 235) return true;
    const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
    return minC > 228 && (maxC - minC) <= 24;
  };

  const tryEnqueue = (idx) => {
    if (visited[idx]) return;
    visited[idx] = 1;
    if (isBrightBgPixel(idx)) {
      isBg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  const bottomOffset = (h - 1) * w;
  for (let x = 0; x < w; x++) {
    tryEnqueue(x);
    tryEnqueue(bottomOffset + x);
  }
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    tryEnqueue(row);
    tryEnqueue(row + w - 1);
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % w;
    const cy = (cur / w) | 0;

    if (cx > 0) tryEnqueue(cur - 1);
    if (cx < w - 1) tryEnqueue(cur + 1);
    if (cy > 0) tryEnqueue(cur - w);
    if (cy < h - 1) tryEnqueue(cur + w);
  }

  for (let i = 0; i < total; i++) {
    if (isBg[i]) {
      data[i * 4 + 3] = 0;
    }
  }

  if (cleanCornerOverlap) {
    const compVisited = new Uint8Array(total);
    const compBuf = new Int32Array(total);
    let fgTotal = 0;
    for (let i = 0; i < total; i++) {
      if (data[i * 4 + 3] > 0) fgTotal++;
    }

    for (let i = 0; i < total; i++) {
      if (data[i * 4 + 3] === 0 || compVisited[i]) continue;
      let cHead = 0;
      let cTail = 0;
      let touchesSideBorder = false;
      compVisited[i] = 1;
      compBuf[cTail++] = i;

      while (cHead < cTail) {
        const p = compBuf[cHead++];
        const px = p % w;
        const py = (p / w) | 0;
        if (px === 0 || px === w - 1) touchesSideBorder = true;

        if (px > 0) {
          const nb = p - 1;
          if (!compVisited[nb] && data[nb * 4 + 3] > 0) {
            compVisited[nb] = 1;
            compBuf[cTail++] = nb;
          }
        }
        if (px < w - 1) {
          const nb = p + 1;
          if (!compVisited[nb] && data[nb * 4 + 3] > 0) {
            compVisited[nb] = 1;
            compBuf[cTail++] = nb;
          }
        }
        if (py > 0) {
          const nb = p - w;
          if (!compVisited[nb] && data[nb * 4 + 3] > 0) {
            compVisited[nb] = 1;
            compBuf[cTail++] = nb;
          }
        }
        if (py < h - 1) {
          const nb = p + w;
          if (!compVisited[nb] && data[nb * 4 + 3] > 0) {
            compVisited[nb] = 1;
            compBuf[cTail++] = nb;
          }
        }
      }

      if (touchesSideBorder && cTail < fgTotal * 0.035) {
        for (let k = 0; k < cTail; k++) {
          const idx = compBuf[k];
          data[idx * 4 + 3] = 0;
          isBg[idx] = 1;
        }
      }
    }
  }

  // 경계선 1px 소프트 안티앨리어싱
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (isBg[idx]) continue;

      let bgNeighbors = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w || (dx === 0 && dy === 0)) continue;
          if (isBg[ny * w + nx]) bgNeighbors++;
        }
      }

      if (bgNeighbors > 0) {
        const o = idx * 4;
        const lum = data[o] * 0.299 + data[o + 1] * 0.587 + data[o + 2] * 0.114;
        if (lum > 185) {
          const factor = Math.max(0.12, Math.min(1, (242 - lum) / 57));
          data[o + 3] = Math.round(data[o + 3] * factor);
        } else if (bgNeighbors >= 3) {
          data[o + 3] = Math.round(data[o + 3] * 0.88);
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return surface;
}

/**
 * 피격 시 0.08초 화이트 플래시용 실루엣 캔버스 생성
 */
export function createWhiteSilhouette(srcCanvas) {
  const c = createCanvas(srcCanvas.width, srcCanvas.height);
  const ctx = c.getContext("2d");
  ctx.drawImage(srcCanvas, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

function copyToDomCanvas(surface) {
  if (typeof HTMLCanvasElement !== "undefined" && surface instanceof HTMLCanvasElement) {
    return surface;
  }
  const c = createCanvas(surface.width, surface.height);
  c.getContext("2d").drawImage(surface, 0, 0);
  return c;
}

// ===== IndexedDB (EosaSpriteCache_v1) 캐시 헬퍼 =====

function openSpriteCacheDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readCachedSpritesFromIDB(cacheKey) {
  const db = await openSpriteCacheDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readonly");
    const store = tx.objectStore(IDB_STORE);
    const req = store.get(cacheKey);
    req.onsuccess = () => {
      db.close();
      resolve(req.result || null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

async function writeCachedSpritesToIDB(cacheKey, payload) {
  const db = await openSpriteCacheDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    const store = tx.objectStore(IDB_STORE);
    store.put(payload, cacheKey);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

function surfaceToBlobOrDataURL(surface, fallbackDomCanvas) {
  if (typeof surface.convertToBlob === "function") {
    return surface.convertToBlob({ type: "image/png" });
  }
  return new Promise((resolve) => {
    if (typeof fallbackDomCanvas.toBlob === "function") {
      fallbackDomCanvas.toBlob((blob) => {
        resolve(blob || fallbackDomCanvas.toDataURL("image/png"));
      }, "image/png");
    } else {
      resolve(fallbackDomCanvas.toDataURL("image/png"));
    }
  });
}

async function decodeCachedEntryToCanvas(entry) {
  if (entry instanceof Blob && typeof createImageBitmap === "function") {
    const bmp = await createImageBitmap(entry);
    const c = createCanvas(bmp.width, bmp.height);
    c.getContext("2d").drawImage(bmp, 0, 0);
    if (typeof bmp.close === "function") bmp.close();
    return c;
  }
  const srcUrl = entry instanceof Blob ? URL.createObjectURL(entry) : String(entry);
  try {
    const img = await loadImage(srcUrl);
    const c = createCanvas(img.naturalWidth, img.naturalHeight);
    c.getContext("2d").drawImage(img, 0, 0);
    return c;
  } finally {
    if (entry instanceof Blob) URL.revokeObjectURL(srcUrl);
  }
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

async function findAndLoadImage(candidates) {
  for (const candidate of candidates) {
    try {
      const img = await loadImage(candidate);
      if (img.naturalWidth > 64 && img.naturalHeight > 64) {
        return img;
      }
    } catch (_) {
      // 다음 후보 경로 시도
    }
  }
  return null;
}

// ===== 주인공 프로시저럴 SD 폴백 =====

function buildProceduralHeroFallback() {
  const makeCharPose = (pose) => {
    const c = createCanvas(138, 180);
    const ctx = c.getContext("2d");
    ctx.scale(180 / 210, 180 / 210);
    ctx.translate(80, 118);

    ctx.fillStyle = "#D94E34";
    ctx.beginPath();
    ctx.moveTo(-34, -10);
    ctx.lineTo(34, -10);
    ctx.lineTo(42, 56);
    ctx.lineTo(-42, 56);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#1B263B";
    ctx.beginPath();
    ctx.moveTo(-28, -22);
    ctx.lineTo(28, -22);
    ctx.lineTo(38, 52);
    ctx.lineTo(4, 52);
    ctx.lineTo(0, 24);
    ctx.lineTo(-4, 52);
    ctx.lineTo(-38, 52);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#0b101b";
    ctx.lineWidth = 3;
    ctx.stroke();

    if (pose !== "back") {
      ctx.strokeStyle = "#F8FAFC";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-10, -22);
      ctx.lineTo(0, -10);
      ctx.lineTo(10, -22);
      ctx.stroke();
    }
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(-18, 54, 11, 12);
    ctx.fillRect(7, 54, 11, 12);
    ctx.fillStyle = "#3a2e28";
    ctx.fillRect(-20, 63, 14, 7);
    ctx.fillRect(6, 63, 14, 7);

    ctx.fillStyle = "#D94E34";
    ctx.fillRect(-24, 6, 48, 6);

    ctx.fillStyle = pose === "back" ? "#261c17" : "#FAD6B8";
    ctx.beginPath();
    ctx.arc(0, -44, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#111622";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    if (pose === "front" || pose === "action") {
      ctx.fillStyle = "#1a1615";
      ctx.beginPath();
      ctx.arc(-8, -43, 3.2, 0, Math.PI * 2);
      ctx.arc(8, -43, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (pose === "side") {
      ctx.fillStyle = "#1a1615";
      ctx.beginPath();
      ctx.arc(-11, -43, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = "#1e222b";
    ctx.beginPath();
    ctx.ellipse(0, -64, 52, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#161920";
    ctx.beginPath();
    ctx.roundRect(-21, -98, 42, 35, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#FFD166";
    ctx.beginPath();
    ctx.arc(-25, -74, 5, 0, Math.PI * 2);
    ctx.arc(25, -74, 5, 0, Math.PI * 2);
    ctx.fill();

    if (pose === "action") {
      ctx.strokeStyle = "#38E4AE";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-22, 2);
      ctx.lineTo(-72, -25);
      ctx.stroke();
    }
    return c;
  };

  const makeSword = () => {
    const c = createCanvas(120, 120);
    const ctx = c.getContext("2d");
    ctx.translate(60, 60);
    ctx.rotate(-Math.PI / 4);
    ctx.shadowColor = "#38E4AE";
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#38E4AE";
    ctx.fillRect(-7, -48, 14, 70);
    ctx.fillStyle = "#E2FCEF";
    ctx.fillRect(-3, -45, 6, 65);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#FFD166";
    ctx.fillRect(-13, 20, 26, 6);
    ctx.fillStyle = "#2b3348";
    ctx.fillRect(-4, 26, 8, 20);
    return c;
  };

  const makeMapae = () => {
    const c = createCanvas(110, 110);
    const ctx = c.getContext("2d");
    ctx.translate(55, 58);
    ctx.fillStyle = "#D94E34";
    ctx.fillRect(-3, -48, 6, 18);
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fillStyle = "#E9B949";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#9C6B16";
    ctx.stroke();
    ctx.fillStyle = "#7C5210";
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("馬牌", 0, 1);
    return c;
  };

  const makeTalisman = () => {
    const c = createCanvas(90, 90);
    const ctx = c.getContext("2d");
    ctx.translate(45, 45);
    ctx.rotate(0.22);
    ctx.shadowColor = "#38E4AE";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#B8F8E3";
    ctx.fillRect(-16, -26, 32, 52);
    ctx.strokeStyle = "#1B7A62";
    ctx.lineWidth = 2;
    ctx.strokeRect(-16, -26, 32, 52);
    ctx.fillStyle = "#0F5243";
    ctx.font = "bold 18px serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("勅", 0, -6);
    ctx.fillText("令", 0, 12);
    return c;
  };

  const sprites = {
    front: makeCharPose("front"),
    side: makeCharPose("side"),
    back: makeCharPose("back"),
    action: makeCharPose("action"),
    sword: makeSword(),
    mapae: makeMapae(),
    talisman: makeTalisman()
  };

  const whiteFlashes = {};
  for (const key of Object.keys(sprites)) {
    whiteFlashes[key] = createWhiteSilhouette(sprites[key]);
  }
  return { sprites, whiteFlashes, isFallback: true };
}

// ===== 몬스터 15종(시트 10종 + 필드 보조 5종) 특징별 프로시저럴 폴백 =====

function buildProceduralMonsterFallback() {
  const drawMonsterIcon = (type) => {
    const c = createCanvas(150, 150);
    const ctx = c.getContext("2d");
    ctx.translate(75, 118);
    ctx.lineJoin = "round";

    const strokeInk = () => {
      ctx.strokeStyle = "#141824";
      ctx.lineWidth = 3;
      ctx.stroke();
    };

    if (type === "dokkaebi_broom") {
      // 패랭이 삿갓 + 몽당비 탄 나무탈 도깨비
      ctx.strokeStyle = "#7C5227";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-48, 8);
      ctx.lineTo(44, -36);
      ctx.stroke();
      ctx.fillStyle = "#D4A359";
      ctx.beginPath();
      ctx.moveTo(-36, 4);
      ctx.lineTo(-60, 22);
      ctx.lineTo(-46, -8);
      ctx.closePath();
      ctx.fill();
      strokeInk();

      ctx.fillStyle = "#9C6B3C";
      ctx.beginPath();
      ctx.roundRect(-22, -58, 44, 48, 12);
      ctx.fill();
      strokeInk();

      ctx.fillStyle = "#C9A66B";
      ctx.beginPath();
      ctx.moveTo(-42, -56);
      ctx.lineTo(0, -88);
      ctx.lineTo(42, -56);
      ctx.closePath();
      ctx.fill();
      strokeInk();
    } else if (type === "dokkaebi_ssireum") {
      // 붉은 근육질 외다리 씨름꾼 + 떡메 방망이
      ctx.fillStyle = "#8C5832";
      ctx.save();
      ctx.rotate(-0.45);
      ctx.fillRect(-52, -76, 104, 16);
      strokeInk();
      ctx.restore();

      ctx.fillStyle = "#D95D48";
      ctx.beginPath();
      ctx.roundRect(-28, -68, 56, 54, 16);
      ctx.fill();
      strokeInk();

      // 청홍 샅바 & 외다리
      ctx.fillStyle = "#2A6F97";
      ctx.fillRect(-26, -24, 52, 10);
      ctx.fillStyle = "#D95D48";
      ctx.fillRect(-8, -14, 16, 26);

      // 쌍뿔
      ctx.fillStyle = "#F3E5AB";
      ctx.beginPath();
      ctx.moveTo(-16, -68); ctx.lineTo(-22, -84); ctx.lineTo(-8, -68);
      ctx.moveTo(16, -68); ctx.lineTo(22, -84); ctx.lineTo(8, -68);
      ctx.fill();
    } else if (type === "dokkaebi_fox") {
      // 갓 쓴 백여우 + 세 꼬리 + 자색 초롱불
      ctx.fillStyle = "#E2E8F0";
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.ellipse(-34, -22 + i * 12, 22, 10, -0.4 + i * 0.25, 0, Math.PI * 2);
        ctx.fill();
        strokeInk();
      }
      ctx.fillStyle = "#2B3A55";
      ctx.beginPath();
      ctx.moveTo(-24, -42); ctx.lineTo(24, -42); ctx.lineTo(30, 12); ctx.lineTo(-30, 12);
      ctx.closePath();
      ctx.fill();
      strokeInk();

      ctx.fillStyle = "#F8FAFC";
      ctx.beginPath();
      ctx.arc(0, -58, 20, 0, Math.PI * 2);
      ctx.fill();
      strokeInk();

      ctx.fillStyle = "#1E222B";
      ctx.beginPath();
      ctx.ellipse(0, -74, 38, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-15, -96, 30, 22);

      ctx.shadowColor = "#C77DFF";
      ctx.shadowBlur = 12;
      ctx.fillStyle = "#C77DFF";
      ctx.beginPath();
      ctx.roundRect(32, -56, 16, 22, 6);
      ctx.fill();
    } else if (type === "dokkaebi_cauldron") {
      // 솥뚜껑 방패 도깨비
      ctx.fillStyle = "#7F8C58";
      ctx.beginPath();
      ctx.roundRect(-24, -64, 52, 68, 16);
      ctx.fill();
      strokeInk();

      // 대형 무쇠 솥뚜껑 방패
      ctx.fillStyle = "#3B4048";
      ctx.beginPath();
      ctx.ellipse(-28, -28, 28, 36, 0, 0, Math.PI * 2);
      ctx.fill();
      strokeInk();
      ctx.fillStyle = "#22262C";
      ctx.beginPath();
      ctx.arc(-30, -28, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === "monster_pojol") {
      // 전립 모자 + 가시 육모방망이 포졸귀
      ctx.fillStyle = "#7F5539";
      ctx.save();
      ctx.rotate(-0.4);
      ctx.fillRect(-45, -72, 95, 12);
      ctx.restore();

      ctx.fillStyle = "#4A4E69";
      ctx.beginPath();
      ctx.roundRect(-24, -56, 48, 62, 12);
      ctx.fill();
      strokeInk();

      ctx.fillStyle = "#2B2D42";
      ctx.beginPath();
      ctx.ellipse(0, -64, 34, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -68, 18, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = "#D94E34";
      ctx.fillRect(-22, -80, 16, 6);
    } else if (type === "monster_ajeon") {
      // 사모 관모 + 환곡 장부 아전귀
      ctx.fillStyle = "#6D3B5E";
      ctx.beginPath();
      ctx.moveTo(-24, -48); ctx.lineTo(24, -48); ctx.lineTo(30, 12); ctx.lineTo(-30, 12);
      ctx.closePath();
      ctx.fill();
      strokeInk();

      ctx.fillStyle = "#D8B490";
      ctx.beginPath();
      ctx.arc(0, -62, 18, 0, Math.PI * 2);
      ctx.fill();
      strokeInk();

      // 사모 뿔모자
      ctx.fillStyle = "#22252A";
      ctx.fillRect(-28, -80, 56, 7);
      ctx.beginPath();
      ctx.roundRect(-14, -96, 28, 22, 8);
      ctx.fill();
    } else if (type === "monster_mimic") {
      // 엽전 궤짝 도깨비
      ctx.fillStyle = "#D49B54";
      ctx.fillRect(-20, -4, 10, 18);
      ctx.fillRect(10, -4, 10, 18);

      ctx.fillStyle = "#7C4D25";
      ctx.beginPath();
      ctx.roundRect(-36, -58, 72, 54, 8);
      ctx.fill();
      strokeInk();

      ctx.fillStyle = "#FFD166";
      for (let i = -22; i <= 22; i += 11) {
        ctx.beginPath();
        ctx.arc(i, -34, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (type === "monster_imugi") {
      // 용담 흑린 이무기 + 붉은 여의주
      ctx.strokeStyle = "#1F3A44";
      ctx.lineWidth = 22;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-36, 6);
      ctx.bezierCurveTo(-52, -45, 28, -45, 8, -82);
      ctx.stroke();

      ctx.fillStyle = "#D94E34";
      ctx.shadowColor = "#FF4D6D";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(34, -28, 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === "monster_satto") {
      // 금두꺼비 흑사또 + 붉은 옥새 관인
      ctx.fillStyle = "#7A1F3D";
      ctx.beginPath();
      ctx.ellipse(0, -28, 42, 36, 0, 0, Math.PI * 2);
      ctx.fill();
      strokeInk();

      ctx.fillStyle = "#C8B078";
      ctx.beginPath();
      ctx.ellipse(4, -58, 28, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      strokeInk();

      ctx.shadowColor = "#FF3B30";
      ctx.shadowBlur = 12;
      ctx.fillStyle = "#E63946";
      ctx.fillRect(-36, -24, 22, 22);
    } else if (type === "monster_king") {
      // 금척을 삼킨 대도깨비 왕 (바위 어깨 + 가슴 황금 금척 + 돌탑 철퇴)
      ctx.fillStyle = "#5C636E";
      ctx.beginPath();
      ctx.moveTo(-48, -45); ctx.lineTo(-34, -88); ctx.lineTo(-16, -52);
      ctx.moveTo(48, -45); ctx.lineTo(34, -88); ctx.lineTo(16, -52);
      ctx.fill();
      strokeInk();

      ctx.fillStyle = "#B07D56";
      ctx.beginPath();
      ctx.roundRect(-34, -64, 68, 72, 16);
      ctx.fill();
      strokeInk();

      ctx.shadowColor = "#FFD166";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "#FFD166";
      ctx.beginPath();
      ctx.moveTo(0, -48); ctx.lineTo(10, -34); ctx.lineTo(0, -20); ctx.lineTo(-10, -34);
      ctx.closePath();
      ctx.fill();
    } else if (type === "monster_fire") {
      // 자색 도깨비불 (원거리)
      ctx.shadowColor = "#C77DFF";
      ctx.shadowBlur = 18;
      ctx.fillStyle = "#9D4EDD";
      ctx.beginPath();
      ctx.moveTo(0, -78);
      ctx.bezierCurveTo(32, -46, 28, -4, 0, 0);
      ctx.bezierCurveTo(-28, -4, -32, -46, 0, -78);
      ctx.fill();
      ctx.fillStyle = "#F3D5FF";
      ctx.beginPath();
      ctx.arc(0, -28, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#240046";
      ctx.beginPath();
      ctx.arc(-5, -29, 2.5, 0, Math.PI * 2);
      ctx.arc(5, -29, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === "monster_water") {
      // 수몰 안개 수귀
      ctx.shadowColor = "#48CAE4";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "#1B4965";
      ctx.beginPath();
      ctx.moveTo(0, -76);
      ctx.bezierCurveTo(28, -62, 32, -12, 24, 6);
      ctx.lineTo(-24, 6);
      ctx.bezierCurveTo(-32, -12, -28, -62, 0, -76);
      ctx.fill();
      strokeInk();
      ctx.fillStyle = "#90E0EF";
      ctx.beginPath();
      ctx.arc(-7, -46, 3.5, 0, Math.PI * 2);
      ctx.arc(7, -46, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === "monster_golem") {
      // 반일암 절벽 골렘
      ctx.fillStyle = "#5C677D";
      ctx.beginPath();
      ctx.moveTo(-34, 8);
      ctx.lineTo(-38, -46);
      ctx.lineTo(-14, -76);
      ctx.lineTo(18, -74);
      ctx.lineTo(38, -42);
      ctx.lineTo(32, 8);
      ctx.closePath();
      ctx.fill();
      strokeInk();
      ctx.fillStyle = "#FF9F1C";
      ctx.fillRect(-14, -48, 9, 5);
      ctx.fillRect(5, -48, 9, 5);
    } else if (type === "monster_pagoda") {
      // 석탑 수호병
      for (let i = 0; i < 4; i++) {
        const w = 30 - i * 5;
        const y = -8 - i * 17;
        ctx.fillStyle = i % 2 === 0 ? "#6C648B" : "#847BA6";
        ctx.beginPath();
        ctx.roundRect(-w, y - 14, w * 2, 16, 6);
        ctx.fill();
        strokeInk();
      }
      ctx.fillStyle = "#FFD166";
      ctx.beginPath();
      ctx.arc(-6, -34, 3, 0, Math.PI * 2);
      ctx.arc(6, -34, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === "guardian_hipmang") {
      // 청염 흑마 힙망 폴백
      ctx.shadowColor = "#38E4AE";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "#38E4AE";
      ctx.beginPath();
      ctx.ellipse(22, -32, 18, 11, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#141824";
      ctx.beginPath();
      ctx.ellipse(0, -28, 28, 17, 0, 0, Math.PI * 2);
      ctx.ellipse(-18, -54, 15, 19, -0.25, 0, Math.PI * 2);
      ctx.fill();
      strokeInk();
      ctx.fillStyle = "#FFD166";
      ctx.beginPath();
      ctx.arc(-14, -26, 8, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === "guardian_hyobi") {
      // 범바위 호랑이 효비 폴백
      ctx.shadowColor = "#FFD166";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "#F4A236";
      ctx.beginPath();
      ctx.ellipse(4, -28, 30, 19, 0, 0, Math.PI * 2);
      ctx.arc(-16, -52, 22, 0, Math.PI * 2);
      ctx.fill();
      strokeInk();
      ctx.fillStyle = "#D94E34";
      ctx.fillRect(-28, -36, 26, 6);
      ctx.fillStyle = "#FFD166";
      ctx.beginPath();
      ctx.arc(-18, -28, 6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // monster_warrior: 흑염 도깨비 무사
      ctx.fillStyle = "#3C096C";
      ctx.beginPath();
      ctx.roundRect(-26, -68, 52, 72, 12);
      ctx.fill();
      strokeInk();
      ctx.fillStyle = "#FF4D6D";
      ctx.beginPath();
      ctx.moveTo(-16, -68); ctx.lineTo(-24, -88); ctx.lineTo(-6, -68);
      ctx.moveTo(16, -68); ctx.lineTo(24, -88); ctx.lineTo(6, -68);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-8, -46, 3.5, 0, Math.PI * 2);
      ctx.arc(8, -46, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    return c;
  };

  const allTypes = [
    "dokkaebi_broom",
    "dokkaebi_ssireum",
    "dokkaebi_fox",
    "dokkaebi_cauldron",
    "monster_pojol",
    "monster_ajeon",
    "monster_mimic",
    "monster_imugi",
    "monster_satto",
    "monster_king",
    "monster_fire",
    "monster_water",
    "monster_golem",
    "monster_pagoda",
    "monster_warrior",
    "guardian_hipmang",
    "guardian_hyobi"
  ];

  const sprites = {};
  const whiteFlashes = {};
  for (const t of allTypes) {
    sprites[t] = drawMonsterIcon(t);
    whiteFlashes[t] = createWhiteSilhouette(sprites[t]);
  }
  return { sprites, whiteFlashes, isFallback: true };
}

/**
 * 주인공 시트 추출 + IndexedDB(EosaSpriteCache_v1) 캐싱
 */
export function createHeroSpriteBank(onReadyCallback) {
  const bank = buildProceduralHeroFallback();
  const keys = Object.keys(HERO_SPRITE_UVS);

  (async () => {
    try {
      const cached = await readCachedSpritesFromIDB(IDB_HERO_CACHE_KEY);
      if (cached && keys.every((k) => Boolean(cached[k]))) {
        const decodedEntries = await Promise.all(
          keys.map(async (k) => [k, await decodeCachedEntryToCanvas(cached[k])])
        );
        for (const [k, canvas] of decodedEntries) {
          bank.sprites[k] = canvas;
          bank.whiteFlashes[k] = createWhiteSilhouette(canvas);
        }
        bank.isFallback = false;
        if (typeof onReadyCallback === "function") onReadyCallback(bank);
        return;
      }
    } catch (_) {
      // 캐시 미스 시 시트 추출 진행
    }

    const img = await findAndLoadImage(CANDIDATE_HERO_PATHS);
    if (!img) return;

    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const cacheToSave = {};
    const blobPromises = [];

    for (const [key, uv] of Object.entries(HERO_SPRITE_UVS)) {
      const sx = Math.floor(uv.x0 * iw);
      const sy = Math.floor(uv.y0 * ih);
      const sw = Math.max(1, Math.floor((uv.x1 - uv.x0) * iw));
      const sh = Math.max(1, Math.floor((uv.y1 - uv.y0) * ih));

      const downScale = Math.min(1, MAX_PART_SIDE / Math.max(sw, sh));
      const dw = Math.max(1, Math.round(sw * downScale));
      const dh = Math.max(1, Math.round(sh * downScale));

      const offSurface = createOffscreenBuffer(dw, dh);
      const offCtx = offSurface.getContext("2d", { willReadFrequently: true });
      offCtx.imageSmoothingEnabled = true;
      offCtx.imageSmoothingQuality = "high";
      offCtx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);

      const cleanOverlap = key === "sword" || key === "mapae";
      try {
        removeOuterWhiteBgBFS(offSurface, cleanOverlap);
      } catch (_) {
        // 보안 컨텍스트 예외 무시
      }

      const domCanvas = copyToDomCanvas(offSurface);
      bank.sprites[key] = domCanvas;
      bank.whiteFlashes[key] = createWhiteSilhouette(domCanvas);

      blobPromises.push(
        surfaceToBlobOrDataURL(offSurface, domCanvas).then((blobOrUrl) => {
          cacheToSave[key] = blobOrUrl;
        })
      );
    }

    bank.isFallback = false;
    if (typeof onReadyCallback === "function") {
      onReadyCallback(bank);
    }

    try {
      await Promise.all(blobPromises);
      await writeCachedSpritesToIDB(IDB_HERO_CACHE_KEY, cacheToSave);
    } catch (_) {
      // 저장 실패 무시
    }
  })();

  return bank;
}

/**
 * 몬스터·수호령 시트 3종(총 16종 추출 + 자색 도깨비불 폴백) 추출 및 IndexedDB(EosaSpriteCache_v2) 개별 키 검증 캐싱
 */
export function createMonsterSpriteBank(onReadyCallback) {
  const bank = buildProceduralMonsterFallback();
  const sheetKeys = [];
  for (const spec of MONSTER_SHEET_SPECS) {
    for (const k of Object.keys(spec.crops)) sheetKeys.push(k);
  }

  (async () => {
    let cached = null;
    try {
      cached = await readCachedSpritesFromIDB(IDB_MONSTER_CACHE_KEY);
    } catch (_) {
      cached = null;
    }

    // 1. 개별 스프라이트 키 단위로 캐시 존재 여부 확인 및 존재하는 키는 즉시 복원
    const presentKeys = cached ? sheetKeys.filter((k) => Boolean(cached[k])) : [];
    if (presentKeys.length > 0) {
      try {
        const decodedEntries = await Promise.all(
          presentKeys.map(async (k) => [k, await decodeCachedEntryToCanvas(cached[k])])
        );
        for (const [k, canvas] of decodedEntries) {
          bank.sprites[k] = canvas;
          bank.whiteFlashes[k] = createWhiteSilhouette(canvas);
        }
      } catch (_) {
        presentKeys.length = 0;
      }
    }

    const presentSet = new Set(presentKeys);
    const missingSpecs = MONSTER_SHEET_SPECS.filter((spec) =>
      Object.keys(spec.crops).some((k) => !presentSet.has(k))
    );

    if (missingSpecs.length === 0) {
      bank.isFallback = false;
      if (typeof onReadyCallback === "function") onReadyCallback(bank);
      return;
    }

    // 2. 누락된 키가 포함된 시트만 로드하여 180px 비율 축소 + 4면 외곽 BFS 투명화 추출
    const cacheToSave = { ...(cached || {}) };
    const blobPromises = [];
    let loadedAny = presentKeys.length > 0;

    await Promise.all(
      missingSpecs.map(async (spec) => {
        const img = await findAndLoadImage(spec.candidatePaths);
        if (!img) return;
        loadedAny = true;

        const iw = img.naturalWidth;
        const ih = img.naturalHeight;

        for (const [key, rect] of Object.entries(spec.crops)) {
          if (presentSet.has(key)) continue;

          const sx = Math.floor(rect.x * iw);
          const sy = Math.floor(rect.y * ih);
          const sw = Math.max(1, Math.floor(rect.w * iw));
          const sh = Math.max(1, Math.floor(rect.h * ih));

          const downScale = Math.min(1, MAX_PART_SIDE / Math.max(sw, sh));
          const dw = Math.max(1, Math.round(sw * downScale));
          const dh = Math.max(1, Math.round(sh * downScale));

          const offSurface = createOffscreenBuffer(dw, dh);
          const offCtx = offSurface.getContext("2d", { willReadFrequently: true });
          offCtx.imageSmoothingEnabled = true;
          offCtx.imageSmoothingQuality = "high";
          offCtx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);

          try {
            removeOuterWhiteBgBFS(offSurface, false);
          } catch (_) {
            // 보안 컨텍스트 폴백
          }

          const domCanvas = copyToDomCanvas(offSurface);
          bank.sprites[key] = domCanvas;
          bank.whiteFlashes[key] = createWhiteSilhouette(domCanvas);

          blobPromises.push(
            surfaceToBlobOrDataURL(offSurface, domCanvas).then((blobOrUrl) => {
              cacheToSave[key] = blobOrUrl;
            })
          );
        }
      })
    );

    if (!loadedAny) return;
    bank.isFallback = false;
    if (typeof onReadyCallback === "function") {
      onReadyCallback(bank);
    }

    // 3. IndexedDB(EosaSpriteCache_v2)에 전체 스프라이트 키 병합 저장
    try {
      await Promise.all(blobPromises);
      await writeCachedSpritesToIDB(IDB_MONSTER_CACHE_KEY, cacheToSave);
    } catch (_) {
      // 사생활 보호 모드 등 예외 무시
    }
  })();

  return bank;
}
