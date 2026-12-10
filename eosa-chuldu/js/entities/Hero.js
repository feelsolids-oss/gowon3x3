import { HERO_CONFIG, HERO_SKILLS } from "../config/heroConfig.js";
import { WORLD_CONFIG } from "../config/gameData.js";

const BAGUA_TRIGRAMS = ["☰", "☱", "☲", "☳", "☴", "☵", "☶", "☷"];

export class Hero {
  constructor(spriteBank) {
    this.spriteBank = spriteBank;
    this.x = WORLD_CONFIG.width * 0.5;
    this.y = WORLD_CONFIG.height * 0.5;
    this.hurtboxRadius = HERO_CONFIG.combat.hurtboxRadius;

    // 4방향 & 상태 머신: IDLE | CHASE | ATTACK | SKILL_CAST | FEVER_CHULDU
    this.state = "IDLE";
    this.facing = "down"; // down | up | left | right
    this.aimAngle = Math.PI * 0.5;

    // 스탯 및 체력
    this.stats = null;
    this.hp = HERO_CONFIG.baseStats.maxHp;
    this.maxHp = HERO_CONFIG.baseStats.maxHp;

    // 평타 3연격 & 쿨타임
    this.comboIndex = 0;
    this.comboResetTimer = 0;
    this.attackCooldown = 0;
    this.attackAnimTimer = 0;
    this.skillCastTimer = 0;

    // 피격 화이트 플래시 (경직 없음!) & 후퇴 직후 정비 무적 타이머 & 보스 기믹 상태이상
    this.hitFlashTimer = 0;
    this.invincibleTimer = 0;
    this.stunTimer = 0;
    this.accDebuffTimer = 0;
    this.accDebuffValue = 0;

    // 물약 쿨타임
    this.potionCooldown = 0;

    // 도술 스킬 쿨타임
    this.skillCooldowns = {
      crescent: 0,
      talisman: 0,
      thunder: 0
    };

    // 마패 게이지 & 어사출두 피버
    this.mapaeGauge = 0;
    this.feverTimer = 0;
    this.baguaAngle = 0;

    // 이동 바운스 & 잔상 타이머
    this.walkTime = 0;
    this.isMoving = false;
    this.afterimageTimer = 0;
    this.afterimages = [];

    // 오방 부적 투사체 배열
    this.projectiles = [];

    // GuardianSystem 참조 (마패 진화 오라 & 힙망/효비 합동기 연동)
    this.guardianSystem = null;
  }

  syncStats(computedStats, healRatioKeep = true) {
    const prevMax = this.maxHp || computedStats.maxHp;
    this.stats = computedStats;
    this.maxHp = computedStats.maxHp;
    if (healRatioKeep) {
      const ratio = prevMax > 0 ? this.hp / prevMax : 1;
      this.hp = Math.min(this.maxHp, Math.max(1, Math.round(this.maxHp * ratio)));
    } else {
      this.hp = this.maxHp;
    }
  }

  get isFever() {
    return this.feverTimer > 0;
  }

  updateFacingFromVector(dx, dy) {
    if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return;
    this.aimAngle = Math.atan2(dy, dx);
    if (Math.abs(dx) >= Math.abs(dy) * 0.85) {
      this.facing = dx < 0 ? "left" : "right";
    } else {
      this.facing = dy < 0 ? "up" : "down";
    }
  }

  grantInvincibility(seconds = 2.5) {
    this.invincibleTimer = Math.max(this.invincibleTimer, seconds);
    this.hitFlashTimer = 0;
    this.stunTimer = 0;
  }

  applyStun(seconds) {
    if (this.invincibleTimer > 0) return;
    this.stunTimer = Math.max(this.stunTimer, seconds);
  }

  applyAccDebuff(amount = 30, seconds = 5.0) {
    if (this.invincibleTimer > 0) return false;
    const wasActive = this.accDebuffTimer > 0;
    this.accDebuffValue = amount;
    this.accDebuffTimer = Math.max(this.accDebuffTimer, seconds);
    return !wasActive;
  }

