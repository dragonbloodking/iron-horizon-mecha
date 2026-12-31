window.MG = window.MG || {};

(function (MG) {
  'use strict';

  const { U, C } = MG;

  const E = {};

  E.createPlayer = (chassisId) => {
    const ch = C.CHASSIS.find((c) => c.id === chassisId) || C.CHASSIS[0];
    return {
      chassis: ch,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: ch.id === 'bastion' ? 24 : ch.id === 'strider' ? 19 : 21,
      legAngle: -Math.PI / 2,
      torsoAngle: -Math.PI / 2,
      walkPhase: 0,
      lastStepIndex: 0,
      barrelSide: 0,
      recoilL: 0,
      recoilR: 0,

      // 生命/护盾/热量
      maxHull: ch.hull,
      hull: ch.hull,
      hullGhost: ch.hull,
      maxShield: ch.shield,
      shield: ch.shield,
      shieldRegen: ch.shieldRegen,
      shieldDelay: 0,
      heat: 0,
      heatCap: ch.heatCap,
      coolRate: ch.coolRate,
      overheated: false,
      venting: false,
      ambientWarn: 0,

      // 机动与技能
      speed: ch.speed,
      dashCharges: ch.dashCharges,
      maxDashCharges: ch.dashCharges,
      dashCd: ch.dashCd,
      dashTimer: 0,
      dashRecharge: 0,
      dashDirX: 0,
      dashDirY: -1,
      invuln: 0,
      primaryTimer: 0,
      secondaryTimer: 0,
      secondaryCd: ch.secondary.cooldown,
      skillTimer: 0,
      skillCd: ch.skill.cooldown,
      overdriveTimer: 0,
      aegisTimer: 0,
      hitFlash: 0,
      muzzleFlash: 0,
      muzzleAngle: 0,

      // 成长与构筑
      level: 1,
      xp: 0,
      xpNext: 75,
      scrap: 0,
      upgrades: {},
      stats: {
        damageMult: 1,
        fireRateMult: 1,
        multishot: 0,
        pierce: 0,
        explosive: 0,
        missileExtra: 0,
        arcLevel: 0,
        vampiric: 0,
        magnetRange: 135,
        scrapMult: 1,
        dashEmp: 0,
        critChance: 0.08,
        critMult: 1.75,
        thermalBonus: 0.2,
        orbitalLevel: 0,
        orbitalTimer: 5.5,
        novaVent: 0,
      },

      afterimages: [],
    };
  };

  E.applyUpgrade = (player, upgId) => {
    const def = C.UPGRADES.find((u) => u.id === upgId);
    if (!def) return;
    const prev = player.upgrades[upgId] || 0;
    if (prev >= def.max) return;
    player.upgrades[upgId] = prev + 1;
    const s = player.stats;

    switch (upgId) {
      case 'multishot':
        s.multishot += 1;
        break;
      case 'pierce':
        s.pierce += 1;
        s.damageMult += 0.12;
        break;
      case 'explosive':
        s.explosive += 1;
        break;
      case 'firerate':
        s.fireRateMult *= 1.16;
        s.thermalBonus += 0.08;
        break;
      case 'damage':
        s.damageMult += 0.18;
        break;
      case 'missile_pod':
        player.secondaryCd *= 0.85;
        s.missileExtra += 1;
        break;
      case 'arc':
        s.arcLevel += 1;
        break;
      case 'cooler':
        player.coolRate *= 1.24;
        player.heatCap += 15;
        break;
      case 'hull':
        player.maxHull += 35;
        player.hull = Math.min(player.maxHull, player.hull + 45);
        break;
      case 'shield':
        player.maxShield += 28;
        player.shield = Math.min(player.maxShield, player.shield + 28);
        player.shieldRegen *= 1.25;
        break;
      case 'thruster':
        player.speed *= 1.12;
        player.dashCd *= 0.85;
        break;
      case 'vampiric':
        s.vampiric += 3.5;
        break;
      case 'magnet':
        s.magnetRange += 60;
        s.scrapMult += 0.2;
        break;
      case 'dash_emp':
        s.dashEmp += 1;
        break;
      case 'crit':
        s.critChance = Math.min(0.85, s.critChance + 0.14);
        s.critMult += 0.3;
        break;
      case 'orbital':
        s.orbitalLevel += 1;
        s.orbitalTimer = Math.min(s.orbitalTimer, 1.5);
        break;
      case 'nova_vent':
        s.novaVent += 1;
        break;
    }
  };

  E.rollUpgrades = (player, count = 3) => {
    const pool = C.UPGRADES.filter((u) => (player.upgrades[u.id] || 0) < u.max);
    const chosen = [];
    const available = pool.slice();
    while (chosen.length < count && available.length > 0) {
      let totalW = 0;
      for (const u of available) {
        totalW += C.RARITY[u.rarity].weight;
      }
      let r = Math.random() * totalW;
      let pickIdx = 0;
      for (let i = 0; i < available.length; i++) {
        r -= C.RARITY[available[i].rarity].weight;
        if (r <= 0) {
          pickIdx = i;
          break;
        }
      }
      chosen.push(available[pickIdx]);
      available.splice(pickIdx, 1);
    }
    return chosen;
  };

  let nextEnemyId = 1;
  E.createEnemy = (type, x, y, threat = 1, bossMeta = null) => {
    const def = C.ENEMIES[type] || C.ENEMIES.drone;
    const hpScale = type === 'boss'
      ? 1 + (threat - 1) * 0.32
      : 1 + (threat - 1) * 0.22;
    const dmgScale = 1 + (threat - 1) * 0.14;
    const maxHp = Math.round(def.hp * hpScale);
    return {
      id: nextEnemyId++,
      type,
      name: (bossMeta && bossMeta.name) || def.name,
      x,
      y,
      homeX: x,
      homeY: y,
      aggro: type === 'boss',
      vx: 0,
      vy: 0,
      radius: def.radius,
      hp: maxHp,
      maxHp,
      speed: def.speed,
      damage: def.damage * dmgScale,
      splash: def.splash || 0,
      scrap: Math.round(def.scrap * (1 + (threat - 1) * 0.12)),
      score: Math.round(def.score * (1 + (threat - 1) * 0.2)),
      color: def.color,
      accent: def.accent,
      angle: Math.random() * Math.PI * 2,
      legAngle: Math.random() * Math.PI * 2,
      walkPhase: Math.random() * 6,
      fireTimer: U.randRange(0.4, (def.fireCd || 1.8)),
      fireCd: def.fireCd || 1.8,
      aimTimer: 0,
      aimAngle: 0,
      range: def.range || 380,
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      strafeTimer: U.randRange(1.5, 3.5),
      hitFlash: 0,
      stunTimer: 0,
      slowTimer: 0,
      // Boss 专用状态
      bossPhase: 0,
      bossTimer: 1.5,
      sweepAngle: 0,
      sweepActive: false,
      sweepWindup: 0,
      sweepDir: 1,
      bossChunkKey: bossMeta ? bossMeta.chunkKey : null,
      shieldPylons: type === 'boss' ? 3 : 0,
    };
  };

  E.createProjectile = (opts) => ({
    x: opts.x,
    y: opts.y,
    prevX: opts.x,
    prevY: opts.y,
    vx: opts.vx,
    vy: opts.vy,
    angle: Math.atan2(opts.vy, opts.vx),
    radius: opts.radius || 4,
    damage: opts.damage || 10,
    fromPlayer: !!opts.fromPlayer,
    kind: opts.kind || 'bullet', // bullet, pulse, flak, missile, enemy, rail
    color: opts.color || '#ffe08a',
    life: opts.life || 1.2,
    maxLife: opts.life || 1.2,
    pierce: opts.pierce || 0,
    splash: opts.splash || 0,
    hitIds: opts.pierce ? new Set() : null,
    targetId: opts.targetId || null,
    homing: opts.homing || 0,
    isCrit: !!opts.isCrit,
    isThermal: !!opts.isThermal,
  });

  E.createMortar = (x, y, tx, ty, radius, damage, fromPlayer, color = '#ff5e3a', flightTime = 1.05) => ({
    sx: x,
    sy: y,
    x,
    y,
    tx,
    ty,
    radius,
    damage,
    fromPlayer,
    color,
    t: 0,
    duration: flightTime,
  });

  E.createParticle = (opts) => ({
    x: opts.x,
    y: opts.y,
    vx: opts.vx || 0,
    vy: opts.vy || 0,
    size: opts.size || 4,
    endSize: opts.endSize !== undefined ? opts.endSize : 0.5,
    color: opts.color || '#ffffff',
    alpha: opts.alpha !== undefined ? opts.alpha : 1,
    life: opts.life || 0.4,
    maxLife: opts.life || 0.4,
    drag: opts.drag !== undefined ? opts.drag : 0.92,
    glow: !!opts.glow,
    kind: opts.kind || 'circle', // circle, spark, smoke, casing, debris
    angle: opts.angle || 0,
    spin: opts.spin || 0,
  });

  E.createRing = (x, y, maxR, color, duration = 0.4, lineWidth = 4) => ({
    x,
    y,
    r: 8,
    maxR,
    color,
    t: 0,
    duration,
    lineWidth,
  });

  E.createBeam = (x1, y1, x2, y2, color, width = 8, duration = 0.22) => ({
    x1,
    y1,
    x2,
    y2,
    color,
    width,
    t: 0,
    duration,
  });

  E.createText = (x, y, text, color = '#fff', size = 14) => ({
    x,
    y,
    vy: -48 - Math.random() * 22,
    vx: (Math.random() - 0.5) * 32,
    text,
    color,
    size,
    t: 0,
    duration: 0.72,
  });

  E.createPickup = (kind, x, y, value = 10) => {
    const a = Math.random() * Math.PI * 2;
    const spd = 45 + Math.random() * 85;
    return {
      kind, // scrap, repair, core
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      value,
      life: 32,
      bob: Math.random() * Math.PI * 2,
    };
  };

  MG.E = E;
})(window.MG);
