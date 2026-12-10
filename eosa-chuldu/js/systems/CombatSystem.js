import { HERO_CONFIG } from "../config/heroConfig.js";
import { CODEX_ITEMS } from "../config/gameData.js";

function clamp(min, max, v) {
  return Math.max(min, Math.min(max, v));
}

export class CombatSystem {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;

    // 35ms 히트스톱 & 내부 쿨다운
    this.hitstopTimer = 0;
    this.hitstopCooldown = 0;

    // 카메라 마이크로 쉐이크
    this.shakeIntensity = 0;
    this.shakeTimer = 0;
    this.shakeOffsetX = 0;
    this.shakeOffsetY = 0;

    // 바닥 드랍 루팅 오브젝트 (자석 루팅)
    this.lootDrops = [];

    // 아군 이펙트 및 플로팅 텍스트
    this.floatingTexts = [];
    this.slashArcs = [];
    this.shockwaves = [];
    this.lightningBolts = [];
    this.particles = [];

    // 적 원거리 투사체 및 5대 보스 설화 기믹 장판/낙하물
    this.enemyProjectiles = [];
    this.poisonZones = [];    // 1-3 용담 흑린 이무기: 수몰 독안개 장판
    this.groundHazards = [];  // 1-4 흑사또 관인 낙하, 1-5 대도깨비 왕 천지 돌탑 낙하 & 금척 뇌전 파동
  }

  clearStageHazards() {
    this.enemyProjectiles.length = 0;
    this.poisonZones.length = 0;
    this.groundHazards.length = 0;
  }

  /**
   * 명중 vs 회피 공식:
   * hitChance = clamp(0.25, 1.0, 0.85 + (heroAccuracy - monsterEvasion) * 0.015)
   */
  computeHitChance(heroAccuracy, monsterEvasion) {
    return clamp(0.25, 1.0, 0.85 + (heroAccuracy - monsterEvasion) * 0.015);
  }

  resolveHeroAttack(hero, monster, opts = {}) {
    if (!monster || monster.dead) return false;

    const baseAcc = hero.stats ? hero.stats.accuracy : HERO_CONFIG.baseStats.accuracy;
    const hitChance = this.computeHitChance(baseAcc, monster.evasion);

    // MISS 판정
    if (Math.random() > hitChance) {
      this.spawnFloatingText(
        monster.x + (Math.random() * 18 - 9),
        monster.y - monster.radius * 1.8,
        "빗나감 (MISS)",
        "#94A3B8",
        13,
        false
      );
      return false;
    }

    // 데미지 및 치명타 연산
    const atk = hero.stats ? hero.stats.atk : HERO_CONFIG.baseStats.atk;
    const critRate = hero.stats ? hero.stats.critRate : HERO_CONFIG.baseStats.critRate;
    const critDmg = hero.stats ? hero.stats.critDamage : HERO_CONFIG.baseStats.critDamage;
    const dmgMult = opts.dmgMult || 1.0;

    const isCrit = Math.random() < critRate;
    const variance = 0.93 + Math.random() * 0.14;
    let rawDmg = atk * dmgMult * variance;
    if (isCrit) rawDmg *= critDmg;

    const wasVulnerable = monster.vulnerableTimer > 0;
    const dealt = monster.takeDamage(rawDmg);
    hero.addMapaeGauge(HERO_CONFIG.mapaeSystem.gainPerHit);

    // 넉백 적용
    const dx = monster.x - hero.x;
    const dy = monster.y - hero.y;
    const dist = Math.hypot(dx, dy) || 1;
    monster.applyKnockback(dx / dist, dy / dist, opts.knockback || 6);

    // 일일 던전 보너스 몬스터(엽전 궤짝 도깨비): 타격당 대량 엽전 파티클 및 실물 엽전 산란
    if (monster.isMimic) {
      this.scatterMimicHitCoins(monster);
    }

    // 타격 스파크 & 플로팅 데미지
    this.spawnHitSparks(monster.x, monster.y - 14, isCrit ? "#FFD166" : (opts.hitColor || "#38E4AE"), isCrit ? 9 : 5);
    const dmgPrefix = isCrit ? "치명! " : (wasVulnerable ? "약점! " : "");
    this.spawnFloatingText(
      monster.x + (Math.random() * 20 - 10),
      monster.y - monster.radius * 1.9,
      `${dmgPrefix}${dealt.toLocaleString()}`,
      isCrit || wasVulnerable ? "#FFD166" : "#F8FAFC",
      isCrit ? 17 : 14,
      isCrit || wasVulnerable
    );

    // 35ms 히트스톱 & 카메라 마이크로 쉐이크
    if ((isCrit || opts.isSkill || monster.dead) && this.hitstopCooldown <= 0) {
      this.hitstopTimer = 0.035;
      this.hitstopCooldown = 0.22;
      this.addCameraShake(isCrit ? 4.2 : 2.8, 0.11);
    } else {
      this.addCameraShake(1.6, 0.07);
    }

    if (monster.dead) {
      this.handleMonsterDeath(hero, monster);
    }

    return true;
  }

  scatterMimicHitCoins(monster) {
    const [minG, maxG] = monster.def.hitGold || [16, 30];
    const totalGold = Math.floor(minG + Math.random() * (maxG - minG + 1));
    const pieces = 3;
    const perPiece = Math.max(1, Math.round(totalGold / pieces));

    this.spawnHitSparks(monster.x, monster.y - 18, "#FFD166", 12);
    for (let i = 0; i < pieces; i++) {
      this.spawnLootObject(monster.x, monster.y - 8, {
        kind: "gold",
        amount: i === pieces - 1 ? Math.max(1, totalGold - perPiece * (pieces - 1)) : perPiece
      });
    }
  }

  handleMonsterDeath(hero, monster) {
    hero.addMapaeGauge(HERO_CONFIG.mapaeSystem.gainPerKill);
    this.spawnHitSparks(monster.x, monster.y - 12, monster.accent || "#FFD166", monster.isBoss ? 22 : 11);
    if (monster.isBoss) {
      this.spawnShockwave(monster.x, monster.y, 145, "#FFD166", 0.45);
      this.addCameraShake(8, 0.26);
    }

    const drops = monster.rollDrops();

    // 엽전 드랍 생성
    const coinStacks = monster.isBoss || monster.isMimic ? 5 : 1;
    const perStack = Math.max(1, Math.round(drops.goldAmount / coinStacks));
    for (let i = 0; i < coinStacks; i++) {
      this.spawnLootObject(monster.x, monster.y, {
        kind: "gold",
        amount: i === coinStacks - 1 ? Math.max(1, drops.goldAmount - perStack * (coinStacks - 1)) : perStack
      });
    }

    // 도깨비 혼불 드랍
    for (let i = 0; i < drops.soulCount; i++) {
      this.spawnLootObject(monster.x, monster.y, {
        kind: "soul",
        amount: 1
      });
    }

    // 도감 특산물/전리품 드랍
    for (const itemId of drops.codexDrops) {
      const meta = CODEX_ITEMS.find((c) => c.id === itemId);
      this.spawnLootObject(monster.x, monster.y, {
        kind: "codex",
        itemId,
        emoji: meta ? meta.emoji : "📜",
        label: meta ? meta.name : itemId
      });
    }

    if (typeof this.callbacks.onMonsterKilled === "function") {
      this.callbacks.onMonsterKilled(monster, drops.exp);
    }
  }

  // ===== 보스 및 원거리 몬스터 기믹 스폰 API =====

  requestMinionSummon(templateKey, x, y, count) {
    if (typeof this.callbacks.onSpawnMinions === "function") {
      this.callbacks.onSpawnMinions(templateKey, x, y, count);
    }
  }

  spawnEnemyProjectile(cfg) {
    const dx = cfg.targetX - cfg.x;
    const dy = cfg.targetY - cfg.y;
    const dist = Math.hypot(dx, dy) || 1;
    const spd = cfg.speed || 250;
    this.enemyProjectiles.push({
      x: cfg.x,
      y: cfg.y,
      vx: (dx / dist) * spd,
      vy: (dy / dist) * spd,
      dmg: cfg.dmg || 18,
      color: cfg.color || "#C77DFF",
      life: 2.2
    });
  }

  spawnPoisonMistZone(cfg) {
    this.poisonZones.push({
      x: cfg.x,
      y: cfg.y,
      radius: cfg.radius || 130,
      dps: cfg.dps || 25,
      life: cfg.duration || 5.0,
      maxLife: cfg.duration || 5.0,
      tickAccum: 0.4
    });
  }

  spawnSealStrikeHazard(cfg) {
    this.groundHazards.push({
      kind: "seal",
      x: cfg.x,
      y: cfg.y,
      radius: cfg.radius || 86,
      delay: cfg.delay || 0.88,
      maxDelay: cfg.delay || 0.88,
      dmg: cfg.dmg || 80,
      stunSec: cfg.stunSec || 1.2,
      impactLife: 0,
      triggered: false
    });
  }

  spawnPagodaDropHazard(cfg) {
    this.groundHazards.push({
      kind: "pagoda",
      x: cfg.x,
      y: cfg.y,
      radius: cfg.radius || 74,
      delay: cfg.delay || 0.9,
      maxDelay: cfg.delay || 0.9,
      dmg: cfg.dmg || 110,
      stunSec: cfg.stunSec || 1.0,
      impactLife: 0,
      triggered: false
    });
  }

  spawnThunderWaveHazard(cfg) {
    this.groundHazards.push({
      kind: "thunder_wave",
      x: cfg.x,
      y: cfg.y,
      radius: cfg.radius || 215,
      delay: cfg.delay || 0.85,
      maxDelay: cfg.delay || 0.85,
      dmg: cfg.dmg || 120,
      stunSec: 0,
      impactLife: 0,
      triggered: false
    });
  }

  spawnLootObject(x, y, payload) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 45 + Math.random() * 70;
    this.lootDrops.push({
      x,
      y,
      z: 6,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 0.65,
      vz: 115 + Math.random() * 50,
      age: 0,
      magnetized: false,
      ...payload
    });
  }

  addCameraShake(intensity, duration = 0.12) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  spawnFloatingText(x, y, text, color = "#FFFFFF", size = 14, boldPop = false) {
    if (this.floatingTexts.length > 55) {
      this.floatingTexts.shift();
    }
    this.floatingTexts.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 24,
      vy: boldPop ? -58 : -42,
      text,
      color,
      size,
      boldPop,
      life: boldPop ? 0.85 : 0.72,
      maxLife: boldPop ? 0.85 : 0.72
    });
  }

  spawnSlashArc(cfg) {
    this.slashArcs.push({
      x: cfg.x,
      y: cfg.y,
      angle: cfg.angle,
      radius: cfg.radius,
      arcRad: (cfg.arcDeg * Math.PI) / 180,
      color: cfg.color || "#38E4AE",
      isCrescentSkill: Boolean(cfg.isCrescentSkill),
      swordSprite: cfg.swordSprite || null,
      step: cfg.step || 1,
      life: cfg.isCrescentSkill ? 0.30 : 0.20,
      maxLife: cfg.isCrescentSkill ? 0.30 : 0.20
    });
  }

  spawnShockwave(x, y, maxRadius, color = "#38E4AE", duration = 0.35) {
    this.shockwaves.push({
      x,
      y,
      maxRadius,
      color,
      life: duration,
      maxLife: duration
    });
  }

  spawnLightningBolt(x, y) {
    const segments = [];
    let curX = x + (Math.random() * 30 - 15);
    let curY = y - 280;
    const steps = 7;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const nextX = i === steps ? x : x + (Math.random() * 36 - 18);
      const nextY = y - 280 * (1 - t);
      segments.push({ x0: curX, y0: curY, x1: nextX, y1: nextY });
      curX = nextX;
      curY = nextY;
    }
    this.lightningBolts.push({
      x,
      y,
      segments,
      life: 0.28,
      maxLife: 0.28
    });
    this.spawnHitSparks(x, y - 6, "#FFD166", 10);
  }

  spawnHitSparks(x, y, color, count = 6) {
    if (this.particles.length > 170) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 140;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        size: 2.2 + Math.random() * 2.8,
        color,
        life: 0.24 + Math.random() * 0.16,
        maxLife: 0.40
      });
    }
  }

  spawnFootDust(x, y, color = "#38E4AE") {
    if (this.particles.length > 170) return;
    this.particles.push({
      x: x + (Math.random() * 12 - 6),
      y: y + (Math.random() * 6 - 3),
      vx: (Math.random() - 0.5) * 20,
      vy: -14 - Math.random() * 16,
      size: 2.5 + Math.random() * 2,
      color,
      life: 0.26,
      maxLife: 0.26
    });
  }

  updateTimers(rawDt) {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
    }
    if (this.hitstopCooldown > 0) {
      this.hitstopCooldown = Math.max(0, this.hitstopCooldown - rawDt);
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - rawDt);
      const mag = this.shakeIntensity * (this.shakeTimer / 0.18);
      this.shakeOffsetX = (Math.random() * 2 - 1) * mag;
      this.shakeOffsetY = (Math.random() * 2 - 1) * mag;
      if (this.shakeTimer === 0) {
        this.shakeIntensity = 0;
        this.shakeOffsetX = 0;
        this.shakeOffsetY = 0;
      }
    }
  }

  updateWorldEffects(dt, hero) {
    // 1. 적 원거리 투사체(자색 도깨비불) 업데이트
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemyProjectiles[i];
      ep.life -= dt;
      ep.x += ep.vx * dt;
      ep.y += ep.vy * dt;
      if (ep.life <= 0) {
        this.enemyProjectiles.splice(i, 1);
        continue;
      }
      if (Math.hypot(ep.x - hero.x, ep.y - (hero.y - 16)) <= hero.hurtboxRadius + 10) {
        const dealt = hero.takeDamage(ep.dmg);
        if (dealt > 0) {
          this.spawnFloatingText(hero.x, hero.y - 48, `-${dealt}`, "#E0AAFF", 13, false);
          this.spawnHitSparks(ep.x, ep.y, ep.color, 5);
        }
        this.enemyProjectiles.splice(i, 1);
      }
    }

    // 2. 용담 흑린 이무기 '수몰 독안개 장판' 업데이트 (초당 25 지속 피해 + 5초간 명중 -30 디버프)
    for (let i = this.poisonZones.length - 1; i >= 0; i--) {
      const pz = this.poisonZones[i];
      pz.life -= dt;
      if (pz.life <= 0) {
        this.poisonZones.splice(i, 1);
        continue;
      }

      const dist = Math.hypot(hero.x - pz.x, hero.y - pz.y);
      if (dist <= pz.radius) {
        const newlyDebuffed = hero.applyAccDebuff(30, 5.0);
        if (newlyDebuffed) {
          this.spawnFloatingText(hero.x, hero.y - 66, "수몰 독안개! 명중 -30 (5초)", "#FF758F", 14, true);
        }
        pz.tickAccum += dt;
        if (pz.tickAccum >= 0.5) {
          pz.tickAccum -= 0.5;
          const dealt = hero.takeDamage(pz.dps * 0.5, true); // 초당 25 독 피해 고정(0.5초당 12~13)
          if (dealt > 0) {
            this.spawnFloatingText(hero.x + (Math.random() * 16 - 8), hero.y - 50, `독 -${dealt}`, "#FF4D6D", 13, false);
          }
        }
      }
    }

    // 3. 흑사또 관인 낙하 / 대도깨비 왕 천지 돌탑 낙하 & 금척 뇌전 파동 업데이트
    for (let i = this.groundHazards.length - 1; i >= 0; i--) {
      const hz = this.groundHazards[i];
      if (!hz.triggered) {
        hz.delay -= dt;
        if (hz.delay <= 0) {
          hz.triggered = true;
          hz.impactLife = 0.42;

          if (hz.kind === "thunder_wave") {
            this.spawnShockwave(hz.x, hz.y, hz.radius, "#FFD166", 0.42);
            for (let k = 0; k < 5; k++) {
              const a = (Math.PI * 2 * k) / 5 + Math.random() * 0.4;
              this.spawnLightningBolt(hz.x + Math.cos(a) * (hz.radius * 0.78), hz.y + Math.sin(a) * (hz.radius * 0.55));
            }
          } else {
            this.spawnShockwave(hz.x, hz.y, hz.radius, "#FF4D6D", 0.35);
            this.spawnHitSparks(hz.x, hz.y, hz.kind === "seal" ? "#FF3B30" : "#FFD166", 14);
          }
          this.addCameraShake(hz.kind === "thunder_wave" ? 8 : 6, 0.2);

          const dist = Math.hypot(hero.x - hz.x, hero.y - hz.y);
          if (dist <= hz.radius + hero.hurtboxRadius) {
            const dealt = hero.takeDamage(hz.dmg);
            if (hz.stunSec > 0) {
              hero.applyStun(hz.stunSec);
            }
            if (dealt > 0) {
              const label = hz.kind === "seal" ? `관인! -${dealt}` : hz.kind === "pagoda" ? `돌탑! -${dealt}` : `금척뇌전! -${dealt}`;
              this.spawnFloatingText(hero.x, hero.y - 60, label, "#FF595E", 16, true);
            }
          }
        }
      } else {
        hz.impactLife -= dt;
        if (hz.impactLife <= 0) {
          this.groundHazards.splice(i, 1);
        }
      }
    }

    // 4. 자석 루팅 업데이트
    for (let i = this.lootDrops.length - 1; i >= 0; i--) {
      const item = this.lootDrops[i];
      item.age += dt;

      if (!item.magnetized) {
        item.x += item.vx * dt;
        item.y += item.vy * dt;
        item.vx *= Math.pow(0.02, dt);
        item.vy *= Math.pow(0.02, dt);

        if (item.z > 0 || item.vz !== 0) {
          item.z += item.vz * dt;
          item.vz -= 460 * dt;
          if (item.z <= 0) {
            item.z = 0;
            item.vz = 0;
          }
        }

        const dist = Math.hypot(hero.x - item.x, hero.y - item.y);
        if ((item.age > 0.22 && dist < 350) || item.age > 0.72) {
          item.magnetized = true;
        }
      } else {
        const dx = hero.x - item.x;
        const dy = (hero.y - 16) - item.y;
        const dist = Math.hypot(dx, dy) || 1;
        const pullSpeed = 560 + item.age * 230;
        item.x += (dx / dist) * pullSpeed * dt;
        item.y += (dy / dist) * pullSpeed * dt;
        item.z *= Math.pow(0.01, dt);

        if (dist < 22) {
          if (typeof this.callbacks.onLootCollected === "function") {
            this.callbacks.onLootCollected(item);
          }
          if (item.kind === "codex") {
            this.spawnFloatingText(hero.x, hero.y - 62, `${item.emoji} ${item.label} 획득!`, "#FFD166", 13, true);
          }
          this.lootDrops.splice(i, 1);
        }
      }
    }

    // 5. 검기 / 충격파 / 번개 / 파티클 / 플로팅 텍스트 수명 차감
    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      this.slashArcs[i].life -= dt;
      if (this.slashArcs[i].life <= 0) this.slashArcs.splice(i, 1);
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      this.shockwaves[i].life -= dt;
      if (this.shockwaves[i].life <= 0) this.shockwaves.splice(i, 1);
    }
    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      this.lightningBolts[i].life -= dt;
      if (this.lightningBolts[i].life <= 0) this.lightningBolts.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.x += ft.vx * dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.pow(0.25, dt);
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  renderGroundEffects(ctx) {
    // 1. 이무기 수몰 독안개 장판 렌더링
    for (const pz of this.poisonZones) {
      const alpha = Math.min(1, pz.life / 0.8) * 0.42;
      ctx.save();
      ctx.translate(pz.x, pz.y);
      ctx.scale(1, 0.62);
      const grad = ctx.createRadialGradient(0, 0, 18, 0, 0, pz.radius);
      grad.addColorStop(0, `rgba(185, 28, 72, ${alpha})`);
      grad.addColorStop(0.7, `rgba(98, 22, 68, ${alpha * 0.8})`);
      grad.addColorStop(1, "rgba(40, 12, 36, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, pz.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(255, 77, 109, ${alpha * 1.4})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    // 2. 보스 낙하물/파동 바닥 예고 원 (관인 도장 예고 / 돌탑 예고 / 금척 뇌전 예고)
    for (const hz of this.groundHazards) {
      if (hz.triggered) continue;
      const progress = 1 - Math.max(0, hz.delay / hz.maxDelay);
      ctx.save();
      ctx.translate(hz.x, hz.y);
      ctx.scale(1, 0.6);

      const isThunder = hz.kind === "thunder_wave";
      ctx.fillStyle = isThunder ? "rgba(255, 209, 102, 0.16)" : "rgba(220, 38, 38, 0.22)";
      ctx.strokeStyle = isThunder ? "rgba(255, 209, 102, 0.9)" : "rgba(255, 68, 68, 0.95)";
      ctx.lineWidth = 2.5;

      ctx.beginPath();
      ctx.arc(0, 0, hz.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 차오르는 내부 예고 원
      ctx.fillStyle = isThunder ? "rgba(255, 209, 102, 0.30)" : "rgba(255, 59, 48, 0.35)";
      ctx.beginPath();
      ctx.arc(0, 0, hz.radius * progress, 0, Math.PI * 2);
      ctx.fill();

      // 흑사또 관인 낙하는 붉은 사각 옥새 인장 테두리 표시
      if (hz.kind === "seal") {
        const sq = hz.radius * 1.05;
        ctx.strokeRect(-sq * 0.5, -sq * 0.5, sq, sq);
      }
      ctx.restore();
    }

    // 3. 2.5D 타원 충격파
    for (const sw of this.shockwaves) {
      const progress = 1 - sw.life / sw.maxLife;
      const r = sw.maxRadius * progress;
      ctx.save();
      ctx.translate(sw.x, sw.y);
      ctx.scale(1, 0.55);
      ctx.globalAlpha = Math.max(0, sw.life / sw.maxLife);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 4 * (1 - progress * 0.6);
      ctx.shadowColor = sw.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, r), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. 바닥 루팅 아이템
    for (const item of this.lootDrops) {
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
      ctx.beginPath();
      ctx.ellipse(item.x, item.y + 3, 8, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      const drawY = item.y - item.z;
      if (item.kind === "gold") {
        ctx.shadowColor = "#FFD166";
        ctx.shadowBlur = 8;
        ctx.fillStyle = "#FFD166";
        ctx.beginPath();
        ctx.arc(item.x, drawY - 5, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#2b1d03";
        ctx.fillRect(item.x - 2, drawY - 7, 4, 4);
      } else if (item.kind === "soul") {
        ctx.shadowColor = "#38E4AE";
        ctx.shadowBlur = 12;
        ctx.fillStyle = "#38E4AE";
        ctx.beginPath();
        ctx.arc(item.x, drawY - 7, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#E2FCEF";
        ctx.beginPath();
        ctx.arc(item.x, drawY - 7, 2.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.kind === "codex") {
        ctx.shadowColor = "#FFD166";
        ctx.shadowBlur = 14;
        ctx.strokeStyle = "#FFD166";
        ctx.fillStyle = "rgba(27, 38, 59, 0.9)";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(item.x, drawY - 9, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.font = "14px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(item.emoji || "📜", item.x, drawY - 9);
      }
      ctx.restore();
    }
  }

  renderOverlayEffects(ctx) {
    // 1. 적 원거리 투사체 (자색 도깨비불)
    for (const ep of this.enemyProjectiles) {
      ctx.save();
      ctx.shadowColor = ep.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = ep.color;
      ctx.beginPath();
      ctx.arc(ep.x, ep.y, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(ep.x, ep.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. 흑사또 거대 옥새(관인) 낙하 & 대도깨비 왕 천지 돌탑 낙하 연출
    for (const hz of this.groundHazards) {
      if (hz.kind === "thunder_wave") continue;

      let fallY = 0;
      let alpha = 1;
      if (!hz.triggered) {
        if (hz.delay > 0.28) continue;
        const t = 1 - hz.delay / 0.28;
        fallY = -220 * (1 - t);
        alpha = t;
      } else {
        alpha = Math.max(0, hz.impactLife / 0.42);
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(hz.x, hz.y + fallY);

      if (hz.kind === "seal") {
        // 거대 붉은 관인(옥새) 도장
        ctx.shadowColor = "#FF3B30";
        ctx.shadowBlur = 18;
        ctx.fillStyle = "#C1121F";
        ctx.strokeStyle = "#FFD166";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-34, -56, 68, 52, 8);
        ctx.fill();
        ctx.stroke();

        // 옥새 손잡이
        ctx.fillStyle = "#780000";
        ctx.beginPath();
        ctx.roundRect(-16, -78, 32, 24, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#FFD166";
        ctx.font = "900 24px serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("官印", 0, -30);
      } else if (hz.kind === "pagoda") {
        // 천지 돌탑 낙하
        for (let tier = 0; tier < 5; tier++) {
          const w = 34 - tier * 5.5;
          const ty = -8 - tier * 14;
          ctx.fillStyle = tier % 2 === 0 ? "#5C5470" : "#7C7394";
          ctx.strokeStyle = "#1F1B2C";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(0, ty, w, 9, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 3. 사인검 베기 궤적 & 반월참 검기
    for (const s of this.slashArcs) {
      const t = 1 - s.life / s.maxLife;
      const alpha = Math.max(0, s.life / s.maxLife);
      const dir = s.step === 2 ? -1 : 1;
      const startA = s.angle - s.arcRad * 0.5;
      const endA = s.angle + s.arcRad * 0.5;

      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.globalAlpha = alpha;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = s.isCrescentSkill ? 22 : 14;

      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.isCrescentSkill ? 18 * alpha : 11 * alpha;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, s.radius * (0.86 + t * 0.16), startA, endA);
      ctx.stroke();

      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = s.isCrescentSkill ? 6 * alpha : 3.5 * alpha;
      ctx.beginPath();
      ctx.arc(0, 0, s.radius * (0.88 + t * 0.16), startA + 0.12, endA - 0.12);
      ctx.stroke();

      if (s.swordSprite) {
        const sweepAngle = s.angle + dir * (-s.arcRad * 0.45 + s.arcRad * 0.9 * t);
        ctx.rotate(sweepAngle + Math.PI * 0.25);
        const swSize = s.isCrescentSkill ? 74 : 54;
        ctx.drawImage(s.swordSprite, 10, -swSize + 10, swSize, swSize);
      }
      ctx.restore();
    }

    // 4. 천벌 사인뢰 & 금척 뇌전 황금 벼락
    for (const b of this.lightningBolts) {
      const alpha = Math.max(0, b.life / b.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.shadowColor = "#FFD166";
      ctx.shadowBlur = 18;
      ctx.strokeStyle = "#FFD166";
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (const seg of b.segments) {
        ctx.moveTo(seg.x0, seg.y0);
        ctx.lineTo(seg.x1, seg.y1);
      }
      ctx.stroke();

      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // 5. 타격 파티클
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 6. 데미지 및 MISS 플로팅 텍스트
    for (const ft of this.floatingTexts) {
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.5);
      const popScale = ft.boldPop && ft.life > ft.maxLife * 0.7 ? 1.18 : 1.0;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(ft.x, ft.y);
      ctx.scale(popScale, popScale);
      ctx.font = `900 ${ft.size}px "Pretendard", "Malgun Gothic", sans-serif`;
      ctx.textAlign = "center";
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = "rgba(8, 12, 20, 0.92)";
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }
  }
}