  get activeAccDebuff() {
    return this.accDebuffTimer > 0 ? this.accDebuffValue : 0;
  }

  /**
   * 주인공 피격 처리: 공격이나 이동이 절대 끊기지 않으며(No Hit Stun) 0.08초 화이트 플래시만 점멸
   * 도감 방어력(def) 차감 및 후퇴 정비 무적(invincibleTimer > 0) 무시 적용
   */
  takeDamage(amount, ignoreDef = false) {
    if (this.invincibleTimer > 0) return 0;
    const def = ignoreDef ? 0 : (this.stats ? this.stats.def || 0 : 0);
    const dmg = Math.max(1, Math.round(amount - def));
    this.hp = Math.max(0, this.hp - dmg);
    this.hitFlashTimer = 0.08;
    return dmg;
  }

  addMapaeGauge(amount) {
    if (this.isFever) return;
    this.mapaeGauge = Math.min(HERO_CONFIG.mapaeSystem.maxGauge, this.mapaeGauge + amount);
  }

  tryTriggerFever(combatSystem, onFeverBanner) {
    if (this.isFever || this.mapaeGauge < HERO_CONFIG.mapaeSystem.maxGauge) return false;
    this.mapaeGauge = 0;
    this.feverTimer = HERO_CONFIG.mapaeSystem.feverDurationSec;
    this.state = "FEVER_CHULDU";

    // 동행 수호령(힙망 / 효비) 어사출두 합동기 트리거
    if (this.guardianSystem) {
      this.guardianSystem.onFeverTriggered();
    }

    if (combatSystem) {
      combatSystem.spawnShockwave(this.x, this.y, 210, "#FFD166", 0.45);
      combatSystem.addCameraShake(9, 0.28);
    }
    if (typeof onFeverBanner === "function") {
      onFeverBanner();
    }
    return true;
  }

