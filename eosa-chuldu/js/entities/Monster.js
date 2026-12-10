import { WORLD_CONFIG } from "../config/gameData.js";

let NEXT_MONSTER_UID = 1;

// 원본 시트 이미지에서 오른쪽을 바라보고 그려진 스프라이트 목록 (왼쪽 이동 시 좌우 반전)
const NATURAL_FACING_RIGHT = new Set([
  "dokkaebi_broom",
  "dokkaebi_fox",
  "monster_ajeon",
  "monster_imugi",
  "monster_satto",
  "monster_warrior"
]);

export class Monster {
  constructor(def, x, y, isBoss = false, spriteBank = null) {
    this.uid = NEXT_MONSTER_UID++;
    this.def = def;
    this.id = def.id;
    this.type = def.type || def.id;
    this.name = def.name;
    this.titleTag = def.titleTag || "";
    this.color = def.color || "#6c757d";
    this.accent = def.accent || "#ffd166";
    this.isBoss = isBoss;
    this.spriteBank = spriteBank;

    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.facingX = -1;

    this.maxHp = def.hp;
    this.hp = def.hp;
    this.atk = def.atk;
    this.evasion = def.evasion;
    this.speed = def.speed;
    this.bossScale = isBoss ? (def.bossScale || 2.0) : (def.bossScale || 1.0);
    this.radius = def.radius || (isBoss ? 36 : 18);
    this.knockbackImmune = Boolean(def.knockbackImmune);

    // 원거리 몬스터(자색 도깨비불) 및 도주형 보너스 몬스터(엽전 궤짝 도깨비) 플래그
    this.isRanged = Boolean(def.isRanged);
    this.attackRange = def.attackRange || 0;
    this.isMimic = Boolean(def.isMimic);

    this.dead = false;
    this.hitFlashTimer = 0;
    this.stunTimer = 0;
    this.attackCooldown = 0.5 + Math.random() * 0.4;
    this.animSeed = Math.random() * 10;

    // 보스 특수 문구 및 취약 상태(외다리 씨름꾼 균형 상실 +30% 피해)
    this.calloutText = "";
    this.calloutTimer = 0;
    this.vulnerableTimer = 0;

    // 5대 설화 보스 패턴 타이머 및 트리거
    this.pattern = def.pattern || null;
    this.patternCooldown = this.getInitialPatternCooldown();
    this.secondaryCooldown = 10.0; // 대도깨비 왕 10초 주기 금척 뇌전 파동
    this.telegraphTimer = 0;
    this.telegraphType = null;
    this.dashTimer = 0;
    this.chargeDirX = 0;
    this.chargeDirY = 0;
    this.foxClonesSummoned = false;
    this.sattoGuardsSummoned = false;

    // 보스 제한시간 (여유 있게 55초 부여)
    this.bossLifeTimer = isBoss ? 55.0 : 0;

    // 도주형 미믹 방향 전환 보조 시드
    this.fleeJitterAngle = (Math.random() - 0.5) * 0.8;
  }

  getInitialPatternCooldown() {
    if (this.pattern === "ssireum_charge") return 3.2;
    if (this.pattern === "imugi_poison_mist") return 3.8;
    if (this.pattern === "satto_seal_drop") return 3.5;
    if (this.pattern === "king_pagoda_thunder") return 4.0;
    return 4.5;
  }

  showCallout(text, duration = 2.0) {
    this.calloutText = text;
    this.calloutTimer = duration;
  }

  applyStun(seconds) {
    this.stunTimer = Math.max(this.stunTimer, seconds);
    this.telegraphTimer = 0;
    this.dashTimer = 0;
  }

  applyKnockback(dirX, dirY, force) {
    if (this.knockbackImmune || force <= 0) return;
    this.vx += dirX * force * 16;
    this.vy += dirY * force * 16;
  }

  /**
   * 피격 처리: 0.08초 화이트 플래시 및 외다리 씨름꾼 균형 상실 시 받는 피해 +30% 적용
   */
  takeDamage(amount) {
    const vulnMult = this.vulnerableTimer > 0 ? 1.30 : 1.0;
    const dmg = Math.max(1, Math.round(amount * vulnMult));
    this.hp = Math.max(0, this.hp - dmg);
    this.hitFlashTimer = 0.08;
    if (this.hp <= 0) {
      this.dead = true;
    }
    return dmg;
  }

