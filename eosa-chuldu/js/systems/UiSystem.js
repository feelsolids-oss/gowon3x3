import {
  HERO_CONFIG,
  MAPAE_TIERS,
  UPGRADE_DEFS,
  getUpgradeCost,
  getExpRequired
} from "../config/heroConfig.js";
import {
  STAGES,
  INN_SHOP,
  CODEX_ITEMS,
  DAILY_DUNGEON,
  WORLD_CONFIG
} from "../config/gameData.js";
import {
  MAPAE_PROMOTION_SPECS,
  GUARDIAN_SPECS,
  GUARDIAN_MAX_LEVEL,
  getGuardianLevelUpCost,
  getMapaeSpec
} from "./GuardianSystem.js";

export class UiSystem {
  constructor(game) {
    this.game = game;
    this.codexFilter = "all";
    this.guardianTab = "mapae";
    this.activeModalId = null;
    this.feverBannerTimeout = null;

    // 수동 조작 상태 (조이스틱 + WASD)
    this.keysDown = new Set();
    this.joyVec = { x: 0, y: 0 };
    this.joyActive = false;

    this.cacheDom();
    this.ensurePotionEmptyBadge();
    this.populateStageDropdown();
    this.bindEvents();
    this.syncPotionThresholdUI();
    this.renderSpriteIcons();
  }