  update(dt, context) {
    const {
      manualInput,
      autoHunt,
      skillAutoMap,
      ultAuto,
      monsters,
      combatSystem,
      onUsePotion,
      onFeverBanner
    } = context;

    // 타이머 감소
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    if (this.invincibleTimer > 0) this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
    if (this.stunTimer > 0) this.stunTimer = Math.max(0, this.stunTimer - dt);
    if (this.accDebuffTimer > 0) {
      this.accDebuffTimer = Math.max(0, this.accDebuffTimer - dt);
      if (this.accDebuffTimer === 0) this.accDebuffValue = 0;
    }
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.attackAnimTimer > 0) this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
    if (this.skillCastTimer > 0) this.skillCastTimer = Math.max(0, this.skillCastTimer - dt);
    if (this.potionCooldown > 0) this.potionCooldown = Math.max(0, this.potionCooldown - dt);
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.comboIndex = 0;
    }

    for (const key of Object.keys(this.skillCooldowns)) {
      if (this.skillCooldowns[key] > 0) {
        this.skillCooldowns[key] = Math.max(0, this.skillCooldowns[key] - dt);
      }
    }

    // 피버 지속시간 & 팔괘진 회전
    if (this.feverTimer > 0) {
      this.feverTimer = Math.max(0, this.feverTimer - dt);
      this.baguaAngle += dt * 2.2;
    }

    // 자동 물약 체크
    if (typeof onUsePotion === "function") {
      onUsePotion(false);
    }

    // 마패 궁극기 자동 발동
    if (ultAuto && !this.isFever && this.mapaeGauge >= HERO_CONFIG.mapaeSystem.maxGauge && monsters.length > 0) {
      this.tryTriggerFever(combatSystem, onFeverBanner);
    }

    // 보스 패턴 기절(관인 낙하 / 돌탑 낙하) 중에는 이동·평타만 잠시 멈추고 물약·수호령·투사체는 계속 동작
    const isStunned = this.stunTimer > 0;

    // 최근접 적 탐색
    const nearest = this.findNearestMonster(monsters);
    const hasManual = !isStunned && Math.hypot(manualInput.x, manualInput.y) > 0.08;

    let moveX = 0;
    let moveY = 0;

    if (!isStunned) {
      if (hasManual) {
        const len = Math.hypot(manualInput.x, manualInput.y) || 1;
        moveX = manualInput.x / len;
        moveY = manualInput.y / len;
        this.updateFacingFromVector(moveX, moveY);
      } else if (autoHunt && nearest) {
        const dx = nearest.x - this.x;
        const dy = nearest.y - this.y;
        const dist = Math.hypot(dx, dy);
        const stopDist = HERO_CONFIG.combat.comboSteps[0].range * 0.76;

        this.updateFacingFromVector(dx, dy);
        if (dist > stopDist) {
          moveX = dx / dist;
          moveY = dy / dist;
        }
      }
    }

    // 위치 이동 및 경계 클램핑
    const spd = this.stats ? this.stats.moveSpeed : HERO_CONFIG.baseStats.moveSpeed;
    if (Math.abs(moveX) > 0.001 || Math.abs(moveY) > 0.001) {
      this.isMoving = true;
      this.walkTime += dt;
      this.x += moveX * spd * dt;
      this.y += moveY * spd * dt;
      const pad = 48;
      this.x = Math.max(pad, Math.min(WORLD_CONFIG.width - pad, this.x));
      this.y = Math.max(pad, Math.min(WORLD_CONFIG.height - pad, this.y));

      // 푸른 잔상 파티클 생성
      this.afterimageTimer -= dt;
      if (this.afterimageTimer <= 0) {
        this.afterimageTimer = this.isFever ? 0.055 : 0.095;
        this.afterimages.push({
          x: this.x,
          y: this.y,
          facing: this.facing,
          isFever: this.isFever,
          life: 0.26,
          maxLife: 0.26
        });
        combatSystem.spawnFootDust(this.x, this.y + 4, this.isFever ? "#38E4AE" : "#56CFE1");
      }
    } else {
      this.isMoving = false;
    }

    // 자동 스킬 & 평타 판정 (수동 이동 중에도 사거리 내 적이 있으면 쾌적하게 베면서 이동)
    if (!isStunned && nearest) {
      const dist = Math.hypot(nearest.x - this.x, nearest.y - this.y);
      if (!hasManual) {
        this.updateFacingFromVector(nearest.x - this.x, nearest.y - this.y);
      }

      // 자동 도술 스킬 시전 체크
      if (autoHunt || hasManual) {
        if (skillAutoMap.thunder && this.skillCooldowns.thunder <= 0 && dist <= 280) {
          this.castSkill("thunder", monsters, combatSystem);
        } else if (skillAutoMap.crescent && this.skillCooldowns.crescent <= 0 && dist <= 165) {
          this.castSkill("crescent", monsters, combatSystem);
        } else if (skillAutoMap.talisman && this.skillCooldowns.talisman <= 0 && dist <= 320) {
          this.castSkill("talisman", monsters, combatSystem);
        }
      }

      // 기본 3연격 평타 (4단계 이상 마패 승급 시 평타 범위 15% 확대 반영)
      const stepCfg = HERO_CONFIG.combat.comboSteps[this.comboIndex];
      const rangeMult = this.stats ? (this.stats.comboRangeMult || 1.0) : 1.0;
      const effectiveRange = stepCfg.range * rangeMult;
      if ((autoHunt || hasManual) && this.attackCooldown <= 0 && dist <= effectiveRange + nearest.radius) {
        this.performComboAttack(stepCfg, monsters, combatSystem);
      }
    }

    // 상태 머신 결정
    if (this.isFever) {
      this.state = "FEVER_CHULDU";
    } else if (this.skillCastTimer > 0) {
      this.state = "SKILL_CAST";
    } else if (this.attackAnimTimer > 0) {
      this.state = "ATTACK";
    } else if (this.isMoving) {
      this.state = "CHASE";
    } else {
      this.state = "IDLE";
    }

    // 잔상 업데이트
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) {
        this.afterimages.splice(i, 1);
      }
    }

    // 부적 투사체 업데이트
    this.updateProjectiles(dt, monsters, combatSystem);
  }

  findNearestMonster(monsters) {
    let best = null;
    let bestDist = Infinity;
    for (const m of monsters) {
      if (m.dead) continue;
      const d = Math.hypot(m.x - this.x, m.y - this.y);
      if (d < bestDist) {
        bestDist = d;
        best = m;
      }
    }
    return best;
  }

  performComboAttack(stepCfg, monsters, combatSystem) {
    const aspd = this.stats ? this.stats.atkSpeed : HERO_CONFIG.baseStats.atkSpeed;
    this.attackCooldown = 1 / Math.max(0.4, aspd);
    this.attackAnimTimer = Math.min(0.28, this.attackCooldown * 0.75);
    this.comboResetTimer = 1.8;

    const rangeMult = this.stats ? (this.stats.comboRangeMult || 1.0) : 1.0;
    const effectiveRange = Math.round(stepCfg.range * rangeMult);
    const halfArcRad = ((stepCfg.arcDeg * 0.5) * Math.PI) / 180;
    const candidates = [];

    for (const m of monsters) {
      if (m.dead) continue;
      const dx = m.x - this.x;
      const dy = m.y - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= effectiveRange + m.radius) {
        const ang = Math.atan2(dy, dx);
        const diff = Math.abs(normalizeAngle(ang - this.aimAngle));
        if (diff <= halfArcRad || dist < m.radius + 26) {
          candidates.push({ monster: m, dist });
        }
      }
    }

    candidates.sort((a, b) => a.dist - b.dist);
    const targets = candidates.slice(0, stepCfg.maxTargets);

    // 마패 품계별 진화 검기 색상
    const baseSlash = this.stats ? this.stats.slashColor : "#38E4AE";
    const thirdSlash = this.stats ? this.stats.slash3rdColor : "#FFD166";
    const slashColor = (stepCfg.step === 3 || this.isFever) ? thirdSlash : baseSlash;
    combatSystem.spawnSlashArc({
      x: this.x,
      y: this.y - 18,
      angle: this.aimAngle,
      radius: effectiveRange,
      arcDeg: stepCfg.arcDeg,
      color: slashColor,
      step: stepCfg.step,
      swordSprite: this.spriteBank.sprites.sword
    });

    for (const t of targets) {
      combatSystem.resolveHeroAttack(this, t.monster, {
        dmgMult: stepCfg.dmgMult,
        knockback: stepCfg.knockback,
        isSkill: false,
        hitColor: slashColor
      });
    }

    // 3타째 오방 부적 투사체 2개 사출
    if (stepCfg.spawnTalismans && monsters.length > 0) {
      this.spawnHomingTalismans(stepCfg.spawnTalismans, 0.95, monsters);
    }

    // 5단계 신화 옥마패: 평타 3타마다 추가 관통 검기 발사
    if (stepCfg.step === 3 && this.stats && this.stats.piercingWave3rd && this.guardianSystem) {
      this.guardianSystem.spawnMythicPiercingWave(this.x, this.y, this.aimAngle);
    }

    this.comboIndex = (this.comboIndex + 1) % HERO_CONFIG.combat.comboSteps.length;
  }

  castSkill(skillId, monsters, combatSystem) {
    const def = HERO_SKILLS.find((s) => s.id === skillId);
    if (!def || this.skillCooldowns[skillId] > 0) return false;

    const nearest = this.findNearestMonster(monsters);
    if (nearest) {
      this.updateFacingFromVector(nearest.x - this.x, nearest.y - this.y);
    }

    this.skillCooldowns[skillId] = def.cooldown;
    this.skillCastTimer = 0.36;

    if (skillId === "crescent") {
      // 1. 청염 반월참: 전방 넓은 부채꼴 250% 청염 검기 폭발
      const halfArc = ((def.arcDeg * 0.5) * Math.PI) / 180;
      combatSystem.spawnSlashArc({
        x: this.x,
        y: this.y - 18,
        angle: this.aimAngle,
        radius: def.range,
        arcDeg: def.arcDeg,
        color: "#38E4AE",
        isCrescentSkill: true,
        swordSprite: this.spriteBank.sprites.sword
      });
      combatSystem.addCameraShake(6, 0.18);

      for (const m of monsters) {
        if (m.dead) continue;
        const dx = m.x - this.x;
        const dy = m.y - this.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= def.range + m.radius) {
          const diff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - this.aimAngle));
          if (diff <= halfArc || dist < 38) {
            combatSystem.resolveHeroAttack(this, m, {
              dmgMult: def.dmgMult,
              knockback: def.knockback,
              isSkill: true,
              hitColor: "#38E4AE"
            });
          }
        }
      }
    } else if (skillId === "talisman") {
      // 2. 오방 부적진: 주변 적 최대 6기에게 추적 부적 연속 사출
      this.spawnHomingTalismans(def.maxTargets, def.dmgMult, monsters);
      combatSystem.spawnShockwave(this.x, this.y, 110, "#38E4AE", 0.32);
    } else if (skillId === "thunder") {
      // 3. 천벌 사인뢰: 범위 내 적 머리 위 황금 벼락 낙하 + 1.5초 기절
      const inRange = monsters
        .filter((m) => !m.dead && Math.hypot(m.x - this.x, m.y - this.y) <= def.range)
        .sort((a, b) => Math.hypot(a.x - this.x, a.y - this.y) - Math.hypot(b.x - this.x, b.y - this.y))
        .slice(0, def.maxTargets);

      combatSystem.spawnShockwave(this.x, this.y, def.range * 0.75, "#FFD166", 0.38);
      combatSystem.addCameraShake(8, 0.22);

      if (inRange.length === 0) {
        // 주변 적이 없을 때도 시각 연출 제공
        for (let i = 0; i < 4; i++) {
          const a = (Math.PI * 2 * i) / 4;
          combatSystem.spawnLightningBolt(this.x + Math.cos(a) * 110, this.y + Math.sin(a) * 80);
        }
      } else {
        for (const m of inRange) {
          combatSystem.spawnLightningBolt(m.x, m.y);
          const landed = combatSystem.resolveHeroAttack(this, m, {
            dmgMult: def.dmgMult,
            knockback: 6,
            isSkill: true,
            hitColor: "#FFD166"
          });
          if (landed && !m.dead) {
            m.applyStun(def.stunSec);
          }
        }
      }
    }

    return true;
  }

  spawnHomingTalismans(count, dmgMult, monsters) {
    const alive = monsters.filter((m) => !m.dead);
    for (let i = 0; i < count; i++) {
      const spreadAngle = this.aimAngle + (i - (count - 1) * 0.5) * 0.42;
      const target = alive.length > 0 ? alive[i % alive.length] : null;
      this.projectiles.push({
        x: this.x + Math.cos(spreadAngle) * 18,
        y: this.y - 20 + Math.sin(spreadAngle) * 14,
        vx: Math.cos(spreadAngle) * 240,
        vy: Math.sin(spreadAngle) * 240,
        speed: 420,
        rot: spreadAngle,
        dmgMult,
        target,
        life: 1.6
      });
    }
  }

  updateProjectiles(dt, monsters, combatSystem) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (!p.target || p.target.dead) {
        p.target = this.findNearestMonster(monsters);
      }

      if (p.target && !p.target.dead) {
        const dx = p.target.x - p.x;
        const dy = (p.target.y - 14) - p.y;
        const dist = Math.hypot(dx, dy) || 1;
        const desiredVx = (dx / dist) * p.speed;
        const desiredVy = (dy / dist) * p.speed;
        p.vx += (desiredVx - p.vx) * Math.min(1, dt * 11);
        p.vy += (desiredVy - p.vy) * Math.min(1, dt * 11);
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += dt * 12;

      // 충돌 판정
      let hit = false;
      for (const m of monsters) {
        if (m.dead) continue;
        if (Math.hypot(m.x - p.x, (m.y - 12) - p.y) <= m.radius + 16) {
          combatSystem.resolveHeroAttack(this, m, {
            dmgMult: p.dmgMult,
            knockback: 6,
            isSkill: true,
            hitColor: "#38E4AE"
          });
          combatSystem.spawnHitSparks(p.x, p.y, "#38E4AE", 7);
          hit = true;
          break;
        }
      }
      if (hit) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  /**
   * 수호령 '검은 망아지 영물 (힙망)' 화면 내 적 관통 돌격 AI
   */
  updateGuardian(dt, monsters, combatSystem) {
    const g = this.guardian;
    g.dashTimer -= dt;

    if (g.dashTimer <= 0) {
      g.hitSet.clear();
      const alive = monsters.filter((m) => !m.dead && Math.hypot(m.x - this.x, m.y - this.y) < 430);
      let tx = this.x + Math.cos(this.baguaAngle * 2) * 150;
      let ty = this.y + Math.sin(this.baguaAngle * 2) * 120;

      if (alive.length > 0) {
        const pick = alive[Math.floor(Math.random() * alive.length)];
        const ang = Math.atan2(pick.y - g.y, pick.x - g.x);
        // 적을 꿰뚫고 지나가도록 목표 지점을 적 너머 +95px로 설정
        tx = pick.x + Math.cos(ang) * 95;
        ty = pick.y + Math.sin(ang) * 95;
      }

      const dx = tx - g.x;
      const dy = ty - g.y;
      const dist = Math.hypot(dx, dy) || 1;
      const dashSpeed = 620;
      g.vx = (dx / dist) * dashSpeed;
      g.vy = (dy / dist) * dashSpeed;
      g.facingLeft = g.vx < 0;
      g.dashTimer = Math.max(0.32, Math.min(0.62, dist / dashSpeed));
    }

    g.x += g.vx * dt;
    g.y += g.vy * dt;

    g.trail.push({ x: g.x, y: g.y, life: 0.22 });
    if (g.trail.length > 10) g.trail.shift();
    for (let i = g.trail.length - 1; i >= 0; i--) {
      g.trail[i].life -= dt;
      if (g.trail[i].life <= 0) g.trail.splice(i, 1);
    }

    // 돌격 경로 상의 적 관통 타격
    for (const m of monsters) {
      if (m.dead || g.hitSet.has(m.uid)) continue;
      if (Math.hypot(m.x - g.x, m.y - g.y) <= m.radius + 26) {
        g.hitSet.add(m.uid);
        combatSystem.resolveHeroAttack(this, m, {
          dmgMult: 1.35,
          knockback: 10,
          isSkill: true,
          hitColor: "#38E4AE"
        });
        combatSystem.spawnHitSparks(m.x, m.y - 12, "#38E4AE", 8);
      }
    }
  }

  selectSpriteKey() {
    if (this.isFever || this.skillCastTimer > 0 || (this.attackAnimTimer > 0 && this.comboIndex === 0)) {
      return "action";
    }
    if (this.facing === "up") return "back";
    if (this.facing === "left" || this.facing === "right") return "side";
    return "front";
  }

  render(ctx) {
    // 1. 마패 품계 진화 발밑 오라 (2~5단계) 및 어사출두 피버 회전 황금 팔괘진
    if (this.guardianSystem && this.stats && this.stats.tierInfo) {
      this.guardianSystem.renderHeroMapaeAura(ctx, this.x, this.y, this.stats.tierInfo.tier);
    }
    if (this.isFever) {
      this.renderBaguaArray(ctx);
    }

    // 2. 발밑 2.5D 반투명 검은 타원 그림자
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.46)";
    ctx.beginPath();
    ctx.ellipse(this.x, this.y + 4, 24, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 3. 이동 푸른 잔상 렌더링
    for (const ai of this.afterimages) {
      const alpha = (ai.life / ai.maxLife) * 0.34;
      const key = ai.isFever ? "action" : ai.facing === "up" ? "back" : (ai.facing === "left" || ai.facing === "right") ? "side" : "front";
      const sp = this.spriteBank.sprites[key];
      if (!sp) continue;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(ai.x, ai.y);
      if (ai.facing === "right") ctx.scale(-1, 1);
      const drawH = key === "action" ? 96 : 92;
      const drawW = (sp.width / sp.height) * drawH;
      ctx.filter = "hue-rotate(150deg) brightness(1.5)";
      ctx.drawImage(sp, -drawW * 0.5, -drawH + 8, drawW, drawH);
      ctx.restore();
    }

    // 4. 본체 스프라이트 (이동 바운스 5px + ±4° 기울기 + 0.08초 피격 화이트 플래시)
    const spriteKey = this.selectSpriteKey();
    const useWhite = this.hitFlashTimer > 0;
    const img = useWhite
      ? this.spriteBank.whiteFlashes[spriteKey]
      : this.spriteBank.sprites[spriteKey];

    if (img) {
      const bounceY = this.isMoving ? Math.abs(Math.sin(this.walkTime * 12)) * 5 : 0;
      const tiltRad = this.isMoving
        ? Math.sin(this.walkTime * 12) * ((4 * Math.PI) / 180)
        : 0;
      const attackLunge = this.attackAnimTimer > 0 ? -0.10 : 0;

      // action 시트는 가로폭이 넓고 역동적이므로 자연스러운 크기로 보정
      const targetH = spriteKey === "action" ? 102 : 94;
      const targetW = (img.width / img.height) * targetH;

      // side 및 action 원본 시트는 모두 왼쪽을 바라보므로 오른쪽일 때 scaleX = -1 반전
      const flipRight =
        (spriteKey === "side" && this.facing === "right") ||
        (spriteKey === "action" && Math.cos(this.aimAngle) > 0.15);

      ctx.save();
      if (this.invincibleTimer > 0) {
        ctx.globalAlpha = Math.floor(this.invincibleTimer * 12) % 2 === 0 ? 0.38 : 0.85;
      }
      ctx.translate(this.x, this.y - bounceY);
      if (flipRight) ctx.scale(-1, 1);
      ctx.rotate(tiltRad + attackLunge);

      if (this.isFever && !useWhite) {
        ctx.shadowColor = "#FFD166";
        ctx.shadowBlur = 14;
      }

      ctx.drawImage(img, -targetW * 0.5, -targetH + 8, targetW, targetH);
      ctx.restore();
    }

    // 보스 기믹 상태이상(기절 / 독안개 명중 디버프) 머리 위 표시
    if (this.stunTimer > 0) {
      ctx.save();
      ctx.font = "900 12px sans-serif";
      ctx.textAlign = "center";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 3;
      ctx.strokeText("✦ 기절 ✦", this.x, this.y - 96);
      ctx.fillStyle = "#FFD166";
      ctx.fillText("✦ 기절 ✦", this.x, this.y - 96);
      ctx.restore();
    } else if (this.accDebuffTimer > 0) {
      ctx.save();
      ctx.font = "800 11px sans-serif";
      ctx.textAlign = "center";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 3;
      ctx.strokeText(`독안개 (명중 -${this.accDebuffValue})`, this.x, this.y - 95);
      ctx.fillStyle = "#FF758F";
      ctx.fillText(`독안개 (명중 -${this.accDebuffValue})`, this.x, this.y - 95);
      ctx.restore();
    }

    // 5. 오방 부적 투사체 렌더링
    const talismanSprite = this.spriteBank.sprites.talisman;
    for (const p of this.projectiles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.shadowColor = "#38E4AE";
      ctx.shadowBlur = 10;
      if (talismanSprite) {
        ctx.drawImage(talismanSprite, -17, -17, 34, 34);
      } else {
        ctx.fillStyle = "#38E4AE";
        ctx.fillRect(-8, -12, 16, 24);
      }
      ctx.restore();
    }
  }

  renderBaguaArray(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y + 2);
    ctx.scale(1, 0.52); // 2.5D 원근 타원 투영
    ctx.rotate(this.baguaAngle);

    ctx.strokeStyle = "rgba(255, 209, 102, 0.82)";
    ctx.lineWidth = 2.5;
    ctx.shadowColor = "#FFD166";
    ctx.shadowBlur = 14;

    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 54, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(56, 228, 174, 0.75)";
    ctx.stroke();

    ctx.fillStyle = "#FFD166";
    ctx.font = "bold 15px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      const rx = Math.cos(a) * 64;
      const ry = Math.sin(a) * 64;
      ctx.fillText(BAGUA_TRIGRAMS[i], rx, ry);
    }
    ctx.restore();
  }

  /**
   * 동행 수호령 '검은 망아지 영물 (힙망)' 렌더링 (Y-Sorting 참여 가능)
   */
  renderGuardian(ctx) {
    if (!this.guardian.active) return;
    const g = this.guardian;

    // 푸른 도깨비불 잔상 꼬리
    for (const tr of g.trail) {
      const a = Math.max(0, tr.life / 0.22) * 0.45;
      ctx.save();
      ctx.fillStyle = `rgba(56, 228, 174, ${a})`;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y - 14, 14 * (tr.life / 0.22 + 0.3), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(g.x, g.y);

    // 그림자
    ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
    ctx.beginPath();
    ctx.ellipse(0, 4, 22, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    if (g.facingLeft) ctx.scale(-1, 1);

    const gallop = Math.sin(performance.now() * 0.025) * 4;
    ctx.translate(0, -14 + gallop);

    // 푸른 영물 화염 오라
    ctx.shadowColor = "#38E4AE";
    ctx.shadowBlur = 18;

    // 청염 갈기 & 꼬리
    ctx.fillStyle = "#38E4AE";
    ctx.beginPath();
    ctx.moveTo(-16, -2);
    ctx.quadraticCurveTo(-34, -12, -30, 6);
    ctx.quadraticCurveTo(-22, 10, -14, 4);
    ctx.fill();

    // 검은 망아지 몸통 & 목/머리
    ctx.fillStyle = "#121624";
    ctx.strokeStyle = "#38E4AE";
    ctx.lineWidth = 2;

    // 몸통
    ctx.beginPath();
    ctx.ellipse(-2, 2, 17, 10, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 앞뒷다리 질주 포즈
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "#141a2b";
    ctx.beginPath();
    ctx.moveTo(10, 8);
    ctx.lineTo(20, 17 - gallop * 0.6);
    ctx.moveTo(5, 9);
    ctx.lineTo(12, 19 + gallop * 0.6);
    ctx.moveTo(-11, 8);
    ctx.lineTo(-21, 17 + gallop * 0.6);
    ctx.stroke();

    // 머리 & 귀
    ctx.fillStyle = "#121624";
    ctx.strokeStyle = "#38E4AE";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(14, -9, 10, 7, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 쫑긋한 망아지 귀
    ctx.beginPath();
    ctx.moveTo(11, -15);
    ctx.lineTo(14, -24);
    ctx.lineTo(17, -15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 황금빛 영물 안광
    ctx.fillStyle = "#FFD166";
    ctx.beginPath();
    ctx.arc(17, -10, 2.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

function normalizeAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