  update(dt, hero, allMonsters, combatSystem) {
    if (this.dead) return;
    this.animSeed += dt;

    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.calloutTimer > 0) this.calloutTimer = Math.max(0, this.calloutTimer - dt);
    if (this.vulnerableTimer > 0) this.vulnerableTimer = Math.max(0, this.vulnerableTimer - dt);

    // 넉백 물리 감쇠
    if (Math.abs(this.vx) > 0.5 || Math.abs(this.vy) > 0.5) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.vx *= Math.pow(0.0015, dt);
      this.vy *= Math.pow(0.0015, dt);
    } else {
      this.vx = 0;
      this.vy = 0;
    }

    // 기절 중이면 행동 정지
    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.clampToWorld();
      return;
    }

    // 외다리 씨름꾼 돌진 직후 1.5초 균형 상실 상태(무방비 비틀거림)
    if (this.vulnerableTimer > 0) {
      this.clampToWorld();
      return;
    }

    const dx = hero.x - this.x;
    const dy = hero.y - this.y;
    const dist = Math.hypot(dx, dy) || 1;

    // 1. 일일 던전 보너스 몬스터: 엽전 궤짝 도깨비 (공격 안 함 + 도주형)
    if (this.isMimic) {
      this.updateMimicFlee(dt, hero, dx, dy, dist);
      return;
    }

    if (Math.abs(dx) > 6) {
      this.facingX = dx > 0 ? 1 : -1;
    }

    // 2. 진안 설화 5대 보스 고유 전투 기믹 실행
    if (this.isBoss && this.pattern) {
      const handledByGimmick = this.updateBossGimmicks(dt, hero, dx, dy, dist, combatSystem);
      if (handledByGimmick) {
        this.clampToWorld();
        return;
      }
    }

    // 3. 몬스터 간 몰이사냥 간격 유지(Separation)
    let sepX = 0;
    let sepY = 0;
    for (const other of allMonsters) {
      if (other === this || other.dead) continue;
      const ox = this.x - other.x;
      const oy = this.y - other.y;
      const od = Math.hypot(ox, oy);
      const minSep = (this.radius + other.radius) * 0.92;
      if (od > 0 && od < minSep) {
        const push = (minSep - od) / minSep;
        sepX += (ox / od) * push * 1.3;
        sepY += (oy / od) * push * 1.3;
      }
    }

    // 4. 원거리 몬스터 (1-2 자색 도깨비불 & 백년 둔갑 호방 여우 견제탄)
    if (this.isRanged || this.type === "dokkaebi_fox") {
      const desiredRange = this.isBoss ? 175 : (this.attackRange || 210);
      if (dist > desiredRange) {
        const mx = dx / dist + sepX;
        const my = dy / dist + sepY;
        const mLen = Math.hypot(mx, my) || 1;
        this.x += (mx / mLen) * this.speed * dt;
        this.y += (my / mLen) * this.speed * dt;
      } else {
        this.x += sepX * 35 * dt;
        this.y += sepY * 35 * dt;
      }

      if (dist <= desiredRange + 35 && this.attackCooldown <= 0) {
        this.attackCooldown = this.isBoss ? 1.35 : 1.65;
        combatSystem.spawnEnemyProjectile({
          x: this.x,
          y: this.y - 22,
          targetX: hero.x,
          targetY: hero.y - 16,
          speed: 255,
          dmg: this.atk,
          color: "#C77DFF"
        });
      }
      this.clampToWorld();
      return;
    }

    // 5. 일반 근접 추격 및 타격
    const attackReach = this.radius + hero.hurtboxRadius + 10;
    if (dist > attackReach) {
      const mx = dx / dist + sepX;
      const my = dy / dist + sepY;
      const mLen = Math.hypot(mx, my) || 1;
      this.x += (mx / mLen) * this.speed * dt;
      this.y += (my / mLen) * this.speed * dt;
    } else {
      this.x += sepX * 35 * dt;
      this.y += sepY * 35 * dt;
      if (this.attackCooldown <= 0) {
        this.attackCooldown = 1.15;
        const dealt = hero.takeDamage(this.atk);
        if (dealt > 0) {
          combatSystem.spawnFloatingText(hero.x + (Math.random() * 16 - 8), hero.y - 46, `-${dealt}`, "#FF758F", 13, false);
        }
      }
    }

    this.clampToWorld();
  }

  /**
   * 엽전 궤짝 도깨비 도주 AI (벽면 코너에 몰리면 중앙 방향으로 우회 질주)
   */
  updateMimicFlee(dt, hero, dx, dy, dist) {
    let fleeAngle = Math.atan2(-dy, -dx) + Math.sin(this.animSeed * 2.5) * 0.45 + this.fleeJitterAngle;
    const margin = 160;
    if (
      this.x < margin ||
      this.x > WORLD_CONFIG.width - margin ||
      this.y < margin ||
      this.y > WORLD_CONFIG.height - margin
    ) {
      const toCenterAngle = Math.atan2(WORLD_CONFIG.height * 0.5 - this.y, WORLD_CONFIG.width * 0.5 - this.x);
      fleeAngle = toCenterAngle + (dx > 0 ? -0.55 : 0.55);
    }

    const spd = dist < 240 ? this.speed * 1.18 : this.speed * 0.85;
    const vx = Math.cos(fleeAngle) * spd;
    const vy = Math.sin(fleeAngle) * spd;
    if (Math.abs(vx) > 4) this.facingX = vx > 0 ? 1 : -1;

    this.x += vx * dt;
    this.y += vy * dt;
    this.clampToWorld();
  }

  /**
   * 5대 보스 설화 전투 기믹 처리
   */
  updateBossGimmicks(dt, hero, dx, dy, dist, combatSystem) {
    // [1-2 보스] 백년 둔갑 호방 여우: HP 40% 미만 시 자색 도깨비불 분신 3마리 소환
    if (this.pattern === "fox_illusion" && !this.foxClonesSummoned && this.hp / this.maxHp < 0.40) {
      this.foxClonesSummoned = true;
      this.showCallout("둔갑술! 진위를 가려보거라!", 2.8);
      combatSystem.spawnShockwave(this.x, this.y, 175, "#C77DFF", 0.45);
      combatSystem.spawnFloatingText(this.x, this.y - 90, "둔갑술! (분신 3기 소환)", "#E0AAFF", 16, true);
      combatSystem.requestMinionSummon("monster_fire_clone", this.x, this.y, 3);
    }

    // [1-4 보스] 금두꺼비 흑사또: HP 50% 이하 시 호위 포졸귀 5마리 소환
    if (this.pattern === "satto_seal_drop" && !this.sattoGuardsSummoned && this.hp / this.maxHp <= 0.50) {
      this.sattoGuardsSummoned = true;
      this.showCallout("포졸들은 듣거라! 어사를 막아라!", 2.8);
      combatSystem.spawnShockwave(this.x, this.y, 190, "#D94E34", 0.45);
      combatSystem.spawnFloatingText(this.x, this.y - 96, "포졸귀 5기 호위 소환!", "#FFD166", 16, true);
      combatSystem.requestMinionSummon("monster_pojol_guard", this.x, this.y, 5);
    }

    // 예고 동작(Telegraph) 진행 중
    if (this.telegraphTimer > 0) {
      this.telegraphTimer -= dt;
      if (this.telegraphTimer <= 0) {
        if (this.telegraphType === "ssireum_charge") {
          // 들배지기 돌진 개시
          this.dashTimer = 0.48;
        } else if (this.telegraphType === "imugi_poison_mist") {
          // 수몰 독안개 장판 생성 (반경 130px, 초당 25 피해 + 5초간 명중 -30)
          combatSystem.spawnPoisonMistZone({
            x: this.x,
            y: this.y,
            radius: 130,
            duration: 5.0,
            dps: 25
          });
          this.showCallout("수몰 독안개! 눈앞이 흐려질 것이다!", 2.2);
        }
        this.telegraphType = null;
      }
      return true;
    }

    // [1-1 보스] 외다리 씨름꾼 들배지기 돌진 중 -> 종료 시 1.5초 외다리 균형 상실(받는 피해 +30%)
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.x += this.chargeDirX * (this.speed * 3.9) * dt;
      this.y += this.chargeDirY * (this.speed * 3.9) * dt;

      const curDist = Math.hypot(hero.x - this.x, hero.y - this.y);
      if (curDist <= this.radius + hero.hurtboxRadius + 12 && this.attackCooldown <= 0) {
        this.attackCooldown = 0.65;
        const dealt = hero.takeDamage(this.atk * 1.6);
        if (dealt > 0) {
          combatSystem.spawnFloatingText(hero.x, hero.y - 56, `들배지기! -${dealt}`, "#FF595E", 16, true);
          combatSystem.addCameraShake(7, 0.2);
        }
      }

      if (this.dashTimer <= 0 && this.pattern === "ssireum_charge") {
        this.vulnerableTimer = 1.5;
        this.showCallout("으악! 외다리 균형 상실! (받는 피해 +30%)", 1.5);
        combatSystem.spawnFloatingText(this.x, this.y - 84, "균형 상실! 피해 +30%", "#FFD166", 15, true);
      }
      return true;
    }

    // [1-5 보스] 금척을 삼킨 대도깨비 왕: 10초 주기 금척의 뇌전 파동
    if (this.pattern === "king_pagoda_thunder") {
      this.secondaryCooldown -= dt;
      if (this.secondaryCooldown <= 0 && dist < 380) {
        this.secondaryCooldown = 10.0;
        this.showCallout("금척의 뇌전 파동!", 2.2);
        combatSystem.spawnThunderWaveHazard({
          x: this.x,
          y: this.y,
          radius: 215,
          delay: 0.85,
          dmg: Math.round(this.atk * 1.65)
        });
      }
    }

    // 주 패턴 쿨타임 체크
    this.patternCooldown -= dt;
    if (this.patternCooldown <= 0 && dist < 380) {
      if (this.pattern === "ssireum_charge") {
        // 4.5초 주기 붉은 예고선 후 들배지기 돌진
        this.patternCooldown = 4.5;
        this.telegraphTimer = 0.72;
        this.telegraphType = "ssireum_charge";
        this.chargeDirX = dx / dist;
        this.chargeDirY = dy / dist;
        this.showCallout("들배지기 돌진!", 1.3);
        return true;
      }

      if (this.pattern === "imugi_poison_mist") {
        // 6초 주기 반경 130px 붉은 안개 예고 후 수몰 독안개 장판
        this.patternCooldown = 6.0;
        this.telegraphTimer = 0.78;
        this.telegraphType = "imugi_poison_mist";
        this.showCallout("용담의 붉은 물안개가 피어오른다...", 1.5);
        return true;
      }

      if (this.pattern === "satto_seal_drop") {
        // 5초 주기 주인공 위치에 붉은 도장 원형 예고 후 거대 관인 낙하 (광역 피해 + 1.2초 기절)
        this.patternCooldown = 5.0;
        this.showCallout("수탈 관인 낙하! 어명을 거역하느냐!", 1.8);
        combatSystem.spawnSealStrikeHazard({
          x: hero.x,
          y: hero.y,
          radius: 86,
          delay: 0.88,
          dmg: Math.round(this.atk * 1.75),
          stunSec: 1.2
        });
        return false;
      }

      if (this.pattern === "king_pagoda_thunder") {
        // 6초 주기 무작위 3곳 붉은 원 예고 후 천지 돌탑 낙하 (피해 + 1.0초 기절)
        this.patternCooldown = 6.0;
        this.showCallout("천지 돌탑 낙하!", 1.8);
        for (let i = 0; i < 3; i++) {
          const offsetR = i === 0 ? 22 : 95 + Math.random() * 65;
          const ang = Math.random() * Math.PI * 2;
          const tx = Math.max(70, Math.min(WORLD_CONFIG.width - 70, hero.x + Math.cos(ang) * offsetR));
          const ty = Math.max(70, Math.min(WORLD_CONFIG.height - 70, hero.y + Math.sin(ang) * offsetR));
          combatSystem.spawnPagodaDropHazard({
            x: tx,
            y: ty,
            radius: 74,
            delay: 0.90 + i * 0.12,
            dmg: Math.round(this.atk * 1.6),
            stunSec: 1.0
          });
        }
        return false;
      }
    }

    return false;
  }

  clampToWorld() {
    const pad = 44;
    this.x = Math.max(pad, Math.min(WORLD_CONFIG.width - pad, this.x));
    this.y = Math.max(pad, Math.min(WORLD_CONFIG.height - pad, this.y));
  }

  rollDrops() {
    const [minG, maxG] = this.def.gold || [10, 18];
    const goldAmount = Math.floor(minG + Math.random() * (maxG - minG + 1));
    let soulCount = 0;
    if (this.isBoss && this.def.soulCount) {
      soulCount = this.def.soulCount;
    } else if (Math.random() < (this.def.soulChance || 0)) {
      soulCount = 1;
    }

    const codexDrops = [];
    if (Array.isArray(this.def.drops)) {
      for (const dr of this.def.drops) {
        if (Math.random() < dr.chance) {
          codexDrops.push(dr.itemId);
        }
      }
    }

    return {
      exp: this.def.exp || 15,
      goldAmount,
      soulCount,
      codexDrops
    };
  }

  render(ctx) {
    if (this.dead) return;

    // 1. 보스 자체 바닥 예고선 (외다리 씨름꾼 돌진 트랙 / 이무기 130px 붉은 안개 예고)
    if (this.telegraphTimer > 0) {
      ctx.save();
      if (this.telegraphType === "ssireum_charge") {
        const ang = Math.atan2(this.chargeDirY, this.chargeDirX);
        ctx.translate(this.x, this.y);
        ctx.rotate(ang);
        ctx.fillStyle = "rgba(217, 78, 52, 0.30)";
        ctx.strokeStyle = "rgba(255, 95, 75, 0.92)";
        ctx.lineWidth = 2.5;
        ctx.fillRect(0, -this.radius * 0.85, 245, this.radius * 1.7);
        ctx.strokeRect(0, -this.radius * 0.85, 245, this.radius * 1.7);
      } else if (this.telegraphType === "imugi_poison_mist") {
        ctx.translate(this.x, this.y);
        ctx.scale(1, 0.62);
        ctx.fillStyle = "rgba(217, 78, 52, 0.24)";
        ctx.strokeStyle = "rgba(255, 77, 109, 0.9)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 130, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. 발밑 45도 탑다운 부감 그림자 & 보스 붉은 오라
    ctx.save();
    if (this.isBoss) {
      const pulse = 1 + Math.sin(this.animSeed * 5) * 0.06;
      ctx.strokeStyle = this.vulnerableTimer > 0
        ? "rgba(255, 209, 102, 0.92)"
        : "rgba(220, 53, 69, 0.78)";
      ctx.fillStyle = "rgba(180, 30, 45, 0.18)";
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(
        this.x,
        this.y + 5,
        this.radius * 1.38 * pulse,
        this.radius * 0.62 * pulse,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(0, 0, 0, 0.46)";
    ctx.beginPath();
    ctx.ellipse(this.x, this.y + 4, this.radius * 1.02, this.radius * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 3. 추출 스프라이트 렌더링 (보스 1.8x ~ 2.4x 스케일 + 0.08초 화이트 플래시)
    const bob = this.vulnerableTimer > 0
      ? 0
      : Math.abs(Math.sin(this.animSeed * (this.isMimic ? 11 : 6.2))) * (this.isBoss ? 5 : 4);
    const wobbleTilt = this.vulnerableTimer > 0
      ? Math.sin(this.animSeed * 26) * 0.16
      : Math.sin(this.animSeed * 6.2) * 0.035;

    const useFlash = this.hitFlashTimer > 0;
    const baseHeight = (this.type === "monster_golem" || this.type === "monster_pagoda" || this.type === "monster_warrior")
      ? 84
      : 76;
    const drawH = baseHeight * this.bossScale;

    if (this.type === "monster_fire") {
      this.renderGhostFireWisp(ctx, bob, useFlash);
    } else {
      const bank = this.spriteBank;
      const sprite = bank
        ? (useFlash ? bank.whiteFlashes[this.type] : bank.sprites[this.type])
        : null;

      if (sprite) {
        const drawW = (sprite.width / sprite.height) * drawH;
        const naturalRight = NATURAL_FACING_RIGHT.has(this.type);
        const shouldFlip = naturalRight ? this.facingX < 0 : this.facingX > 0;

        ctx.save();
        ctx.translate(this.x, this.y - bob);
        if (shouldFlip && this.type !== "monster_king") {
          ctx.scale(-1, 1);
        }
        ctx.rotate(wobbleTilt);

        if (this.isBoss && !useFlash) {
          ctx.shadowColor = this.vulnerableTimer > 0 ? "#FFD166" : "rgba(217, 78, 52, 0.65)";
          ctx.shadowBlur = 12;
        } else if (this.isMimic && !useFlash) {
          ctx.shadowColor = "#FFD166";
          ctx.shadowBlur = 10;
        }

        ctx.drawImage(sprite, -drawW * 0.5, -drawH + 10, drawW, drawH);
        ctx.restore();
      }
    }

    const headTopY = this.y - drawH + 4;

    // 4. 상태이상 (기절 / 외다리 균형 상실) 표시
    if (this.stunTimer > 0) {
      ctx.save();
      ctx.fillStyle = "#FFD166";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 3;
      ctx.strokeText("✦ 기절 ✦", this.x, headTopY - 12);
      ctx.fillText("✦ 기절 ✦", this.x, headTopY - 12);
      ctx.restore();
    } else if (this.vulnerableTimer > 0) {
      ctx.save();
      ctx.font = "900 12px sans-serif";
      ctx.textAlign = "center";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 3;
      ctx.strokeText("💫 균형 상실! (피해 +30%)", this.x, headTopY - 14);
      ctx.fillStyle = "#FFD166";
      ctx.fillText("💫 균형 상실! (피해 +30%)", this.x, headTopY - 14);
      ctx.restore();
    }

    // 5. 체력바 및 보스 이름·특수 문구 표시
    if (this.hp < this.maxHp || this.isBoss || this.isMimic) {
      const bw = this.isBoss ? 88 : 42;
      const bh = this.isBoss ? 8 : 5;
      const bx = this.x - bw * 0.5;
      const by = headTopY - 4;
      const ratio = Math.max(0, this.hp / this.maxHp);

      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.76)";
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = this.isMimic ? "#FFD166" : (this.isBoss ? "#FF4D6D" : "#EF476F");
      ctx.fillRect(bx, by, bw * ratio, bh);

      if (this.isBoss || this.titleTag) {
        ctx.textAlign = "center";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(8, 12, 20, 0.92)";

        if (this.titleTag) {
          ctx.font = "700 10px sans-serif";
          ctx.strokeText(`<${this.titleTag}>`, this.x, by - 19);
          ctx.fillStyle = "#FF9F1C";
          ctx.fillText(`<${this.titleTag}>`, this.x, by - 19);
        }

        ctx.font = "900 12px sans-serif";
        ctx.strokeText(this.name, this.x, by - 6);
        ctx.fillStyle = "#FFD166";
        ctx.fillText(this.name, this.x, by - 6);
      }
      ctx.restore();
    }

    // 6. 보스 기믹 대사 말풍선(Callout)
    if (this.calloutTimer > 0 && this.calloutText) {
      ctx.save();
      const cy = headTopY - 36;
      ctx.font = "900 12px sans-serif";
      ctx.textAlign = "center";
      const tw = ctx.measureText(this.calloutText).width + 18;
      ctx.fillStyle = "rgba(17, 22, 34, 0.9)";
      ctx.strokeStyle = "#FF4D6D";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(this.x - tw * 0.5, cy - 13, tw, 20, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#FFF3C4";
      ctx.fillText(this.calloutText, this.x, cy + 1);
      ctx.restore();
    }
  }

  /**
   * 1-2 자색 도깨비불(monster_fire) 생동감 있는 귀화 셰이딩 + 공전 불티 파티클 3개
   */
  renderGhostFireWisp(ctx, bob, useFlash) {
    const t = this.animSeed;
    const cx = this.x;
    const cy = this.y - 22 - bob;
    const sway = Math.sin(t * 7.5) * 4.5;
    const sway2 = Math.cos(t * 10.2) * 3.2;

    ctx.save();
    ctx.translate(cx, cy);

    // 후면 궤도 공전 불티 (y < 0 구간)
    for (let i = 0; i < 3; i++) {
      const ang = t * 4.4 + (Math.PI * 2 * i) / 3;
      const sinA = Math.sin(ang);
      if (sinA >= 0) continue;
      const ox = Math.cos(ang) * 23;
      const oy = sinA * 9 - Math.cos(t * 5 + i) * 3;
      ctx.fillStyle = useFlash ? "#FFFFFF" : (i === 1 ? "#72EFDD" : "#E0AAFF");
      ctx.beginPath();
      ctx.arc(ox, oy, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 외곽 청자색 귀화 광원 그라디언트
    if (!useFlash) {
      const aura = ctx.createRadialGradient(0, -2, 4, 0, -4, 34);
      aura.addColorStop(0, "rgba(199, 125, 255, 0.55)");
      aura.addColorStop(0.55, "rgba(114, 9, 183, 0.28)");
      aura.addColorStop(0.82, "rgba(72, 202, 228, 0.14)");
      aura.addColorStop(1, "rgba(58, 12, 163, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -4, 34, 0, Math.PI * 2);
      ctx.fill();
    }

    // 외곽 청자색 일렁이는 불꽃 장막
    ctx.shadowColor = useFlash ? "#FFFFFF" : "#9D4EDD";
    ctx.shadowBlur = 14;
    ctx.fillStyle = useFlash ? "#FFFFFF" : "#5A189A";
    ctx.beginPath();
    ctx.moveTo(sway, -34 + sway2 * 0.5);
    ctx.bezierCurveTo(22, -20, 21, 12, 0, 16);
    ctx.bezierCurveTo(-21, 12, -22, -20, sway, -34 + sway2 * 0.5);
    ctx.fill();

    // 중간 보랏빛 코어 (#C77DFF)
    ctx.fillStyle = useFlash ? "#FFFFFF" : "#C77DFF";
    ctx.beginPath();
    ctx.moveTo(sway * 0.6, -24 - sway2 * 0.4);
    ctx.bezierCurveTo(15, -13, 14, 8, 0, 12);
    ctx.bezierCurveTo(-14, 8, -15, -13, sway * 0.6, -24 - sway2 * 0.4);
    ctx.fill();

    // 내부 백자색 핵 & 귀화 눈매
    ctx.fillStyle = useFlash ? "#FFFFFF" : "#F5E6FF";
    ctx.beginPath();
    ctx.arc(0, 1, 7.5, 0, Math.PI * 2);
    ctx.fill();

    if (!useFlash) {
      ctx.fillStyle = "#240046";
      ctx.beginPath();
      ctx.ellipse(-3.6, 1, 1.8, 2.6, -0.2, 0, Math.PI * 2);
      ctx.ellipse(3.6, 1, 1.8, 2.6, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 전면 궤도 공전 불티 파티클 (y >= 0 구간)
    for (let i = 0; i < 3; i++) {
      const ang = t * 4.4 + (Math.PI * 2 * i) / 3;
      const sinA = Math.sin(ang);
      if (sinA < 0) continue;
      const ox = Math.cos(ang) * 23;
      const oy = sinA * 9 - Math.cos(t * 5 + i) * 3;
      ctx.shadowColor = i === 1 ? "#48CAE4" : "#E0AAFF";
      ctx.shadowBlur = 8;
      ctx.fillStyle = useFlash ? "#FFFFFF" : (i === 1 ? "#72EFDD" : "#F3D5FF");
      ctx.beginPath();
      ctx.arc(ox, oy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
