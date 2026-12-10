import {
  HERO_CONFIG,
  MAPAE_TIERS,
  UPGRADE_DEFS,
  getUpgradeCost,
  getExpRequired,
  computeHeroStats
} from "./config/heroConfig.js";
import {
  WORLD_CONFIG,
  STAGES,
  DAILY_DUNGEON,
  CODEX_ITEMS,
  SUMMON_MONSTER_TEMPLATES
} from "./config/gameData.js";
import { createHeroSpriteBank, createMonsterSpriteBank } from "./utils/spriteExtractor.js";
import { Hero } from "./entities/Hero.js";
import { Monster } from "./entities/Monster.js";
import { CombatSystem } from "./systems/CombatSystem.js";
import { UiSystem } from "./systems/UiSystem.js";
import { GuardianSystem, ensureGuardianSaveState } from "./systems/GuardianSystem.js";

const SAVE_KEY = "eosa_chuldu_jinan_save_v1";

function getTodayDateString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

class EosaGame {
  constructor() {
    this.canvas = document.getElementById("game-canvas");
    this.ctx = this.canvas.getContext("2d");

    this.state = this.loadGame();

    // 1. 캐릭터 & 진안 설화·탐관오리·수호령 스프라이트 시트 슬라이서 초기화 (IndexedDB EosaSpriteCache_v2 캐싱)
    this.spriteBank = createHeroSpriteBank(() => {
      if (this.ui) this.ui.renderSpriteIcons();
    });
    this.monsterSpriteBank = createMonsterSpriteBank(() => {
      if (this.ui && this.ui.activeModalId === "modal-guardian") {
        this.ui.refreshOpenModal();
      }
    });

    // 2. 주인공, 마패·수호령 시스템 및 전투 시스템 생성
    this.hero = new Hero(this.spriteBank);
    this.combat = new CombatSystem({
      onMonsterKilled: (monster, exp) => this.onMonsterKilled(monster, exp),
      onLootCollected: (loot) => this.onLootCollected(loot),
      onSpawnMinions: (templateKey, x, y, count) => this.spawnBossMinions(templateKey, x, y, count)
    });
    this.guardianSystem = new GuardianSystem(this);
    this.hero.guardianSystem = this.guardianSystem;

    this.monsters = [];
    this.activeBoss = null;
    this.stageBossKills = 0;
    this.spawnTimer = 0.2;

    // 일일 던전 상태
    this.inDungeon = false;
    this.dungeonTimer = 0;
    this.dungeonEarnedGold = 0;

    // 2.5D 환경 오브젝트 (Y-Sorting 참여)
    this.worldProps = [];

    // 카메라 상태
    this.camera = { x: this.hero.x, y: this.hero.y };

    // 분당 획득 엽전 / 분당 물약 소모량 슬라이딩 윈도우
    this.economyStartTime = performance.now();
    this.goldHistory = [];
    this.potionHistory = [];

    // 초기 스탯 동기화
    this.recalculateHeroStats(false);

    // 3. UI 시스템 연결
    this.ui = new UiSystem(this);

    // 4. 사냥터 환경 및 초기 도깨비 스폰
    this.buildStageEnvironment();
    this.populateInitialMonsters();

    // 리사이즈 및 페이지 종료/새로고침 직전 즉시 저장 바인딩
    this.handleResize();
    window.addEventListener("resize", () => this.handleResize());
    const flushSave = () => this.saveGame();
    window.addEventListener("pagehide", flushSave);
    window.addEventListener("beforeunload", flushSave);
    this.autoSaveAccum = 0;
    this.uiModalRefreshAccum = 0;

    // 메인 루프 시작
    this.lastTimestamp = performance.now();
    requestAnimationFrame((ts) => this.loop(ts));
  }

  getDefaultState() {
    return {
      level: 1,
      exp: 0,
      tier: HERO_CONFIG.tier,
      gold: 550,
      soul: 5,
      potions: 30,
      potionThreshold: 0.65, // 기본값 65%
      stageIndex: 0,
      autoHunt: true,
      autoBoss: false,
      ultAuto: HERO_CONFIG.mapaeSystem.autoCast,
      skillAuto: {
        crescent: true,
        talisman: true,
        thunder: true
      },
      upgrades: {
        atk: 0,
        maxHp: 0,
        accuracy: 0,
        crit: 0,
        agility: 0
      },
      codexInventory: {},
      codexRegistered: {},
      activeBuffs: {
        buckwheat_jelly: 0,
        seongsu_makgeolli: 0,
        black_ginseng_tea: 0
      },
      dungeonDate: getTodayDateString(),
      dungeonTickets: DAILY_DUNGEON.dailyMaxTickets,
      dungeonBestGold: 0,
      bossKills: {},
      geumcheokSeals: 0,
      guardians: {
        equippedId: "guardian_hipmang",
        unlocked: { guardian_hipmang: true, guardian_hyobi: false },
        levels: { guardian_hipmang: 1, guardian_hyobi: 1 },
        hyobiNewlyUnlocked: false
      }
    };
  }

