window.MG = window.MG || {};

(function (MG) {
  'use strict';

  const { U, C } = MG;
  const E = {};

  let nextUid = 1;

  E.makeWeaponInstance = (weaponId, tier = 0, cursed = false) => {
    const def = C.WEAPONS[weaponId] || C.WEAPONS.autocannon;
    const curseBoost = cursed ? U.randRange(0.24, 0.38) : 0;
    const curseVal = cursed ? U.randInt(3, 7) : 0;
    const baseCost = Math.round(def.baseCost * Math.pow(1.75, Math.min(3, tier)) * (cursed ? 1.2 : 1));
    return {
      uid: nextUid++,
      id: def.id,
      tier: U.clamp(tier, 0, 4), // 0..3 = I..IV, 4 = ★神话觉醒
      cursed,
      curseBoost,
      curseVal,
      paidCost: baseCost,
      cd: Math.random() * 0.18,
      angle: -Math.PI * 0.5,
      recoil: 0,
      lastWaveDmg: 0,
      totalDmg: 0,
    };
  };

  E.createPlayer = (chassisId, dangerLv = 1) => {
    const ch = C.CHASSIS.find((c) => c.id === chassisId) || C.CHASSIS[0];
    const danger = C.DANGERS.find((d) => d.lv === dangerLv) || C.DANGERS[0];
    const baseStats = {};
    C.STATS_META.forEach((s) => { baseStats[s.key] = 0; });
    baseStats.maxHp = 28;
    if (ch.initStats) {
      Object.entries(ch.initStats).forEach(([k, v]) => { baseStats[k] = v; });
    }

    const p = {
      chassis: ch,
      x: 0, y: 0, vx: 0, vy: 0,
      radius: ch.radius || 21,
      legAngle: -Math.PI * 0.5,
      torsoAngle: -Math.PI * 0.5,
      walkPhase: 0,
      lastStepIndex: 0,
      squash: 1,

      baseStats,
      stats: {},
      activeSets: {},

      maxHp: baseStats.maxHp,
      hp: baseStats.maxHp,
      hpGhost: baseStats.maxHp,
      regenAcc: 0,
      lifeStealCd: 0,

      dashCd: ch.dashCd,
      dashTimer: 0,
      dashRecharge: 0,
      dashDirX: 0,
      dashDirY: -1,
      perfectDashChecked: false,
      perfectBuffTimer: 0, // 极限闪避后 3s 狂热增益
      invuln: 0,

      skillCd: ch.skill.cd,
      skillTimer: 0,
      overdriveTimer: 0,
      aegisTimer: 0,
      turretOverclockTimer: 0,
      ultCharge: 35, // 开局带 35% 能量，第一波中后段即可体验爽快大招！
      hitFlash: 0,

      // 升级经验曲线大幅拉长且扎实（不再一波连升两三级）
      level: 1,
      xp: 0,
      xpNext: 38,
      pendingLevelUps: 0,
      pendingCrates: 0, // 本波拾取的战利品军械宝箱（波末开箱白嫖或折现！）
      coins: 25 + (danger.coinBonus || 0),

      weapons: (ch.startWeapons || ['autocannon', 'missile']).map((wid) => E.makeWeaponInstance(wid, 0, false)),
      items: [],
      itemMap: {},
      afterimages: [],
    };

    E.recalcStats(p);
    p.hp = p.maxHp;
    p.hpGhost = p.maxHp;
    return p;
  };

  E.xpRequiredForLevel = (lvl) => Math.round(38 + lvl * 26 + Math.pow(lvl, 1.82) * 8);

  E.recalcStats = (p) => {
    const s = {};
    C.STATS_META.forEach((m) => { s[m.key] = p.baseStats[m.key] || 0; });

    for (const it of p.items) {
      const def = C.ITEMS.find((d) => d.id === it.id);
      if (!def) continue;
      if (def.stats) {
        Object.entries(def.stats).forEach(([k, v]) => {
          const mult = it.count + it.cursedCount * 0.35;
          s[k] = (s[k] || 0) + Math.round(v * mult);
        });
      }
      s.curse += it.curseVal || 0;
    }

    const sets = {};
    for (const w of p.weapons) {
      s.curse += w.curseVal || 0;
      const def = C.WEAPONS[w.id];
      if (def && def.sets) {
        for (const tag of def.sets) {
          sets[tag] = (sets[tag] || 0) + 1;
        }
      }
    }
    p.activeSets = sets;

    Object.entries(sets).forEach(([tag, cnt]) => {
      const setDef = C.SETS[tag];
      if (!setDef || cnt < 2) return;
      const idx = Math.min(6, cnt);
      s[setDef.stat] = (s[setDef.stat] || 0) + setDef.bonuses[idx];
    });

    if (p.itemMap['greed_furnace']) {
      s.dmgPct += Math.floor(p.coins / 20) * 1.5 * p.itemMap['greed_furnace'].count;
    }

    s.maxHp = Math.max(1, Math.round(s.maxHp));
    s.dmgPct = Math.round(s.dmgPct);
    p.stats = s;
    const oldMax = p.maxHp || s.maxHp;
    p.maxHp = s.maxHp;
    if (p.maxHp > oldMax) p.hp += (p.maxHp - oldMax);
    p.hp = U.clamp(p.hp, 1, p.maxHp);
  };

  // 计算武器完整实时面板（支持 ★ 神话形态质变词条！）
  E.computeWeaponStats = (player, w) => {
    const def = C.WEAPONS[w.id];
    const s = player.stats;
    const isMythic = w.tier >= 4;
    const tierMult = C.TIER_MULT[w.tier] || 1;
    const curseMult = 1 + (w.curseBoost || 0);
    const rawBase = Math.round(def.baseDmg * tierMult * curseMult);

    let flatBonus = 0;
    const scaleParts = [];
    if (def.scaling) {
      Object.entries(def.scaling).forEach(([statKey, ratio]) => {
        const meta = C.STAT_MAP[statKey];
        const statVal = statKey === 'maxHp' ? player.maxHp : (s[statKey] || 0);
        const effRatio = isMythic ? ratio * 1.25 : ratio;
        flatBonus += statVal * effRatio;
        scaleParts.push(`${effRatio >= 0 ? '+' : ''}${Math.round(effRatio * 100)}%${meta ? meta.icon : ''}`);
      });
    }

    const globalMult = Math.max(0.2, 1 + (s.dmgPct || 0) / 100);
    const finalDmg = Math.max(1, Math.round((rawBase + flatBonus) * globalMult));

    const perfectBonus = player.perfectBuffTimer > 0 ? 35 : 0;
    const aspd = (s.atkSpd || 0) + (player.overdriveTimer > 0 ? 55 : 0) + perfectBonus;
    const tierSpd = (1 + Math.min(3, w.tier) * 0.1) * (isMythic && w.id === 'autocannon' ? 1.35 : isMythic ? 1.18 : 1);
    const cd = aspd >= 0
      ? Math.max(0.045, def.cd / (tierSpd * (1 + aspd / 100)))
      : (def.cd * (1 - aspd / 100)) / tierSpd;

    const critChance = U.clamp(def.baseCrit + w.tier * 0.03 + ((s.critPct || 0) + perfectBonus) / 100, 0.01, 1.0);
    const critMult = +(def.critMult + w.tier * 0.12 + (w.cursed ? 0.2 : 0)).toFixed(2);
    const rangeBonus = def.melee ? (s.range || 0) * 0.5 : (s.range || 0);
    const range = Math.max(65, Math.round(def.range + w.tier * 18 + rangeBonus));
    const knockback = Math.max(0, Math.round(def.knockback + (s.knockback || 0)));

    let pierce = def.pierce >= 99 ? 99 : Math.max(0, (def.pierce || 0) + (s.pierce || 0));
    let bounce = def.melee || def.beam || def.mortar ? 0 : Math.max(0, (s.bounce || 0));
    if (isMythic && w.id === 'pulse') { pierce += 2; bounce += 2; }
    if (isMythic && w.id === 'autocannon') { pierce += 1; }

    let pellets = (def.pellets || 1) + (w.id === 'flak' ? Math.min(3, w.tier) : 0);
    if (isMythic) {
      if (w.id === 'flak') pellets = 9;
      else if (w.id === 'autocannon' || w.id === 'flamer') pellets = 2;
      else if (w.id === 'missile') pellets = 3;
      else if (w.id === 'mortar') pellets = 2;
    }

    const extraLs = isMythic && w.id === 'flamer' ? 5 : 0;
    const lifeStealPct = Math.max(0, Math.round((def.lifeSteal || 0) * 100 + extraLs + (s.lifeSteal || 0)));
    const baseSplash = def.splash ? def.splash + w.tier * 12 + (isMythic && w.id === 'nuke' ? 45 : 0) : (isMythic && (w.id === 'autocannon' || w.id === 'flak') ? 42 : 0);
    const splash = baseSplash ? Math.round(baseSplash * Math.max(0.4, 1 + (s.explosionSize || 0) / 100)) : 0;
    const recycleVal = Math.max(5, Math.round((w.paidCost || def.baseCost) * 0.5));

    return {
      def,
      isMythic,
      displayName: isMythic ? def.mythicName : `${def.name} ${C.TIER_LABELS[w.tier]}`,
      rawBase,
      finalDmg,
      pellets,
      scaleFormula: scaleParts.join(' '),
      cd,
      critChance,
      critMult,
      range,
      knockback,
      pierce,
      bounce,
      lifeStealPct,
      splash,
      recycleVal,
      note: isMythic ? def.mythicNote : def.note,
    };
  };

  // 检查 IV 阶武器是否满足【★神话觉醒】条件：已达 IV 阶 + 拥有至少 3 件同系羁绊 + 支付觉醒费
  E.getAwakenInfo = (player, w) => {
    if (!w || w.tier !== 3) return null;
    const def = C.WEAPONS[w.id];
    const maxSet = Math.max(...def.sets.map((tag) => player.activeSets[tag] || 0));
    const cost = Math.round(def.baseCost * 3.2);
    return {
      ready: maxSet >= 3 && player.coins >= cost,
      hasSynergy: maxSet >= 3,
      cost,
      mythicName: def.mythicName,
      mythicNote: def.mythicNote,
    };
  };

  E.addItem = (player, itemId, cursed = false, curseVal = 0) => {
    const def = C.ITEMS.find((i) => i.id === itemId);
    if (!def) return false;
    if (def.awakenToken) {
      const target = player.weapons.find((w) => w.tier === 3);
      if (target) target.tier = 4;
    }
    let entry = player.itemMap[itemId];
    if (entry && def.limit > 0 && entry.count >= def.limit) return false;
    if (!entry) {
      entry = { id: itemId, count: 0, cursedCount: 0, curseVal: 0, trackedVal: 0 };
      player.itemMap[itemId] = entry;
      player.items.push(entry);
    }
    entry.count += 1;
    if (cursed) {
      entry.cursedCount += 1;
      entry.curseVal += curseVal;
    }
    E.recalcStats(player);
    return true;
  };

  E.findCombinePartnerIndex = (player, slotIdx) => {
    const w = player.weapons[slotIdx];
    if (!w || w.tier >= 3) return -1;
    for (let i = 0; i < player.weapons.length; i++) {
      if (i !== slotIdx && player.weapons[i].id === w.id && player.weapons[i].tier === w.tier) {
        return i;
      }
    }
    return -1;
  };

  E.combineWeapons = (player, slotIdx) => {
    const partnerIdx = E.findCombinePartnerIndex(player, slotIdx);
    if (partnerIdx === -1) return false;
    const target = player.weapons[slotIdx];
    const partner = player.weapons[partnerIdx];
    target.tier += 1;
    target.paidCost = (target.paidCost || 15) + (partner.paidCost || 15);
    if (partner.cursed && !target.cursed) {
      target.cursed = true;
      target.curseBoost = partner.curseBoost;
      target.curseVal = partner.curseVal;
    }
    player.weapons.splice(partnerIdx, 1);
    E.recalcStats(player);
    return true;
  };

  E.canEquipOrMergeWeapon = (player, weaponId, tier) => {
    if (player.weapons.length < C.MAX_WEAPONS) return 'equip';
    if (tier < 3) {
      const idx = player.weapons.findIndex((w) => w.id === weaponId && w.tier === tier);
      if (idx !== -1) return 'merge';
    }
    return null;
  };

  E.equipShopWeapon = (player, offer) => {
    const mode = E.canEquipOrMergeWeapon(player, offer.itemId, offer.tier);
    if (!mode) return false;
    if (mode === 'equip') {
      const inst = E.makeWeaponInstance(offer.itemId, offer.tier, offer.cursed);
      inst.paidCost = offer.price;
      if (offer.cursed) {
        inst.curseBoost = offer.curseBoost;
        inst.curseVal = offer.curseVal;
      }
      player.weapons.push(inst);
    } else {
      const idx = player.weapons.findIndex((w) => w.id === offer.itemId && w.tier === offer.tier);
      const target = player.weapons[idx];
      target.tier += 1;
      target.paidCost += offer.price;
      if (offer.cursed) {
        target.cursed = true;
        target.curseBoost = Math.max(target.curseBoost || 0, offer.curseBoost || 0.25);
        target.curseVal = (target.curseVal || 0) + (offer.curseVal || 3);
      }
    }
    E.recalcStats(player);
    return true;
  };

  E.rollTier = (wave, luck = 0) => {
    const lb = luck * 0.003;
    const p3 = wave >= 7 ? U.clamp((wave - 6) * 0.022 + lb * 0.4, 0, 0.24) : 0;
    const p2 = wave >= 4 ? U.clamp((wave - 3) * 0.048 + lb * 0.7, 0, 0.38) : 0;
    const p1 = wave >= 2 ? U.clamp(0.18 + wave * 0.036 + lb, 0, 0.52) : 0.14 + lb;
    const r = Math.random();
    if (r < p3) return 3;
    if (r < p3 + p2) return 2;
    if (r < p3 + p2 + p1) return 1;
    return 0;
  };

  E.rollCrateItem = (player, wave) => {
    const tier = Math.min(3, E.rollTier(wave + 2, (player.stats.luck || 0) + 15));
    const avail = C.ITEMS.filter((it) => {
      if (it.awakenToken && !player.weapons.some((w) => w.tier === 3)) return false;
      const owned = player.itemMap[it.id];
      if (it.limit > 0 && owned && owned.count >= it.limit) return false;
      return it.tier <= Math.max(1, tier);
    });
    let pool = avail.filter((it) => it.tier === tier);
    if (pool.length === 0) pool = avail;
    const pick = pool[Math.floor(Math.random() * pool.length)] || C.ITEMS[0];
    const cursed = Math.random() < U.clamp((player.stats.curse || 0) * 0.015, 0, 0.5);
    return {
      def: pick,
      cursed,
      curseVal: cursed ? U.randInt(3, 6) : 0,
      sellVal: Math.max(10, Math.round(pick.cost * (0.55 + wave * 0.04))),
    };
  };

  E.rollLevelChoices = (player, wave, count = 4) => {
    const pool = C.LEVEL_UPGRADES.slice();
    const out = [];
    while (out.length < count && pool.length > 0) {
      const idx = Math.floor(Math.random() * pool.length);
      const pick = pool.splice(idx, 1)[0];
      const tier = E.rollTier(wave, player.stats.luck || 0);
      out.push({
        stat: pick.stat,
        name: pick.name,
        tier,
        val: pick.vals[tier],
        meta: C.STAT_MAP[pick.stat],
      });
    }
    return out;
  };

  E.rollShopOffers = (player, wave, prevOffers = []) => {
    const offers = [];
    const usedIds = new Set();
    for (let i = 0; i < 4; i++) {
      if (prevOffers[i] && prevOffers[i].locked && !prevOffers[i].sold) {
        offers.push(prevOffers[i]);
        usedIds.add(prevOffers[i].kind + ':' + prevOffers[i].itemId);
      } else {
        offers.push(null);
      }
    }

    const curseChance = U.clamp((player.stats.curse || 0) * 0.012, 0, 0.48);
    const ownedTags = Object.keys(player.activeSets || {});
    const hasTier4Weapon = player.weapons.some((w) => w.tier === 3);

    for (let i = 0; i < 4; i++) {
      if (offers[i]) continue;
      const wantWeapon = i === 0 || (i === 1 && Math.random() < 0.65);
      const tier = E.rollTier(wave, player.stats.luck || 0);
      const cursed = Math.random() < curseChance;
      const curseBoost = cursed ? +(0.24 + Math.random() * 0.14).toFixed(2) : 0;
      const curseVal = cursed ? U.randInt(3, 6) : 0;

      if (wantWeapon) {
        const wPool = Object.values(C.WEAPONS).filter((w) => tier >= (w.minTier || 0));
        let pick = wPool[Math.floor(Math.random() * wPool.length)];
        if (ownedTags.length > 0 && Math.random() < 0.56) {
          const matching = wPool.filter((w) =>
            player.weapons.some((pw) => pw.id === w.id) || w.sets.some((t) => ownedTags.includes(t))
          );
          if (matching.length > 0) pick = matching[Math.floor(Math.random() * matching.length)];
        }
        const t = Math.max(tier, pick.minTier || 0);
        const price = Math.round(pick.baseCost * Math.pow(1.72, t) * (1 + (wave - 1) * 0.09) * (cursed ? 1.15 : 1));
        offers[i] = {
          kind: 'weapon', itemId: pick.id, tier: t, price,
          cursed, curseBoost, curseVal, locked: false, sold: false,
        };
      } else {
        const availItems = C.ITEMS.filter((it) => {
          if (usedIds.has('item:' + it.id)) return false;
          if (it.awakenToken && !hasTier4Weapon) return false;
          const owned = player.itemMap[it.id];
          if (it.limit > 0 && owned && owned.count >= it.limit) return false;
          return it.tier <= Math.max(1, tier + 1);
        });
        let tierItems = availItems.filter((it) => it.tier === tier);
        if (tierItems.length === 0) tierItems = availItems;
        const pick = tierItems[Math.floor(Math.random() * tierItems.length)] || C.ITEMS[7];
        usedIds.add('item:' + pick.id);
        const price = Math.round(pick.cost * (1 + (wave - 1) * 0.1) * (cursed ? 1.15 : 1));
        offers[i] = {
          kind: 'item', itemId: pick.id, tier: pick.tier, price,
          cursed, curseBoost, curseVal, locked: false, sold: false,
        };
      }
    }
    return offers;
  };

  let nextEnemyId = 1;
  E.createEnemy = (type, x, y, wave = 1, cursed = false, danger = C.DANGERS[0]) => {
    const def = C.ENEMIES[type] || C.ENEMIES.swarmer;
    const waveHpMult = type === 'boss' || type === 'elite'
      ? 1 + (wave - 1) * 0.25
      : 1 + (wave - 1) * 0.32 + Math.pow(Math.max(0, wave - 4), 1.52) * 0.08;
    const waveDmgMult = 1 + (wave - 1) * 0.16;
    const dHp = danger ? danger.hpMult : 1;
    const dDmg = danger ? danger.dmgMult : 1;
    const dSpd = danger && danger.lv >= 3 ? 1.08 : 1;
    const maxHp = Math.max(4, Math.round(def.hp * waveHpMult * dHp * (cursed ? 1.7 : 1)));

    const eliteCfg = (type === 'elite' || type === 'boss')
      ? (C.ELITE_CONFIGS[wave] || C.ELITE_CONFIGS[20])
      : null;

    return {
      id: nextEnemyId++,
      type,
      name: eliteCfg ? eliteCfg.name : def.name,
      eliteStyle: eliteCfg ? eliteCfg.style : null,
      cursed,
      x, y, vx: 0, vy: 0,
      radius: def.radius * (cursed ? 1.12 : 1),
      hp: maxHp,
      maxHp,
      speed: def.speed * dSpd * (cursed ? 1.1 : 1),
      damage: Math.max(1, Math.round(def.damage * waveDmgMult * dDmg * (cursed ? 1.25 : 1))),
      splash: def.splash || 0,
      dropChance: def.dropChance !== undefined ? def.dropChance : 0.65,
      coins: Math.round(def.coins * (cursed ? 2.4 : 1)),
      xp: def.xp,
      dropsCrate: !!def.dropsCrate,
      frontalShield: !!def.frontalShield,
      color: cursed ? '#7e3ff2' : (eliteCfg ? eliteCfg.color : def.color),
      accent: cursed ? '#e0b3ff' : def.accent,
      angle: Math.random() * Math.PI * 2,
      fireTimer: U.randRange(0.4, def.fireCd || 2.0),
      fireCd: def.fireCd || 2.0,
      burstLeft: 0,
      burstGap: 0,
      aimTimer: 0,
      aimAngle: 0,
      aimDist: 580,
      chargeWindup: 0,
      chargeTimer: def.chargeCd || 2.9,
      charging: 0,
      chargeVx: 0,
      chargeVy: 0,
      summonTimer: def.summonCd || 3.4,
      healTimer: 0.6,
      healTargetId: null,
      laserRot: Math.random() * Math.PI,
      fleeLife: type === 'loot_drone' ? 9.5 : 0,
      fleeAngle: Math.random() * Math.PI * 2,
      range: def.range || 380,
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      hitFlash: 0,
      stunTimer: 0,
      slowTimer: 0,
      buffTimer: 0,
      bossPhase: 0,
      bossTimer: 1.3,
      sweepAngle: 0,
      sweepActive: false,
      sweepWindup: 0,
      enraged: false,
    };
  };

  E.createFriendlyTurret = (x, y, player, heavy = false) => {
    const eng = Math.max(0, player.stats.engineering || 0);
    return {
      x, y,
      heavy,
      radius: heavy ? 20 : 16,
      angle: -Math.PI * 0.5,
      cd: U.randRange(0.05, 0.25),
      fireCd: Math.max(0.12, (heavy ? 0.28 : 0.48) / (1 + eng * 0.045)),
      damage: Math.max(5, Math.round((heavy ? 16 : 8) + eng * (heavy ? 2.8 : 1.9))),
      range: (heavy ? 480 : 370) + eng * 4,
      recoil: 0,
    };
  };

  E.createProjectile = (opts) => ({
    x: opts.x, y: opts.y,
    vx: opts.vx, vy: opts.vy,
    angle: Math.atan2(opts.vy, opts.vx),
    radius: opts.radius || 4.5,
    damage: opts.damage || 8,
    fromPlayer: !!opts.fromPlayer,
    kind: opts.kind || 'bullet',
    color: opts.color || '#ffe08a',
    life: opts.life || 1.2,
    pierce: opts.pierce || 0,
    bounce: opts.bounce || 0,
    knockback: opts.knockback || 0,
    lifeStealPct: opts.lifeStealPct || 0,
    splash: opts.splash || 0,
    stunOnHit: opts.stunOnHit || 0,
    hitIds: new Set(),
    targetId: opts.targetId || null,
    homing: opts.homing || 0,
    isCrit: !!opts.isCrit,
    weaponRef: opts.weaponRef || null,
    extraCoinChance: opts.extraCoinChance || 0,
    perfectTriggered: false,
  });

  E.createMortar = (x, y, tx, ty, radius, damage, fromPlayer, color = '#ff6b42', flightTime = 0.85, weaponRef = null) => ({
    sx: x, sy: y, x, y, tx, ty, radius, damage, fromPlayer, color, t: 0, duration: flightTime, weaponRef,
  });

  E.createHazardPool = (x, y, radius, kind = 'acid', duration = 4.5, damage = 6) => ({
    x, y, radius, kind, t: 0, duration, damage, tick: 0,
  });

  E.createParticle = (opts) => ({
    x: opts.x, y: opts.y,
    vx: opts.vx || 0, vy: opts.vy || 0,
    size: opts.size || 4,
    endSize: opts.endSize !== undefined ? opts.endSize : 0.5,
    color: opts.color || '#ffffff',
    alpha: opts.alpha !== undefined ? opts.alpha : 1,
    life: opts.life || 0.4,
    maxLife: opts.life || 0.4,
    drag: opts.drag !== undefined ? opts.drag : 0.9,
    kind: opts.kind || 'circle',
    angle: opts.angle || 0,
  });

  E.createRing = (x, y, maxR, color, duration = 0.36, lineWidth = 4) => ({
    x, y, r: 8, maxR, color, t: 0, duration, lineWidth,
  });

  E.createBeam = (x1, y1, x2, y2, color, width = 8, duration = 0.2) => ({
    x1, y1, x2, y2, color, width, t: 0, duration,
  });

  E.createSlash = (x, y, angle, radius, color, duration = 0.16, fullCircle = false) => ({
    x, y, angle, radius, color, t: 0, duration, fullCircle,
  });

  E.createText = (x, y, text, color = '#fff', size = 14) => ({
    x, y,
    vy: -54 - Math.random() * 20,
    vx: (Math.random() - 0.5) * 28,
    text, color, size, t: 0, duration: 0.7,
  });

  // 掉落物带有严格生存倒计时（超时快闪后消失，拒绝满屏垃圾溢出！）
  E.createPickup = (kind, x, y, value = 1) => {
    const a = Math.random() * Math.PI * 2;
    const spd = 45 + Math.random() * 75;
    const maxLife = kind === 'coin' ? C.COIN_LIFETIME : 14.0;
    return {
      kind, // coin, repair, crate
      x, y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      value,
      life: maxLife,
      maxLife,
      bob: Math.random() * Math.PI * 2,
    };
  };

  MG.E = E;
})(window.MG);