  ensurePotionEmptyBadge() {
    if (!this.el.btnUsePotion) return;
    let badge = this.el.btnUsePotion.querySelector(".potion-refill-badge");
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "potion-refill-badge hidden";
      badge.textContent = "보충!";
      this.el.btnUsePotion.appendChild(badge);
    }
    this.potionRefillBadge = badge;
  }

  cacheDom() {
    this.el = {
      hudAvatar: document.getElementById("hud-avatar-canvas"),
      hudTierBadge: document.getElementById("hud-tier-badge"),
      hudLevel: document.getElementById("hud-level"),
      hudCp: document.getElementById("hud-cp"),
      hudAcc: document.getElementById("hud-acc"),
      hudHpFill: document.getElementById("hud-hp-fill"),
      hudHpText: document.getElementById("hud-hp-text"),
      hudExpFill: document.getElementById("hud-exp-fill"),
      hudExpText: document.getElementById("hud-exp-text"),

      normalStageControls: document.getElementById("normal-stage-controls"),
      stageSelect: document.getElementById("stage-select"),
      stageAccStatus: document.getElementById("stage-acc-status"),

      dungeonStageControls: document.getElementById("dungeon-stage-controls"),
      dungeonTimerText: document.getElementById("dungeon-timer-text"),
      dungeonGoldText: document.getElementById("dungeon-gold-text"),
      btnExitDungeon: document.getElementById("btn-exit-dungeon"),

      hudGold: document.getElementById("hud-gold"),
      hudSoul: document.getElementById("hud-soul"),
      effGoldMin: document.getElementById("eff-gold-min"),
      effPotMin: document.getElementById("eff-pot-min"),
      effVerdict: document.getElementById("eff-verdict"),

      activeBuffsBar: document.getElementById("active-buffs-bar"),
      bossPanel: document.getElementById("boss-panel"),
      bossGaugeBox: document.getElementById("boss-gauge-box"),
      bossKillCount: document.getElementById("boss-kill-count"),
      bossGaugeFill: document.getElementById("boss-gauge-fill"),
      btnSummonBoss: document.getElementById("btn-summon-boss"),
      chkAutoBoss: document.getElementById("chk-auto-boss"),

      bossActiveBox: document.getElementById("boss-active-box"),
      bossActiveName: document.getElementById("boss-active-name"),
      bossActiveTimer: document.getElementById("boss-active-timer"),
      bossHpFill: document.getElementById("boss-hp-fill"),
      bossHpText: document.getElementById("boss-hp-text"),

      btnOpenGuardian: document.getElementById("btn-open-guardian"),
      btnOpenUpgrade: document.getElementById("btn-open-upgrade"),
      btnOpenCodex: document.getElementById("btn-open-codex"),
      btnOpenInn: document.getElementById("btn-open-inn"),
      btnOpenDungeon: document.getElementById("btn-open-dungeon"),
      guardianBadge: document.getElementById("guardian-badge"),
      upgradeBadge: document.getElementById("upgrade-badge"),
      codexBadge: document.getElementById("codex-badge"),
      dungeonTicketPill: document.getElementById("dungeon-ticket-pill"),

      joystickZone: document.getElementById("joystick-zone"),
      joystickBase: document.getElementById("joystick-base"),
      joystickStick: document.getElementById("joystick-stick"),

      btnUsePotion: document.getElementById("btn-use-potion"),
      potionCount: document.getElementById("potion-count"),
      potionCdOverlay: document.getElementById("potion-cd-overlay"),
      potionPctLabel: document.getElementById("potion-pct-label"),
      potionSlider: document.getElementById("potion-slider"),

      iconSkillSword: document.getElementById("icon-skill-sword"),
      iconSkillTalisman: document.getElementById("icon-skill-talisman"),
      iconUltMapae: document.getElementById("icon-ult-mapae"),
      bannerMapae: document.getElementById("banner-mapae-canvas"),

      btnSkillCrescent: document.getElementById("btn-skill-crescent"),
      btnSkillTalisman: document.getElementById("btn-skill-talisman"),
      btnSkillThunder: document.getElementById("btn-skill-thunder"),

      btnUltMapae: document.getElementById("btn-ult-mapae"),
      ultFillBg: document.getElementById("ult-fill-bg"),
      ultGaugeText: document.getElementById("ult-gauge-text"),
      btnUltAuto: document.getElementById("btn-ult-auto"),

      btnAutoHunt: document.getElementById("btn-auto-hunt"),
      autoStateLabel: document.getElementById("auto-state-label"),

      feverBanner: document.getElementById("fever-banner"),
      feverSubText: document.getElementById("fever-sub-text"),
      toastContainer: document.getElementById("toast-container"),

      modalBackdrop: document.getElementById("modal-backdrop"),
      modalGuardian: document.getElementById("modal-guardian"),
      modalUpgrade: document.getElementById("modal-upgrade"),
      modalCodex: document.getElementById("modal-codex"),
      modalInn: document.getElementById("modal-inn"),
      modalDungeon: document.getElementById("modal-dungeon"),

      guardianModalTabs: document.getElementById("guardian-modal-tabs"),
      guardianResourceBar: document.getElementById("guardian-resource-bar"),
      gtabPanelMapae: document.getElementById("gtab-panel-mapae"),
      gtabPanelPet: document.getElementById("gtab-panel-pet"),

      tierPromoBox: document.getElementById("tier-promo-box"),
      upgradeList: document.getElementById("upgrade-list"),
      codexFilterTabs: document.getElementById("codex-filter-tabs"),
      codexBonusSummary: document.getElementById("codex-bonus-summary"),
      btnCodexRegisterAll: document.getElementById("btn-codex-register-all"),
      codexList: document.getElementById("codex-list"),
      innPotionList: document.getElementById("inn-potion-list"),
      innFoodList: document.getElementById("inn-food-list"),
      modalDungeonTickets: document.getElementById("modal-dungeon-tickets"),
      modalDungeonBest: document.getElementById("modal-dungeon-best"),
      btnEnterDungeon: document.getElementById("btn-enter-dungeon"),
      btnRefillTicket: document.getElementById("btn-refill-ticket")
    };
  }

  populateStageDropdown() {
    this.el.stageSelect.innerHTML = "";
    for (const st of STAGES) {
      const opt = document.createElement("option");
      opt.value = String(st.index);
      opt.textContent = `${st.name} (권장 명중 ${st.recAccuracy})`;
      this.el.stageSelect.appendChild(opt);
    }
    this.el.stageSelect.value = String(this.game.state.stageIndex);
  }

  /**
   * 슬라이싱된 스프라이트를 HUD 아바타 / 스킬 아이콘 / 마패 궁극기 슬롯에 렌더링
   */
  renderSpriteIcons() {
    const sprites = this.game.spriteBank.sprites;

    const drawCentered = (canvas, src, zoom = 1.0, offsetY = 0) => {
      if (!canvas || !src) return;
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const scale = Math.min(canvas.width / src.width, canvas.height / src.height) * zoom;
      const dw = src.width * scale;
      const dh = src.height * scale;
      ctx.drawImage(src, (canvas.width - dw) * 0.5, (canvas.height - dh) * 0.5 + offsetY, dw, dh);
    };

    // 프로필 아바타는 front 상반신 확대
    if (this.el.hudAvatar && sprites.front) {
      const c = this.el.hudAvatar;
      const ctx = c.getContext("2d");
      ctx.clearRect(0, 0, c.width, c.height);
      const s = sprites.front;
      ctx.drawImage(s, 0, 0, s.width, s.height * 0.58, 3, 2, c.width - 6, c.height - 4);
    }

    drawCentered(this.el.iconSkillSword, sprites.sword, 1.08);
    drawCentered(this.el.iconSkillTalisman, sprites.talisman, 1.08);
    drawCentered(this.el.iconUltMapae, sprites.mapae, 1.04);
    drawCentered(this.el.bannerMapae, sprites.mapae, 1.05);
  }

  bindEvents() {
    // 사냥터 이동 드롭다운
    this.el.stageSelect.addEventListener("change", (e) => {
      const idx = Number(e.target.value);
      this.game.changeStage(idx, true);
    });

    // 일일 던전 나가기
    this.el.btnExitDungeon.addEventListener("click", () => {
      this.game.finishDailyDungeon(false);
    });

    // 보스 소환 & 자동 보스
    this.el.btnSummonBoss.addEventListener("click", () => {
      this.game.summonStageBoss();
    });
    this.el.chkAutoBoss.checked = Boolean(this.game.state.autoBoss);
    this.el.chkAutoBoss.addEventListener("change", (e) => {
      this.game.state.autoBoss = e.target.checked;
      this.game.saveGame();
    });

    // 물약 수동 사용 및 자동 사용 % 프리셋 + 슬라이더
    this.el.btnUsePotion.addEventListener("click", () => {
      this.game.tryUsePotion(true);
    });

    document.querySelectorAll(".pct-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pct = Number(btn.dataset.pct);
        this.game.state.potionThreshold = pct;
        this.syncPotionThresholdUI();
        this.game.saveGame();
      });
    });

    this.el.potionSlider.addEventListener("input", (e) => {
      const pct = Number(e.target.value) / 100;
      this.game.state.potionThreshold = pct;
      this.syncPotionThresholdUI();
      this.game.saveGame();
    });

    // 스킬 수동 시전 & AUTO 토글
    this.el.btnSkillCrescent.addEventListener("click", () => this.game.manualCastSkill("crescent"));
    this.el.btnSkillTalisman.addEventListener("click", () => this.game.manualCastSkill("talisman"));
    this.el.btnSkillThunder.addEventListener("click", () => this.game.manualCastSkill("thunder"));

    document.querySelectorAll("[data-skill-toggle]").forEach((btn) => {
      const id = btn.dataset.skillToggle;
      btn.classList.toggle("on", Boolean(this.game.state.skillAuto[id]));
      btn.addEventListener("click", () => {
        this.game.state.skillAuto[id] = !this.game.state.skillAuto[id];
        btn.classList.toggle("on", this.game.state.skillAuto[id]);
        this.game.saveGame();
      });
    });

    // 궁극기 어사출두 버튼 & AUTO 토글
    this.el.btnUltMapae.addEventListener("click", () => {
      this.game.manualTriggerFever();
    });
    this.el.btnUltAuto.classList.toggle("on", Boolean(this.game.state.ultAuto));
    this.el.btnUltAuto.addEventListener("click", () => {
      this.game.state.ultAuto = !this.game.state.ultAuto;
      this.el.btnUltAuto.classList.toggle("on", this.game.state.ultAuto);
      this.game.saveGame();
    });

    // AUTO 자동사냥 토글
    this.syncAutoHuntUI();
    this.el.btnAutoHunt.addEventListener("click", () => {
      this.game.state.autoHunt = !this.game.state.autoHunt;
      this.syncAutoHuntUI();
      this.game.saveGame();
    });

    // 우측 모달 오픈 버튼
    this.el.btnOpenGuardian.addEventListener("click", () => this.openModal("modal-guardian"));
    this.el.btnOpenUpgrade.addEventListener("click", () => this.openModal("modal-upgrade"));
    this.el.btnOpenCodex.addEventListener("click", () => this.openModal("modal-codex"));
    this.el.btnOpenInn.addEventListener("click", () => this.openModal("modal-inn"));
    this.el.btnOpenDungeon.addEventListener("click", () => this.openModal("modal-dungeon"));

    // 마패·수호령 모달 내부 탭 ([마패 승급] / [수호령 관리])
    this.el.guardianModalTabs.querySelectorAll(".filter-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        this.guardianTab = tab.dataset.gtab;
        this.el.guardianModalTabs.querySelectorAll(".filter-tab").forEach((t) => {
          t.classList.toggle("active", t === tab);
        });
        this.renderGuardianModal();
      });
    });

    // 모달 닫기
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => this.closeModal());
    });
    this.el.modalBackdrop.addEventListener("click", (e) => {
      if (e.target === this.el.modalBackdrop) this.closeModal();
    });

    // 도감 필터 탭 ([전체] [명중] [공격력] [최대체력])
    this.el.codexFilterTabs.querySelectorAll(".filter-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        this.codexFilter = tab.dataset.filter;
        this.el.codexFilterTabs.querySelectorAll(".filter-tab").forEach((t) => {
          t.classList.toggle("active", t === tab);
        });
        this.renderCodexModal();
      });
    });

    this.el.btnCodexRegisterAll.addEventListener("click", () => {
      this.game.registerAllAvailableCodex();
      this.renderCodexModal();
    });

    // 일일 던전 입장 & 티켓 보충
    this.el.btnEnterDungeon.addEventListener("click", () => {
      if (this.game.enterDailyDungeon()) {
        this.closeModal();
      }
    });
    this.el.btnRefillTicket.addEventListener("click", () => {
      this.game.state.dungeonTickets = Math.min(5, (this.game.state.dungeonTickets || 0) + 1);
      this.game.saveGame();
      this.renderDungeonModal();
      this.showToast("🗝️ 도깨비 엽전 금고 입장권이 +1 보충되었습니다.");
    });

    // 가상 조이스틱 (마우스 + 터치) & WASD 키보드 바인딩
    this.bindJoystickAndKeyboard();
  }

  bindJoystickAndKeyboard() {
    const base = this.el.joystickBase;
    const stick = this.el.joystickStick;
    const maxRadius = 32;

    const updateStickFromPointer = (clientX, clientY) => {
      const rect = base.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRadius) {
        dx = (dx / dist) * maxRadius;
        dy = (dy / dist) * maxRadius;
      }
      stick.style.transform = `translate(${dx}px, ${dy}px)`;
      this.joyVec.x = dx / maxRadius;
      this.joyVec.y = dy / maxRadius;
    };

    const resetStick = () => {
      this.joyActive = false;
      this.joyVec.x = 0;
      this.joyVec.y = 0;
      stick.style.transform = "translate(0px, 0px)";
      base.classList.remove("active");
    };

    base.addEventListener("pointerdown", (e) => {
      this.joyActive = true;
      base.classList.add("active");
      base.setPointerCapture(e.pointerId);
      updateStickFromPointer(e.clientX, e.clientY);
    });

    base.addEventListener("pointermove", (e) => {
      if (!this.joyActive) return;
      updateStickFromPointer(e.clientX, e.clientY);
    });

    base.addEventListener("pointerup", resetStick);
    base.addEventListener("pointercancel", resetStick);

    window.addEventListener("keydown", (e) => {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT")) return;
      const code = e.code;
      if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(code)) {
        this.keysDown.add(code);
      } else if (code === "Digit1") {
        this.game.manualCastSkill("crescent");
      } else if (code === "Digit2") {
        this.game.manualCastSkill("talisman");
      } else if (code === "Digit3") {
        this.game.manualCastSkill("thunder");
      } else if (code === "KeyQ") {
        this.game.tryUsePotion(true);
      } else if (code === "Space") {
        e.preventDefault();
        this.game.manualTriggerFever();
      } else if (code === "Escape" && this.activeModalId) {
        this.closeModal();
      }
    });

    window.addEventListener("keyup", (e) => {
      this.keysDown.delete(e.code);
    });

    window.addEventListener("blur", () => {
      this.keysDown.clear();
      resetStick();
    });
  }

  getManualMoveVector() {
    if (this.joyActive) {
      return this.joyVec;
    }
    let kx = 0;
    let ky = 0;
    if (this.keysDown.has("KeyA") || this.keysDown.has("ArrowLeft")) kx -= 1;
    if (this.keysDown.has("KeyD") || this.keysDown.has("ArrowRight")) kx += 1;
    if (this.keysDown.has("KeyW") || this.keysDown.has("ArrowUp")) ky -= 1;
    if (this.keysDown.has("KeyS") || this.keysDown.has("ArrowDown")) ky += 1;

    if (kx !== 0 || ky !== 0) {
      this.el.joystickStick.style.transform = `translate(${kx * 22}px, ${ky * 22}px)`;
    } else if (!this.joyActive) {
      this.el.joystickStick.style.transform = "translate(0px, 0px)";
    }
    return { x: kx, y: ky };
  }

  syncPotionThresholdUI() {
    const pct = Math.round(this.game.state.potionThreshold * 100);
    this.el.potionPctLabel.textContent = `${pct}%`;
    this.el.potionSlider.value = String(pct);
    document.querySelectorAll(".pct-btn").forEach((btn) => {
      const bPct = Math.round(Number(btn.dataset.pct) * 100);
      btn.classList.toggle("active", bPct === pct);
    });
  }

  syncAutoHuntUI() {
    const on = Boolean(this.game.state.autoHunt);
    this.el.btnAutoHunt.classList.toggle("active", on);
    this.el.autoStateLabel.textContent = on ? "자동사냥 중" : "수동 조작";
  }

  showFeverBanner() {
    if (this.el.feverSubText && this.game.guardianSystem) {
      const gSpec = this.game.guardianSystem.getEquippedSpec();
      this.el.feverSubText.textContent = gSpec.id === "guardian_hyobi"
        ? "마패 발동 · 범바위 호랑이 효비 뇌전 포효!"
        : "마패 발동 · 청염 흑마 힙망 관통 질주!";
    }
    this.el.feverBanner.classList.remove("hidden");
    if (this.feverBannerTimeout) clearTimeout(this.feverBannerTimeout);
    this.feverBannerTimeout = setTimeout(() => {
      this.el.feverBanner.classList.add("hidden");
    }, 2800);
  }

  showToast(message) {
    const container = this.el.toastContainer;
    if (!container) return;

    // 최대 2개까지만 유지 (새 알림 추가 시 가장 오래된 알림 즉시 제거)
    while (container.children.length >= 2) {
      container.firstElementChild.remove();
    }

    const div = document.createElement("div");
    div.className = "toast-msg";
    div.textContent = message;
    container.appendChild(div);
    setTimeout(() => {
      if (div.parentNode) div.remove();
    }, 2400);
  }

  openModal(modalId) {
    this.activeModalId = modalId;
    this.el.modalBackdrop.classList.remove("hidden");
    [
      this.el.modalGuardian,
      this.el.modalUpgrade,
      this.el.modalCodex,
      this.el.modalInn,
      this.el.modalDungeon
    ].forEach((m) => {
      if (m) m.classList.toggle("hidden", m.id !== modalId);
    });
    this.refreshOpenModal();
  }

  closeModal() {
    this.activeModalId = null;
    this.el.modalBackdrop.classList.add("hidden");
  }

  refreshOpenModal() {
    if (!this.activeModalId) return;
    if (this.activeModalId === "modal-guardian") this.renderGuardianModal();
    else if (this.activeModalId === "modal-upgrade") this.renderUpgradeModal();
    else if (this.activeModalId === "modal-codex") this.renderCodexModal();
    else if (this.activeModalId === "modal-inn") this.renderInnModal();
    else if (this.activeModalId === "modal-dungeon") this.renderDungeonModal();
  }

  renderGuardianModal() {
    const st = this.game.state;
    const gs = this.game.guardianSystem;
    const seals = st.geumcheokSeals || 0;
    this.el.guardianResourceBar.textContent =
      `🪙 ${st.gold.toLocaleString()} | 🔥 혼불 ${st.soul.toLocaleString()} | 🎖️ 금척 마패 인장 ${seals}개`;

    const isMapaeTab = this.guardianTab === "mapae";
    this.el.gtabPanelMapae.classList.toggle("hidden", !isMapaeTab);
    this.el.gtabPanelPet.classList.toggle("hidden", isMapaeTab);

    if (isMapaeTab) {
      const curTier = st.tier || 1;
      const promo = gs.checkNextPromotionStatus();
      let html = `<div class="mapae-tier-list">`;

      for (const spec of MAPAE_PROMOTION_SPECS) {
        const isCurrent = spec.tier === curTier;
        const isNext = spec.tier === curTier + 1;
        const isDone = spec.tier < curTier;

        let reqHtml = "";
        if (isNext) {
          reqHtml = `<div class="req-checklist">${promo.checks
            .map((c) => `<span class="req-chip ${c.ok ? "ok" : "fail"}">${c.ok ? "✓" : "•"} ${c.label}</span>`)
            .join("")}</div>`;
        } else if (spec.tier > curTier + 1) {
          const parts = [`Lv.${spec.reqLevel}`];
          if (spec.reqBossName) parts.push(`${spec.reqBossName} 처치`);
          if (spec.sealCost > 0) parts.push(`금척 마패 인장 ${spec.sealCost}개`);
          if (spec.reqCodexCount > 0) parts.push(`도감 ${spec.reqCodexCount}종 등록`);
          if (spec.goldCost > 0) parts.push(`엽전 ${spec.goldCost.toLocaleString()}`);
          if (spec.soulCost > 0) parts.push(`혼불 ${spec.soulCost}`);
          reqHtml = `<div class="item-desc">승급 조건: ${parts.join(" · ")}</div>`;
        }

        let rightCtrl = "";
        if (isCurrent) {
          rightCtrl = `<span class="stat-pill acc-pill">현재 품계</span>`;
        } else if (isDone) {
          rightCtrl = `<span class="stat-pill cp-pill">달성 완료</span>`;
        } else if (isNext) {
          rightCtrl = `<button id="btn-exec-mapae-promo" class="gold-btn" ${promo.canPromote ? "" : "disabled"}>마패 승급</button>`;
        } else {
          rightCtrl = `<button class="gold-btn small" disabled>잠김</button>`;
        }

        html += `
          <div class="mapae-tier-row ${isCurrent ? "current" : isNext ? "next" : ""}">
            <div>
              <div class="item-title">${spec.tier}단계 · ${spec.name}</div>
              <div class="item-stat-highlight">${spec.bonusSummary}</div>
              <div class="item-desc">연출 진화: ${spec.auraDesc}</div>
              ${reqHtml}
            </div>
            <div>${rightCtrl}</div>
          </div>
        `;
      }
      html += `</div>`;
      this.el.gtabPanelMapae.innerHTML = html;

      const btnPromo = document.getElementById("btn-exec-mapae-promo");
      if (btnPromo) {
        btnPromo.addEventListener("click", () => {
          gs.promoteMapae();
          this.renderGuardianModal();
        });
      }
    } else {
      if (st.guardians.hyobiNewlyUnlocked) {
        st.guardians.hyobiNewlyUnlocked = false;
        this.game.saveGame();
      }

      this.el.gtabPanelPet.innerHTML = `<div class="guardian-grid" id="guardian-cards-wrap"></div>`;
      const wrap = document.getElementById("guardian-cards-wrap");

      for (const spec of Object.values(GUARDIAN_SPECS)) {
        const unlocked = Boolean(st.guardians.unlocked[spec.id]);
        const equipped = st.guardians.equippedId === spec.id;
        const lv = st.guardians.levels[spec.id] || 1;
        const isMaxLv = lv >= GUARDIAN_MAX_LEVEL;
        const lvCost = getGuardianLevelUpCost(lv);
        const canLvUp = unlocked && !isMaxLv && st.soul >= lvCost;
        const canSoulUnlock = !unlocked && spec.unlockSoulCost > 0 && st.soul >= spec.unlockSoulCost;

        const card = document.createElement("div");
        card.className = `guardian-card ${equipped ? "equipped" : ""}`;

        let btnRowHtml = "";
        if (unlocked) {
          btnRowHtml = `
            <div class="guardian-btn-row">
              <button class="gold-btn" data-equip-g="${spec.id}" ${equipped ? "disabled" : ""}>
                ${equipped ? "✓ 동행 장착 중" : "동행 교체"}
              </button>
              <button class="sub-btn" data-lvup-g="${spec.id}" ${canLvUp ? "" : "disabled"}>
                ${isMaxLv ? "최대 레벨 (Lv.20)" : `영력 강화 (🔥 ${lvCost})`}
              </button>
            </div>
          `;
        } else {
          btnRowHtml = `
            <div class="item-desc" style="color:#ffd166;">해금 조건: ${spec.unlockDesc}</div>
            <div class="guardian-btn-row">
              <button class="gold-btn" data-unlock-g="${spec.id}" ${canSoulUnlock ? "" : "disabled"}>
                혼불 ${spec.unlockSoulCost}개로 즉시 소환 해금
              </button>
            </div>
          `;
        }

        card.innerHTML = `
          <div class="item-card-top">
            <div class="guardian-portrait-wrap">
              <canvas width="72" height="72" data-g-canvas="${spec.spriteKey}"></canvas>
            </div>
            <div>
              <div class="item-title">${spec.name} <span style="color:#FFD166">Lv.${lv}</span></div>
              <div class="item-desc">${spec.title}</div>
              <div class="item-stat-highlight">장착 패시브: ${spec.passiveText}</div>
            </div>
          </div>
          <div class="guardian-skill-box">
            <div>⚡ <strong>자동 보조기:</strong> ${spec.assistText}</div>
            <div>🔥 <strong>출두 합동기:</strong> ${spec.feverText}</div>
          </div>
          ${btnRowHtml}
        `;

        wrap.appendChild(card);

        // 추출된 수호령 스프라이트 초상화 렌더링
        const pCanvas = card.querySelector(`[data-g-canvas="${spec.spriteKey}"]`);
        const srcSprite = this.game.monsterSpriteBank ? this.game.monsterSpriteBank.sprites[spec.spriteKey] : null;
        if (pCanvas && srcSprite) {
          const pCtx = pCanvas.getContext("2d");
          pCtx.clearRect(0, 0, pCanvas.width, pCanvas.height);
          const sc = Math.min(pCanvas.width / srcSprite.width, pCanvas.height / srcSprite.height) * 0.94;
          const dw = srcSprite.width * sc;
          const dh = srcSprite.height * sc;
          pCtx.drawImage(srcSprite, (pCanvas.width - dw) * 0.5, (pCanvas.height - dh) * 0.5, dw, dh);
        }

        const btnEquip = card.querySelector(`[data-equip-g="${spec.id}"]`);
        if (btnEquip) {
          btnEquip.addEventListener("click", () => {
            gs.equipGuardian(spec.id);
            this.renderGuardianModal();
          });
        }

        const btnLvUp = card.querySelector(`[data-lvup-g="${spec.id}"]`);
        if (btnLvUp) {
          btnLvUp.addEventListener("click", () => {
            gs.levelUpGuardian(spec.id);
            this.renderGuardianModal();
          });
        }

        const btnUnlock = card.querySelector(`[data-unlock-g="${spec.id}"]`);
        if (btnUnlock) {
          btnUnlock.addEventListener("click", () => {
            gs.unlockHyobiWithSoul();
            this.renderGuardianModal();
          });
        }
      }
    }
  }

  renderUpgradeModal() {
    const st = this.game.state;
    const curSpec = getMapaeSpec(st.tier || 1);
    const promo = this.game.guardianSystem.checkNextPromotionStatus();

    this.el.tierPromoBox.innerHTML = `
      <div>
        <div class="item-title">🎖️ 현재 마패 품계: <span style="color:#FFD166">${curSpec.tier}단계 · ${curSpec.name}</span></div>
        <div class="item-desc">${curSpec.bonusSummary} (${curSpec.auraDesc})</div>
      </div>
      <button id="btn-jump-guardian-modal" class="gold-btn small">
        ${promo.canPromote ? "마패 승급 가능!" : "마패·수호령 관리"}
      </button>
    `;
    const btnJump = document.getElementById("btn-jump-guardian-modal");
    if (btnJump) {
      btnJump.addEventListener("click", () => {
        this.guardianTab = "mapae";
        this.el.guardianModalTabs.querySelectorAll(".filter-tab").forEach((t) => {
          t.classList.toggle("active", t.dataset.gtab === "mapae");
        });
        this.openModal("modal-guardian");
      });
    }

    this.el.upgradeList.innerHTML = "";
    for (const def of UPGRADE_DEFS) {
      const lv = st.upgrades[def.id] || 0;
      const isMax = def.maxLevel && lv >= def.maxLevel;
      const cost = getUpgradeCost(def, lv);
      const canBuy = !isMax && st.gold >= cost.gold && st.soul >= cost.soul;

      const card = document.createElement("div");
      card.className = "item-card";
      card.innerHTML = `
        <div class="item-card-top">
          <div class="item-emoji">${def.emoji}</div>
          <div>
            <div class="item-title">${def.name} <span style="color:#FFD166">Lv.${lv}</span></div>
            <div class="item-desc">${def.desc}</div>
            <div class="item-stat-highlight">현재 보너스: +${Number((lv * def.perLevel).toFixed(2))} ${def.unit}</div>
          </div>
        </div>
        <button class="gold-btn" ${canBuy ? "" : "disabled"}>
          ${isMax ? "최대 단련 완료" : `단련 (🪙 ${cost.gold.toLocaleString()}${cost.soul > 0 ? ` · 🔥 ${cost.soul}` : ""})`}
        </button>
      `;
      card.querySelector("button").addEventListener("click", () => {
        this.game.buyUpgrade(def.id);
        this.renderUpgradeModal();
      });
      this.el.upgradeList.appendChild(card);
    }
  }

  renderCodexModal() {
    const st = this.game.state;
    const bonuses = this.game.hero.stats.codexBonuses;
    const extraParts = [];
    if (bonuses.critRate > 0) extraParts.push(`💥 치명 +${Math.round(bonuses.critRate * 100)}%`);
    if (bonuses.def > 0) extraParts.push(`🛡️ 방어 +${bonuses.def}`);
    const extraText = extraParts.length > 0 ? ` | ${extraParts.join(" | ")}` : "";

    this.el.codexBonusSummary.textContent =
      `도감 합산: 🎯 명중 +${bonuses.accuracy} | ⚔️ 공격력 +${bonuses.atk} | ❤️ 최대체력 +${bonuses.maxHp}${extraText}`;

    const filtered = CODEX_ITEMS.filter((item) => {
      if (this.codexFilter === "all") return true;
      const b = item.bonuses || {};
      return Boolean(b[this.codexFilter] || item.statType === this.codexFilter);
    });

    this.el.codexList.innerHTML = "";
    for (const item of filtered) {
      const owned = st.codexInventory[item.id] || 0;
      const isReg = Boolean(st.codexRegistered[item.id]);
      const canReg = !isReg && owned >= item.reqCount;
      const effectLabel = item.statText || `${item.statLabel} +${item.bonusValue}`;

      const card = document.createElement("div");
      card.className = `codex-card ${isReg ? "registered" : canReg ? "can-register" : ""}`;
      card.innerHTML = `
        <div class="item-card-top">
          <div class="item-emoji">${item.emoji}</div>
          <div>
            <div class="item-title">${item.name}</div>
            <div class="item-desc">${item.desc}</div>
            <div class="item-stat-highlight">영구 효과: ${effectLabel}</div>
          </div>
        </div>
        <div class="codex-meta">
          <span>획득처: ${item.stageLabel}</span>
          <span>보유: <strong>${owned} / ${item.reqCount}</strong></span>
        </div>
        <button class="gold-btn small" ${canReg ? "" : "disabled"}>
          ${isReg ? "✓ 도감 등록 완료" : canReg ? "도감 등록하기!" : `수집 중 (${owned}/${item.reqCount})`}
        </button>
      `;

      if (canReg) {
        card.querySelector("button").addEventListener("click", () => {
          this.game.registerCodexItem(item.id);
          this.renderCodexModal();
        });
      }
      this.el.codexList.appendChild(card);
    }
  }

  renderInnModal() {
    const st = this.game.state;
    this.el.innPotionList.innerHTML = "";
    for (const pot of INN_SHOP.potions) {
      const canBuy = st.gold >= pot.priceGold;
      const card = document.createElement("div");
      card.className = "item-card";
      card.innerHTML = `
        <div class="item-card-top">
          <div class="item-emoji">${pot.emoji}</div>
          <div>
            <div class="item-title">${pot.name}</div>
            <div class="item-desc">${pot.desc}</div>
          </div>
        </div>
        <button class="gold-btn" ${canBuy ? "" : "disabled"}>보급 구매 (🪙 ${pot.priceGold.toLocaleString()})</button>
      `;
      card.querySelector("button").addEventListener("click", () => {
        this.game.buyInnPotion(pot);
        this.renderInnModal();
      });
      this.el.innPotionList.appendChild(card);
    }

    this.el.innFoodList.innerHTML = "";
    for (const food of INN_SHOP.foods) {
      const canBuy = st.gold >= food.priceGold;
      const remain = Math.ceil(st.activeBuffs[food.id] || 0);
      const card = document.createElement("div");
      card.className = "item-card";
      card.innerHTML = `
        <div class="item-card-top">
          <div class="item-emoji">${food.emoji}</div>
          <div>
            <div class="item-title">${food.name}</div>
            <div class="item-desc">${food.desc}</div>
            <div class="item-stat-highlight">${food.statText} ${remain > 0 ? `(남은 ${remain}초)` : ""}</div>
          </div>
        </div>
        <button class="gold-btn" ${canBuy ? "" : "disabled"}>
          ${remain > 0 ? "시간 연장 구매" : "주문 및 즉시 시식"} (🪙 ${food.priceGold.toLocaleString()})
        </button>
      `;
      card.querySelector("button").addEventListener("click", () => {
        this.game.buyInnFood(food);
        this.renderInnModal();
      });
      this.el.innFoodList.appendChild(card);
    }
  }

  renderDungeonModal() {
    const st = this.game.state;
    this.el.modalDungeonTickets.textContent = `${st.dungeonTickets} / ${DAILY_DUNGEON.dailyMaxTickets}회`;
    this.el.modalDungeonBest.textContent = (st.dungeonBestGold || 0).toLocaleString();
    this.el.btnEnterDungeon.disabled = st.dungeonTickets <= 0 || this.game.inDungeon;
  }

  /**
   * 매 프레임(또는 주기적) 실시간 HUD 업데이트
   */
  updateHUD() {
    const g = this.game;
    const st = g.state;
    const hero = g.hero;
    const stats = hero.stats;

    // 1. 좌측 프로필 및 HP / EXP 바
    this.el.hudTierBadge.textContent = stats.tierInfo.badgeText || stats.tierInfo.name;
    this.el.hudLevel.textContent = `Lv.${st.level}`;
    this.el.hudCp.textContent = `전투력 ${stats.combatPower.toLocaleString()}`;
    this.el.hudAcc.textContent = `명중 ${stats.accuracy}`;

    const hpPct = Math.max(0, Math.min(100, (hero.hp / hero.maxHp) * 100));
    this.el.hudHpFill.style.width = `${hpPct}%`;
    this.el.hudHpText.textContent = `${Math.ceil(hero.hp).toLocaleString()} / ${hero.maxHp.toLocaleString()}`;

    const reqExp = getExpRequired(st.level);
    const expPct = Math.max(0, Math.min(100, (st.exp / reqExp) * 100));
    this.el.hudExpFill.style.width = `${expPct}%`;
    this.el.hudExpText.textContent = `EXP ${Math.floor(expPct)}%`;

    // 2. 중앙 사냥터 vs 권장 명중 상태 / 일일 던전 타이머
    if (g.inDungeon) {
      this.el.normalStageControls.classList.add("hidden");
      this.el.dungeonStageControls.classList.remove("hidden");
      this.el.bossPanel.classList.add("hidden");
      this.el.dungeonTimerText.textContent = `${Math.max(0, g.dungeonTimer).toFixed(1)}초`;
      this.el.dungeonGoldText.textContent = `+${g.dungeonEarnedGold.toLocaleString()} 엽전`;
    } else {
      this.el.normalStageControls.classList.remove("hidden");
      this.el.dungeonStageControls.classList.add("hidden");
      this.el.bossPanel.classList.remove("hidden");

      const stage = STAGES[st.stageIndex];
      if (Number(this.el.stageSelect.value) !== st.stageIndex) {
        this.el.stageSelect.value = String(st.stageIndex);
      }

      const accDiff = stats.accuracy - stage.recAccuracy;
      if (accDiff >= 0) {
        this.el.stageAccStatus.className = "acc-status-tag ok";
        this.el.stageAccStatus.textContent = `권장 명중 ${stage.recAccuracy} (쾌적)`;
      } else if (accDiff >= -14) {
        this.el.stageAccStatus.className = "acc-status-tag warn";
        this.el.stageAccStatus.textContent = `권장 명중 ${stage.recAccuracy} (다소 빗나감)`;
      } else {
        this.el.stageAccStatus.className = "acc-status-tag danger";
        this.el.stageAccStatus.textContent = `권장 명중 ${stage.recAccuracy} (명중 부족!)`;
      }
    }

    // 3. 재화 및 분당 효율 지표
    this.el.hudGold.textContent = st.gold.toLocaleString();
    this.el.hudSoul.textContent = st.soul.toLocaleString();

    const { goldPerMin, potPerMin } = g.getPerMinuteRates();
    this.el.effGoldMin.textContent = Math.round(goldPerMin).toLocaleString();
    this.el.effPotMin.textContent = potPerMin.toFixed(1);

    const potCostPerMin = potPerMin * 12; // 물약 1병 약 12엽전 기준 수지타산 비교
    if (goldPerMin >= potCostPerMin * 1.5 || potPerMin < 0.5) {
      this.el.effVerdict.className = "eff-verdict good";
      this.el.effVerdict.textContent = "흑자 사냥";
    } else {
      this.el.effVerdict.className = "eff-verdict bad";
      this.el.effVerdict.textContent = "물약 과소모";
    }

    // 4. 보스 소환 게이지 및 보스 HP 바
    if (!g.inDungeon) {
      if (g.activeBoss && !g.activeBoss.dead) {
        this.el.bossGaugeBox.classList.add("hidden");
        this.el.bossActiveBox.classList.remove("hidden");
        this.el.bossActiveName.textContent = g.activeBoss.name;
        this.el.bossActiveTimer.textContent = `${Math.max(0, g.activeBoss.bossLifeTimer).toFixed(1)}s`;
        const bPct = Math.max(0, Math.min(100, (g.activeBoss.hp / g.activeBoss.maxHp) * 100));
        this.el.bossHpFill.style.width = `${bPct}%`;
        this.el.bossHpText.textContent = `${Math.ceil(g.activeBoss.hp).toLocaleString()} / ${g.activeBoss.maxHp.toLocaleString()}`;
      } else {
        this.el.bossGaugeBox.classList.remove("hidden");
        this.el.bossActiveBox.classList.add("hidden");
        const kills = Math.min(WORLD_CONFIG.bossSummonKills, g.stageBossKills);
        this.el.bossKillCount.textContent = `${kills} / ${WORLD_CONFIG.bossSummonKills}`;
        this.el.bossGaugeFill.style.width = `${(kills / WORLD_CONFIG.bossSummonKills) * 100}%`;
        const ready = kills >= WORLD_CONFIG.bossSummonKills;
        this.el.btnSummonBoss.disabled = !ready;
        this.el.btnSummonBoss.classList.toggle("ready", ready);
        this.el.btnSummonBoss.textContent = ready ? "보스 소환!" : "보스 소환";
      }
    }

    // 5. 활성 주막 음식 버프 표시
    this.renderBuffChips(st.activeBuffs);

    // 6. 우측 메뉴 알림 배지 ([마패·수호령] 승급/해금 가능 배지 및 [도감] 등록 가능 배지)
    const hasGuardianAlert = g.guardianSystem ? g.guardianSystem.hasMenuNotification() : false;
    this.el.guardianBadge.classList.toggle("hidden", !hasGuardianAlert);
    this.el.upgradeBadge.classList.add("hidden");

    const hasCodexReady = CODEX_ITEMS.some(
      (item) => !st.codexRegistered[item.id] && (st.codexInventory[item.id] || 0) >= item.reqCount
    );
    this.el.codexBadge.classList.toggle("hidden", !hasCodexReady);
    this.el.dungeonTicketPill.textContent = `${st.dungeonTickets}/${DAILY_DUNGEON.dailyMaxTickets}`;

    // 7. 하단 독: 물약(고갈 시 붉은 점멸 + 보충! 배지) / 스킬 쿨타임 / 마패 게이지
    const isPotionEmpty = st.potions <= 0;
    this.el.potionCount.textContent = `x${st.potions}`;
    this.el.btnUsePotion.classList.toggle("potion-empty", isPotionEmpty);
    if (this.potionRefillBadge) {
      this.potionRefillBadge.classList.toggle("hidden", !isPotionEmpty);
    }
    const potCdPct = (hero.potionCooldown / WORLD_CONFIG.potionCooldownSec) * 100;
    this.el.potionCdOverlay.style.height = `${Math.max(0, Math.min(100, potCdPct))}%`;

    this.updateSkillCooldownUI("crescent", 5.0);
    this.updateSkillCooldownUI("talisman", 8.0);
    this.updateSkillCooldownUI("thunder", 12.0);

    if (hero.isFever) {
      const fPct = (hero.feverTimer / HERO_CONFIG.mapaeSystem.feverDurationSec) * 100;
      this.el.ultFillBg.style.height = `${fPct}%`;
      this.el.ultGaugeText.textContent = `${hero.feverTimer.toFixed(1)}s`;
      this.el.btnUltMapae.classList.remove("ready");
      this.el.btnUltMapae.classList.add("fever");
    } else {
      const gPct = Math.floor((hero.mapaeGauge / HERO_CONFIG.mapaeSystem.maxGauge) * 100);
      this.el.ultFillBg.style.height = `${gPct}%`;
      this.el.ultGaugeText.textContent = `${gPct}%`;
      this.el.btnUltMapae.classList.remove("fever");
      this.el.btnUltMapae.classList.toggle("ready", gPct >= 100);
    }
  }

  updateSkillCooldownUI(skillId, maxCd) {
    const rem = this.game.hero.skillCooldowns[skillId] || 0;
    const overlay = document.getElementById(`cd-${skillId}`);
    const txt = document.getElementById(`cd-text-${skillId}`);
    if (!overlay || !txt) return;
    if (rem > 0.05) {
      overlay.style.height = `${Math.min(100, (rem / maxCd) * 100)}%`;
      txt.classList.remove("hidden");
      txt.textContent = rem.toFixed(1);
    } else {
      overlay.style.height = "0%";
      txt.classList.add("hidden");
    }
  }

  renderBuffChips(activeBuffs) {
    const activeList = INN_SHOP.foods.filter((f) => (activeBuffs[f.id] || 0) > 0.2);
    if (activeList.length === 0) {
      if (this.el.activeBuffsBar.innerHTML !== "") this.el.activeBuffsBar.innerHTML = "";
      return;
    }
    this.el.activeBuffsBar.innerHTML = activeList
      .map((f) => {
        const sec = Math.ceil(activeBuffs[f.id]);
        const mm = String(Math.floor(sec / 60)).padStart(2, "0");
        const ss = String(sec % 60).padStart(2, "0");
        return `<div class="buff-chip">${f.emoji} <span>${f.name.split(" ")[1] || f.name}</span> <strong>${mm}:${ss}</strong></div>`;
      })
      .join("");
  }
}