  loadGame() {
    const base = this.getDefaultState();
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return ensureGuardianSaveState(base);
      const parsed = JSON.parse(raw);
      const merged = ensureGuardianSaveState({
        ...base,
        ...parsed,
        skillAuto: { ...base.skillAuto, ...(parsed.skillAuto || {}) },
        upgrades: { ...base.upgrades, ...(parsed.upgrades || {}) },
        codexInventory: { ...(parsed.codexInventory || {}) },
        codexRegistered: { ...(parsed.codexRegistered || {}) },
        activeBuffs: { ...base.activeBuffs, ...(parsed.activeBuffs || {}) }
      });
      // 날짜 변경 시 일일 던전 입장권 3회 초기화
      const today = getTodayDateString();
      if (merged.dungeonDate !== today) {
        merged.dungeonDate = today;
        merged.dungeonTickets = DAILY_DUNGEON.dailyMaxTickets;
      }
      merged.stageIndex = Math.max(0, Math.min(STAGES.length - 1, Number(merged.stageIndex) || 0));
      return merged;
    } catch (_) {
      return base;
    }
  }

  saveGame() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.state));
    } catch (_) {
      // 시크릿 모드/용량 초과 시 무시
    }
  }

  handleResize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this.canvas.width = Math.floor(this.viewW * dpr);
    this.canvas.height = Math.floor(this.viewH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  getCurrentStageDef() {
    return this.inDungeon ? DAILY_DUNGEON : STAGES[this.state.stageIndex];
  }

  recalculateHeroStats(keepHpRatio = true) {
    const computed = computeHeroStats(
      this.state,
      CODEX_ITEMS,
      this.hero ? this.hero.isFever : false,
      this.state.activeBuffs,
      this.hero ? this.hero.activeAccDebuff : 0
    );
    this.hero.syncStats(computed, keepHpRatio);
  }

  resetEconomyTracker() {
    this.economyStartTime = performance.now();
    this.goldHistory.length = 0;
    this.potionHistory.length = 0;
  }

  recordGoldGain(amount) {
    this.goldHistory.push({ t: performance.now(), amount });
  }

  recordPotionUsed() {
    this.potionHistory.push({ t: performance.now(), amount: 1 });
  }

  getPerMinuteRates() {
    const now = performance.now();
    const cutoff = now - 60000;
    while (this.goldHistory.length > 0 && this.goldHistory[0].t < cutoff) {
      this.goldHistory.shift();
    }
    while (this.potionHistory.length > 0 && this.potionHistory[0].t < cutoff) {
      this.potionHistory.shift();
    }

    const elapsedSec = Math.max(6, Math.min(60, (now - this.economyStartTime) / 1000));
    const scaleToMin = 60 / elapsedSec;

    let goldSum = 0;
    for (const g of this.goldHistory) goldSum += g.amount;
    let potSum = 0;
    for (const p of this.potionHistory) potSum += p.amount;

    return {
      goldPerMin: goldSum * scaleToMin,
      potPerMin: potSum * scaleToMin
    };
  }

  changeStage(newIndex, notify = true) {
    const clamped = Math.max(0, Math.min(STAGES.length - 1, newIndex));
    this.inDungeon = false;
    this.state.stageIndex = clamped;
    this.activeBoss = null;
    this.stageBossKills = 0;
    this.monsters.length = 0;
    this.combat.lootDrops.length = 0;
    this.combat.clearStageHazards();
    this.hero.projectiles.length = 0;

    this.hero.x = WORLD_CONFIG.width * 0.5;
    this.hero.y = WORLD_CONFIG.height * 0.5;
    this.camera.x = this.hero.x;
    this.camera.y = this.hero.y;
    if (this.guardianSystem) this.guardianSystem.snapNearHero();

    this.resetEconomyTracker();
    this.buildStageEnvironment();
    this.populateInitialMonsters();
    this.saveGame();

    if (notify && this.ui) {
      const st = STAGES[clamped];
      this.ui.showToast(`📍 [${st.name}] 진입 (권장 명중 ${st.recAccuracy})`);
    }
  }

  /**
   * 사냥터별 2.5D 프로시저럴 오브젝트 배치 (Y-Sorting으로 캐릭터 앞뒤 깊이감 형성)
   */
  buildStageEnvironment() {
    const stage = this.getCurrentStageDef();
    const propType = stage.theme.propType;
    this.worldProps = [];

    // 결정론적 시드 난수로 사냥터 고유 풍경 구성
    let seed = (this.inDungeon ? 999 : (this.state.stageIndex + 1) * 137);
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const count = 34;
    for (let i = 0; i < count; i++) {
      const x = 95 + rand() * (WORLD_CONFIG.width - 190);
      const y = 95 + rand() * (WORLD_CONFIG.height - 190);
      // 중앙 스폰 지점 주변은 약간 비워둠
      if (Math.hypot(x - 800, y - 800) < 115) continue;

      this.worldProps.push({
        x,
        y,
        type: propType,
        scale: 0.85 + rand() * 0.4,
        variant: i % 3
      });
    }
  }

  populateInitialMonsters() {
    const stage = this.getCurrentStageDef();
    const initialCount = Math.floor(stage.maxMonsters * 0.75);
    for (let i = 0; i < initialCount; i++) {
      this.spawnRegularMonster(true);
    }
  }

  spawnRegularMonster(wideSpread = false) {
    const stage = this.getCurrentStageDef();
    if (this.monsters.length >= stage.maxMonsters) return;

    const list = stage.monsters;
    const def = list[Math.floor(Math.random() * list.length)];

    const angle = Math.random() * Math.PI * 2;
    const dist = wideSpread ? (180 + Math.random() * 520) : (320 + Math.random() * 260);
    const pad = 65;
    const x = Math.max(pad, Math.min(WORLD_CONFIG.width - pad, this.hero.x + Math.cos(angle) * dist));
    const y = Math.max(pad, Math.min(WORLD_CONFIG.height - pad, this.hero.y + Math.sin(angle) * dist));

    this.monsters.push(new Monster(def, x, y, false, this.monsterSpriteBank));
  }

  /**
   * 보스 기믹 부하 소환 (백년 호방 여우 분신 3기 / 금두꺼비 흑사또 호위 포졸귀 5기)
   */
  spawnBossMinions(templateKey, originX, originY, count = 3) {
    const def = SUMMON_MONSTER_TEMPLATES[templateKey];
    if (!def) return;
    const pad = 65;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.35;
      const dist = 68 + Math.random() * 32;
      const mx = Math.max(pad, Math.min(WORLD_CONFIG.width - pad, originX + Math.cos(ang) * dist));
      const my = Math.max(pad, Math.min(WORLD_CONFIG.height - pad, originY + Math.sin(ang) * dist));
      this.monsters.push(new Monster(def, mx, my, false, this.monsterSpriteBank));
      this.combat.spawnShockwave(mx, my, 42, def.accent || "#FFD166", 0.28);
    }
  }

  summonStageBoss() {
    if (this.inDungeon || this.activeBoss) return false;
    if (this.stageBossKills < WORLD_CONFIG.bossSummonKills) return false;

    const stage = STAGES[this.state.stageIndex];
    const angle = Math.random() * Math.PI * 2;
    const bx = Math.max(100, Math.min(WORLD_CONFIG.width - 100, this.hero.x + Math.cos(angle) * 230));
    const by = Math.max(100, Math.min(WORLD_CONFIG.height - 100, this.hero.y + Math.sin(angle) * 200));

    const boss = new Monster(stage.boss, bx, by, true, this.monsterSpriteBank);
    this.activeBoss = boss;
    this.monsters.push(boss);
    this.stageBossKills = 0;

    this.combat.spawnShockwave(bx, by, 180, "#D94E34", 0.45);
    this.combat.addCameraShake(7, 0.25);
    this.ui.showToast(`👹 수배 두목 [${boss.name}] 출현!`);
    return true;
  }

  onMonsterKilled(monster, exp) {
    // 경험치 및 레벨업
    this.state.exp += exp;
    let leveledUp = false;
    while (this.state.exp >= getExpRequired(this.state.level)) {
      this.state.exp -= getExpRequired(this.state.level);
      this.state.level += 1;
      leveledUp = true;
    }

    if (leveledUp) {
      this.recalculateHeroStats(false);
      this.combat.spawnShockwave(this.hero.x, this.hero.y, 160, "#FFD166", 0.45);
      this.combat.spawnFloatingText(this.hero.x, this.hero.y - 68, `LEVEL UP! Lv.${this.state.level}`, "#FFD166", 18, true);
      this.ui.showToast(`✨ 레벨 업! 야행어사 Lv.${this.state.level} 달성!`);
    }

    if (!this.inDungeon) {
      if (monster.isBoss && monster === this.activeBoss) {
        this.activeBoss = null;
        this.ui.showToast(`🏆 [${monster.name}] 토벌 성공! 대량의 전리품이 드랍되었습니다!`);
        if (this.guardianSystem) {
          this.guardianSystem.unlockGuardianByBoss(monster.id);
        }
      } else if (!this.activeBoss) {
        this.stageBossKills = Math.min(WORLD_CONFIG.bossSummonKills, this.stageBossKills + 1);
        if (this.state.autoBoss && this.stageBossKills >= WORLD_CONFIG.bossSummonKills) {
          this.summonStageBoss();
        }
      }
    }
  }

  onLootCollected(loot) {
    if (loot.kind === "gold") {
      this.state.gold += loot.amount;
      this.recordGoldGain(loot.amount);
      if (this.inDungeon) {
        this.dungeonEarnedGold += loot.amount;
      }
    } else if (loot.kind === "soul") {
      this.state.soul += loot.amount;
    } else if (loot.kind === "codex" && loot.itemId) {
      this.state.codexInventory[loot.itemId] = (this.state.codexInventory[loot.itemId] || 0) + 1;
    }
  }

  tryUsePotion(isManual = false) {
    if (this.hero.potionCooldown > 0) return false;
    if (this.state.potions <= 0) {
      if (isManual) this.ui.showToast("🧪 홍삼 진액 물약이 없습니다! [주막 상점]에서 보충하세요.");
      return false;
    }
    if (this.hero.hp >= this.hero.maxHp) return false;
    if (!isManual && this.hero.hp / this.hero.maxHp > this.state.potionThreshold) {
      return false;
    }

    this.state.potions -= 1;
    this.hero.potionCooldown = WORLD_CONFIG.potionCooldownSec;
    const healAmount = Math.round(this.hero.maxHp * WORLD_CONFIG.potionHealRatio + WORLD_CONFIG.potionFlatHeal);
    const prevHp = this.hero.hp;
    this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + healAmount);
    const actualHeal = Math.round(this.hero.hp - prevHp);

    this.recordPotionUsed();
    this.combat.spawnFloatingText(this.hero.x, this.hero.y - 54, `+${actualHeal} 홍삼회복`, "#38E4AE", 14, true);
    this.combat.spawnShockwave(this.hero.x, this.hero.y, 58, "#38E4AE", 0.25);
    return true;
  }

  manualCastSkill(skillId) {
    this.hero.castSkill(skillId, this.monsters, this.combat);
  }

  manualTriggerFever() {
    const ok = this.hero.tryTriggerFever(this.combat, () => {
      this.recalculateHeroStats(true);
      this.ui.showFeverBanner();
    });
    if (!ok && !this.hero.isFever) {
      this.ui.showToast("마패 게이지가 아직 가득 차지 않았습니다.");
    }
  }

  /**
   * 체력 0 도달 시 방치가 끊기지 않도록 한 단계 안전한 사냥터로 자동 후퇴,
   * HP 최대 회복 및 2.5초 피격 무적(반투명 점멸) 정비 시간을 부여해 연쇄 후퇴를 방지합니다.
   */
  handleHeroRetreat() {
    if (this.inDungeon) {
      this.recalculateHeroStats(false);
      this.hero.hp = this.hero.maxHp;
      this.hero.grantInvincibility(2.5);
      this.finishDailyDungeon(false);
      this.ui.showToast("체력이 소진되어 일일 던전에서 안전 귀환했습니다. (2.5초 무적 정비)");
      return;
    }

    const prevIdx = this.state.stageIndex;
    const safeIdx = Math.max(0, prevIdx - 1);
    this.recalculateHeroStats(false);
    this.hero.hp = this.hero.maxHp;
    this.hero.grantInvincibility(2.5);
    this.changeStage(safeIdx, false);

    if (prevIdx > 0) {
      this.ui.showToast(`⚠️ 체력 소진! [${STAGES[safeIdx].name}] 후퇴 및 2.5초 무적 정비 후 재개합니다.`);
    } else {
      this.ui.showToast("⚠️ 체력 소진! HP 완전 회복 및 2.5초 무적 정비 후 사냥을 재개합니다.");
    }
  }

  // ===== 스탯 강화 / 승급 / 도감 / 주막 / 일일 던전 액션 =====

  buyUpgrade(upgId) {
    const def = UPGRADE_DEFS.find((u) => u.id === upgId);
    if (!def) return;
    const lv = this.state.upgrades[upgId] || 0;
    if (def.maxLevel && lv >= def.maxLevel) return;

    const cost = getUpgradeCost(def, lv);
    if (this.state.gold < cost.gold || this.state.soul < cost.soul) return;

    this.state.gold -= cost.gold;
    this.state.soul -= cost.soul;
    this.state.upgrades[upgId] = lv + 1;
    this.recalculateHeroStats(true);
    this.saveGame();
  }

  promoteMapaeTier() {
    if (this.guardianSystem) {
      this.guardianSystem.promoteMapae();
    }
  }

  registerCodexItem(itemId) {
    const item = CODEX_ITEMS.find((c) => c.id === itemId);
    if (!item || this.state.codexRegistered[itemId]) return false;
    const owned = this.state.codexInventory[itemId] || 0;
    if (owned < item.reqCount) return false;

    this.state.codexInventory[itemId] = owned - item.reqCount;
    this.state.codexRegistered[itemId] = true;
    this.recalculateHeroStats(true);
    this.saveGame();

    const effectText = item.statText || `${item.statLabel} +${item.bonusValue}`;
    this.combat.spawnFloatingText(
      this.hero.x,
      this.hero.y - 68,
      `도감 달성! ${effectText}`,
      "#38E4AE",
      16,
      true
    );
    this.ui.showToast(`📜 [${item.name}] 도감 등록 완료! 영구 ${effectText} 상승!`);
    return true;
  }

  registerAllAvailableCodex() {
    let count = 0;
    for (const item of CODEX_ITEMS) {
      if (!this.state.codexRegistered[item.id] && (this.state.codexInventory[item.id] || 0) >= item.reqCount) {
        this.state.codexInventory[item.id] -= item.reqCount;
        this.state.codexRegistered[item.id] = true;
        count++;
      }
    }
    if (count > 0) {
      this.recalculateHeroStats(true);
      this.saveGame();
      this.ui.showToast(`📜 총 ${count}종의 도감을 일괄 등록하여 영구 스탯이 상승했습니다!`);
    } else {
      this.ui.showToast("현재 등록 가능한 도감 전리품이 없습니다.");
    }
  }

  buyInnPotion(potPack) {
    if (this.state.gold < potPack.priceGold) return;
    this.state.gold -= potPack.priceGold;
    this.state.potions += potPack.count;
    this.saveGame();
    this.ui.showToast(`🧪 홍삼 진액 ${potPack.count}병 보급 완료! (보유: ${this.state.potions}병)`);
  }

  buyInnFood(food) {
    if (this.state.gold < food.priceGold) return;
    this.state.gold -= food.priceGold;
    this.state.activeBuffs[food.id] = (this.state.activeBuffs[food.id] || 0) + food.durationSec;
    this.recalculateHeroStats(true);
    this.saveGame();
    this.ui.showToast(`${food.emoji} [${food.name}] 적용! (${food.statText})`);
  }

  enterDailyDungeon() {
    if (this.inDungeon || this.state.dungeonTickets <= 0) return false;
    this.state.dungeonTickets -= 1;
    this.inDungeon = true;
    this.dungeonTimer = DAILY_DUNGEON.durationSec;
    this.dungeonEarnedGold = 0;

    this.activeBoss = null;
    this.monsters.length = 0;
    this.combat.lootDrops.length = 0;
    this.combat.clearStageHazards();
    this.hero.x = WORLD_CONFIG.width * 0.5;
    this.hero.y = WORLD_CONFIG.height * 0.5;
    this.hero.hp = this.hero.maxHp;
    if (this.guardianSystem) this.guardianSystem.snapNearHero();

    this.buildStageEnvironment();
    this.populateInitialMonsters();
    this.saveGame();
    this.ui.showToast("🗝️ [탐관의 비밀 내아] 입장! 도망치는 엽전 궤짝 도깨비를 타격해 엽전을 터세요!");
    return true;
  }

  finishDailyDungeon(completedFullTime = true) {
    if (!this.inDungeon) return;
    const earned = this.dungeonEarnedGold;
    if (earned > (this.state.dungeonBestGold || 0)) {
      this.state.dungeonBestGold = earned;
    }
    this.inDungeon = false;
    this.changeStage(this.state.stageIndex, false);
    this.saveGame();

    if (completedFullTime) {
      this.ui.showToast(`🪙 금고 토벌 종료! 총 ${earned.toLocaleString()} 엽전을 수급했습니다!`);
    }
  }

  // ===== 메인 게임 루프 (dt 클램핑, 카메라 추적, Y-Sorting 렌더링) =====

  loop(timestamp) {
    const rawDt = Math.max(0.001, (timestamp - this.lastTimestamp) / 1000);
    this.lastTimestamp = timestamp;

    // 필수 규칙: dt = Math.min(rawDt, 0.05) 클램핑
    const dt = Math.min(rawDt, 0.05);

    this.update(dt);
    this.render();

    requestAnimationFrame((ts) => this.loop(ts));
  }

  update(dt) {
    // 1. 주막 음식 버프 지속시간 차감
    let buffExpired = false;
    for (const key of Object.keys(this.state.activeBuffs)) {
      if (this.state.activeBuffs[key] > 0) {
        this.state.activeBuffs[key] = Math.max(0, this.state.activeBuffs[key] - dt);
        if (this.state.activeBuffs[key] === 0) buffExpired = true;
      }
    }
    if (buffExpired) {
      this.recalculateHeroStats(true);
    }

    // 2. 일일 던전 제한시간 체크
    if (this.inDungeon) {
      this.dungeonTimer -= dt;
      if (this.dungeonTimer <= 0) {
        this.finishDailyDungeon(true);
        return;
      }
    }

    // 3. 히트스톱(35ms) 및 카메라 쉐이크 타이머 갱신
    const wasFever = this.hero.isFever;
    const prevAccDebuff = this.hero.activeAccDebuff;
    this.combat.updateTimers(dt);

    if (this.combat.hitstopTimer <= 0) {
      // 몬스터 리스폰
      const stage = this.getCurrentStageDef();
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = stage.spawnInterval;
        const batch = this.inDungeon ? 3 : 2;
        for (let i = 0; i < batch; i++) {
          this.spawnRegularMonster(false);
        }
      }

      // 주인공 업데이트
      this.hero.update(dt, {
        manualInput: this.ui.getManualMoveVector(),
        autoHunt: this.state.autoHunt,
        skillAutoMap: this.state.skillAuto,
        ultAuto: this.state.ultAuto,
        monsters: this.monsters,
        combatSystem: this.combat,
        onUsePotion: (manual) => this.tryUsePotion(manual),
        onFeverBanner: () => {
          this.recalculateHeroStats(true);
          this.ui.showFeverBanner();
        }
      });

      // 동행 수호령(힙망/효비) 및 5단계 옥마패 관통 검기 업데이트
      if (this.guardianSystem) {
        this.guardianSystem.update(dt);
      }

      // 몬스터 AI, 5대 보스 설화 기믹 업데이트 & 보스 타임아웃 체크
      for (let i = this.monsters.length - 1; i >= 0; i--) {
        const m = this.monsters[i];
        if (m.dead) {
          this.monsters.splice(i, 1);
          continue;
        }
        if (m.isBoss) {
          m.bossLifeTimer -= dt;
          if (m.bossLifeTimer <= 0) {
            this.activeBoss = null;
            this.monsters.splice(i, 1);
            this.ui.showToast("⏳ 보스 토벌 제한시간이 초과되어 도깨비 두목이 안개 속으로 도주했습니다.");
            continue;
          }
        }
        m.update(dt, this.hero, this.monsters, this.combat);
      }

      // 이펙트, 적 장판(수몰 독안개 / 관인 낙하 / 돌탑 낙하) 및 자석 루팅 업데이트
      this.combat.updateWorldEffects(dt, this.hero);

      // 피버 상태 또는 독안개 명중 디버프 변화 시 즉시 스탯 재계산
      if (wasFever !== this.hero.isFever || prevAccDebuff !== this.hero.activeAccDebuff) {
        this.recalculateHeroStats(true);
      }

      // 체력 0 도달 시 안전 사냥터 후퇴
      if (this.hero.hp <= 0) {
        this.handleHeroRetreat();
      }
    } else {
      // 히트스톱 중에는 자석 루팅과 파티클만 부드럽게 진행
      this.combat.updateWorldEffects(dt, this.hero);
    }

    // 4. 카메라 주인공 부드러운(lerp) 추적
    const lerpFactor = 1 - Math.pow(0.0012, dt);
    this.camera.x += (this.hero.x - this.camera.x) * lerpFactor;
    this.camera.y += (this.hero.y - this.camera.y) * lerpFactor;

    // 5. HUD 및 열려 있는 모달(실시간 사냥 반영) 갱신
    this.ui.updateHUD();
    this.uiModalRefreshAccum += dt;
    if (this.uiModalRefreshAccum >= 0.45) {
      this.uiModalRefreshAccum = 0;
      if (this.ui.activeModalId) {
        this.ui.refreshOpenModal();
      }
    }

    // 6. 주기적 localStorage 자동 저장
    this.autoSaveAccum += dt;
    if (this.autoSaveAccum >= 4.0) {
      this.autoSaveAccum = 0;
      this.saveGame();
    }
  }

  render() {
    const ctx = this.ctx;
    const vw = this.viewW;
    const vh = this.viewH;
    const stage = this.getCurrentStageDef();

    ctx.clearRect(0, 0, vw, vh);

    // 월드 내 카메라 클램핑 + 마이크로 쉐이크 오프셋
    let camX = this.camera.x - vw * 0.5;
    let camY = this.camera.y - vh * 0.5;
    if (WORLD_CONFIG.width > vw) {
      camX = Math.max(0, Math.min(WORLD_CONFIG.width - vw, camX));
    } else {
      camX = (WORLD_CONFIG.width - vw) * 0.5;
    }
    if (WORLD_CONFIG.height > vh) {
      camY = Math.max(0, Math.min(WORLD_CONFIG.height - vh, camY));
    } else {
      camY = (WORLD_CONFIG.height - vh) * 0.5;
    }

    camX += this.combat.shakeOffsetX;
    camY += this.combat.shakeOffsetY;

    ctx.save();
    ctx.translate(-camX, -camY);

    // 1. 1600x1600 사냥터 바닥 타일 및 분위기 렌더링
    this.renderWorldGround(ctx, stage.theme, camX, camY, vw, vh);

    // 2. 바닥 충격파 및 드랍 아이템 렌더링
    this.combat.renderGroundEffects(ctx);

    // 3. 2.5D Y-Sorting 렌더링 (주인공 + 수호령 흑망 + 몬스터 + 환경 프롭을 y좌표 기준 오름차순 정렬)
    const renderQueue = [];

    renderQueue.push({
      y: this.hero.y,
      draw: () => this.hero.render(ctx)
    });

    if (this.guardianSystem) {
      renderQueue.push({
        y: this.guardianSystem.y,
        draw: () => this.guardianSystem.renderCompanion(ctx)
      });
    }

    for (const m of this.monsters) {
      if (m.dead) continue;
      // 화면 컬링
      if (m.x < camX - 90 || m.x > camX + vw + 90 || m.y < camY - 110 || m.y > camY + vh + 90) continue;
      renderQueue.push({
        y: m.y,
        draw: () => m.render(ctx)
      });
    }

    for (const p of this.worldProps) {
      if (p.x < camX - 100 || p.x > camX + vw + 100 || p.y < camY - 130 || p.y > camY + vh + 100) continue;
      renderQueue.push({
        y: p.y,
        draw: () => this.renderProp(ctx, p)
      });
    }

    renderQueue.sort((a, b) => a.y - b.y);
    for (const item of renderQueue) {
      item.draw();
    }

    // 4. 검기 슬래시, 수호령 발톱/관통검기, 벼락, 파티클, 데미지/MISS 플로팅 텍스트
    if (this.guardianSystem) {
      this.guardianSystem.renderEffects(ctx);
    }
    this.combat.renderOverlayEffects(ctx);

    ctx.restore();

    // 5. 진안고원 밤안개 비네팅 & 피버 테두리 연출
    this.renderScreenAtmosphere(ctx, vw, vh, stage.theme);
  }

  renderWorldGround(ctx, theme, camX, camY, vw, vh) {
    // 베이스 배경
    ctx.fillStyle = theme.groundBase;
    ctx.fillRect(0, 0, WORLD_CONFIG.width, WORLD_CONFIG.height);

    // 전통 석판 / 고원 지형 패턴 그리드 (화면 가시 영역만 고속 렌더링)
    const tile = 80;
    const startCol = Math.max(0, Math.floor(camX / tile));
    const endCol = Math.min(Math.ceil(WORLD_CONFIG.width / tile), Math.ceil((camX + vw) / tile));
    const startRow = Math.max(0, Math.floor(camY / tile));
    const endRow = Math.min(Math.ceil(WORLD_CONFIG.height / tile), Math.ceil((camY + vh) / tile));

    ctx.fillStyle = theme.groundTile;
    for (let r = startRow; r < endRow; r++) {
      for (let c = startCol; c < endCol; c++) {
        if ((r + c) % 2 === 0) {
          ctx.fillRect(c * tile + 3, r * tile + 3, tile - 6, tile - 6);
        }
      }
    }

    // 중앙 고원 옛길 십자 석조 도로 디테일
    ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
    ctx.fillRect(0, WORLD_CONFIG.height * 0.5 - 52, WORLD_CONFIG.width, 104);
    ctx.fillRect(WORLD_CONFIG.width * 0.5 - 52, 0, 104, WORLD_CONFIG.height);

    // 월드 경계 결계선
    ctx.strokeStyle = theme.accentColor;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, WORLD_CONFIG.width - 36, WORLD_CONFIG.height - 36);
    ctx.globalAlpha = 1;
  }

  renderProp(ctx, p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(p.scale, p.scale);

    // 발밑 그림자
    ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
    ctx.beginPath();
    ctx.ellipse(0, 4, 24, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    if (p.type === "market") {
      // 장터 고개 청사초롱 등롱 기둥
      ctx.fillStyle = "#4A3525";
      ctx.fillRect(-3, -64, 6, 66);
      ctx.fillStyle = "#5C4028";
      ctx.fillRect(-16, -64, 32, 5);
      ctx.shadowColor = "#FF9F1C";
      ctx.shadowBlur = 14;
      ctx.fillStyle = p.variant === 0 ? "#D94E34" : "#26547C";
      ctx.beginPath();
      ctx.roundRect(-17, -56, 14, 18, 4);
      ctx.fill();
      ctx.fillStyle = "#FFD166";
      ctx.beginPath();
      ctx.arc(-10, -47, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.type === "forest") {
      // 하늘 삼나무 숲길 거목
      ctx.fillStyle = "#3B281E";
      ctx.fillRect(-8, -42, 16, 44);
      ctx.fillStyle = "#16423C";
      ctx.beginPath();
      ctx.moveTo(0, -105);
      ctx.lineTo(30, -52);
      ctx.lineTo(-30, -52);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#1F5E55";
      ctx.beginPath();
      ctx.moveTo(0, -82);
      ctx.lineTo(34, -34);
      ctx.lineTo(-34, -34);
      ctx.closePath();
      ctx.fill();
    } else if (p.type === "river") {
      // 수몰 나루 바위와 물억새
      ctx.fillStyle = "#2C3E50";
      ctx.beginPath();
      ctx.ellipse(0, -8, 22, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#56CFE1";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-8, -14);
      ctx.quadraticCurveTo(-16, -36, -12, -48);
      ctx.moveTo(4, -14);
      ctx.quadraticCurveTo(12, -38, 10, -52);
      ctx.stroke();
    } else if (p.type === "cliff") {
      // 구름 벼랑 기암괴석
      ctx.fillStyle = "#3D405B";
      ctx.beginPath();
      ctx.moveTo(-22, 2);
      ctx.lineTo(-14, -48);
      ctx.lineTo(6, -58);
      ctx.lineTo(22, -22);
      ctx.lineTo(18, 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#222436";
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (p.type === "pagoda") {
      // 마이산 천년 돌탑 (원뿔형 석탑)
      const tiers = 5;
      for (let i = 0; i < tiers; i++) {
        const w = 22 - i * 3.5;
        const y = -8 - i * 13;
        ctx.fillStyle = i % 2 === 0 ? "#5C5470" : "#726A85";
        ctx.beginPath();
        ctx.ellipse(0, y, w, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#2A2438";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.fillStyle = "#FFD166";
      ctx.fillRect(-2, -82, 4, 14);
    } else if (p.type === "vault") {
      // 도깨비 엽전 금고 보물 항아리 & 금화 더미
      ctx.shadowColor = "#FFD166";
      ctx.shadowBlur = 10;
      ctx.fillStyle = "#D4A338";
      ctx.beginPath();
      ctx.ellipse(0, -10, 20, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#FFD166";
      ctx.beginPath();
      ctx.arc(-6, -16, 6, 0, Math.PI * 2);
      ctx.arc(6, -15, 6, 0, Math.PI * 2);
      ctx.arc(0, -21, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  renderScreenAtmosphere(ctx, vw, vh, theme) {
    // 외곽 밤안개 비네트
    const grad = ctx.createRadialGradient(vw * 0.5, vh * 0.5, Math.min(vw, vh) * 0.3, vw * 0.5, vh * 0.5, Math.max(vw, vh) * 0.72);
    grad.addColorStop(0, "rgba(0, 0, 0, 0)");
    grad.addColorStop(1, "rgba(7, 10, 18, 0.52)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, vw, vh);

    // 어사출두 피버 중 황금/청염 화면 테두리 오라
    if (this.hero.isFever) {
      ctx.save();
      ctx.strokeStyle = "rgba(255, 209, 102, 0.45)";
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, vw - 8, vh - 8);
      ctx.restore();
    }
  }
}

window.addEventListener("DOMContentLoaded", () => {
  window.__EOSA_GAME__ = new EosaGame();
});
