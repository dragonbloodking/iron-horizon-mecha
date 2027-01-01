window.MG = window.MG || {};

(function (MG) {
  'use strict';

  const { U, C } = MG;
  const E = {};

  let nextUid = 1;

  E.makeWeaponInstance = (weaponId, tier = 0, cursed = false) => {
    const def = C.WEAPONS[weaponId] || C.WEAPONS.autocannon;
    const curseBoost = cursed ? U.randRange(0.22, 0.36) : 0;
    const curseVal = cursed ? U.randInt(3, 7) : 0;
    const baseCost = Math.round(def.baseCost * Math.pow(1.75, tier) * (cursed ? 1.2 : 1));
    return {
      uid: nextUid++,
      id: def.id,
      tier: U.clamp(tier, 0, 3),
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

  E.createPlayer = (chassisId) => {
    const ch = C.CHASSIS.find((c) => c.id === chassisId) || C.CHASSIS[0];
    const baseStats = {};
    C.STATS_META.forEach((s) => { baseStats[s.key] = 0; });
    baseStats.maxHp = 25;
    if (ch.initStats) {
      Object.entries(ch.initStats).forEach(([k, v]) => {
        baseStats[k] = v;
      });
    }

    const p = {
      chassis: ch,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: ch.radius || 21,
      legAngle: -Math.PI * 0.5,
      torsoAngle: -Math.PI * 0.5,
      walkPhase: 0,
      lastStepIndex: 0,
      squash: 1,

      baseStats,      // 初始 + 升级获得的基础属性
      stats: {},      // 实时叠加套装羁绊、道具与贪婪炉后的最终属性
      activeSets: {}, // 当前激活的武器标签计数 { heavy: 2, ... }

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
      invuln: 0,

      skillCd: ch.skill.cd,
      skillTimer: 0,
      overdriveTimer: 0,
      aegisTimer: 0,
      turretOverclockTimer: 0,
      hitFlash: 0,

      // 经济与波次成长
      level: 1,
      xp: 0,
      xpNext: 16,
      pendingLevelUps: 0,
      coins: 30,        // 初始启动合金，第一波完更有得逛
      baggedCoins: 0,   // 波次结束未捡到的地面合金转入储蓄袋，下波掉落翻倍拿回！

      weapons: (ch.startWeapons || ['autocannon', 'missile']).map((wid) => E.makeWeaponInstance(wid, 0, false)),
      items: [],        // [{ id, count, cursedCount, curseVal, trackedVal }]
      itemMap: {},      // id -> entry
      afterimages: [],
    };

    E.recalcStats(p);
    p.hp = p.maxHp;
    p.hpGhost = p.maxHp;
    return p;
  };

  // 汇总属性：基础/升级 + 全部道具 + 武器诅咒 + 套装羁绊 + 贪婪反应炉
  E.recalcStats = (p) => {
    const s = {};
    C.STATS_META.forEach((m) => { s[m.key] = p.baseStats[m.key] || 0; });

    // 道具加成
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

    // 武器附带诅咒与套装计数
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

    // 激活套装羁绊加成
    Object.entries(sets).forEach(([tag, cnt]) => {
      const setDef = C.SETS[tag];
      if (!setDef || cnt < 2) return;
      const idx = Math.min(6, cnt);
      s[setDef.stat] = (s[setDef.stat] || 0) + setDef.bonuses[idx];
    });

    // 贪婪反应炉动态加成
    if (p.itemMap['greed_furnace']) {
      const stacks = p.itemMap['greed_furnace'].count;
      s.dmgPct += Math.floor(p.coins / 20) * 1.5 * stacks;
    }

    s.maxHp = Math.max(1, Math.round(s.maxHp));
    s.dmgPct = Math.round(s.dmgPct);
    p.stats = s;
    const oldMax = p.maxHp || s.maxHp;
    p.maxHp = s.maxHp;
    if (p.maxHp > oldMax) p.hp += (p.maxHp - oldMax);
    p.hp = U.clamp(p.hp, 1, p.maxHp);
  };

  // 计算单把武器的完整实时面板数值（直接对标用户截图 #1 与 #2！）
  E.computeWeaponStats = (player, w) => {
    const def = C.WEAPONS[w.id];
    const s = player.stats;
    const tierMult = C.TIER_MULT[w.tier] || 1;
    const curseMult = 1 + (w.curseBoost || 0);
    const rawBase = Math.round(def.baseDmg * tierMult * curseMult);

    let flatBonus = 0;
    const scaleParts = [];
    if (def.scaling) {
      Object.entries(def.scaling).forEach(([statKey, ratio]) => {
        const meta = C.STAT_MAP[statKey];
        const statVal = statKey === 'maxHp' ? player.maxHp : (s[statKey] || 0);
        flatBonus += statVal * ratio;
        scaleParts.push(`${ ratio >= 0 ? '+' : '' }${Math.round(ratio * 100)}%${meta ? meta.icon : ''}`);
      });
    }

    const globalMult = Math.max(0.2, 1 + (s.dmgPct || 0) / 100);
    const finalDmg = Math.max(1, Math.round((rawBase + flatBonus) * globalMult));

    // 攻击速度修正
    const aspd = (s.atkSpd || 0) + (player.overdriveTimer > 0 ? 55 : 0);
    const tierSpd = 1 + w.tier * 0.1;
    const cd = aspd >= 0
      ? Math.max(0.05, def.cd / (tierSpd * (1 + aspd / 100)))
      : def.cd * (1 - aspd / 100) / tierSpd;

    const critChance = U.clamp(def.baseCrit + w.tier * 0.03 + (s.critPct || 0) / 100, 0.01, 1.0);
    const critMult = +(def.critMult + w.tier * 0.12 + (w.cursed ? 0.2 : 0)).toFixed(2);
    const rangeBonus = def.melee ? (s.range || 0) * 0.5 : (s.range || 0);
    const range = Math.max(60, Math.round(def.range + w.tier * 16 + rangeBonus));
    const knockback = Math.max(0, Math.round(def.knockback + (s.knockback || 0)));
    const pierce = def.pierce >= 99 ? 99 : Math.max(0, (def.pierce || 0) + (s.pierce || 0));
    const bounce = def.melee || def.beam || def.mortar ? 0 : Math.max(0, (def.bounce || 0) + (s.bounce || 0));
    const lifeStealPct = Math.max(0, Math.round((def.lifeSteal || 0) * 100 + (s.lifeSteal || 0)));
    const splash = def.splash ? Math.round((def.splash + w.tier * 10) * Math.max(0.4, 1 + (s.explosionSize || 0) / 100)) : 0;
    const recycleVal = Math.max(4, Math.round((w.paidCost || def.baseCost) * 0.5));

    return {
      def,
      rawBase,
      finalDmg,
      pellets: (def.pellets || 1) + (w.id === 'flak' ? w.tier : 0),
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
    };
  };

  // 添加道具到背包
  E.addItem = (player, itemId, cursed = false, curseVal = 0) => {
    const def = C.ITEMS.find((i) => i.id === itemId);
    if (!def) return false;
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

  // 检查某把已装备武器是否存在同款同品阶 (< IV) 可合成伙伴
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

  // 商店购买或自动合成武器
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

  // 根据波次与幸运抽取品阶 [0..3]
  E.rollTier = (wave, luck = 0) => {
    const lb = luck * 0.003;
    const p3 = wave >= 8 ? U.clamp((wave - 7) * 0.02 + lb * 0.4, 0, 0.22) : 0;
    const p2 = wave >= 4 ? U.clamp((wave - 3) * 0.045 + lb * 0.7, 0, 0.36) : 0;
    const p1 = wave >= 2 ? U.clamp(0.18 + wave * 0.035 + lb, 0, 0.52) : 0.14 + lb;
    const r = Math.random();
    if (r < p3) return 3;
    if (r < p3 + p2) return 2;
    if (r < p3 + p2 + p1) return 1;
    return 0;
  };

  // 升级时生成 4 张属性提升卡
  E.rollLevelChoices = (player, wave, count = 4) => {
    const pool = C.LEVEL_UPGRADES.slice();
    const out = [];
    while (out.length < count && pool.length > 0) {
      const idx = Math.floor(Math.random() * pool.length);
      const pick = pool.splice(idx, 1)[0];
      const tier = E.rollTier(wave, player.stats.luck || 0);
      const meta = C.STAT_MAP[pick.stat];
      out.push({
        stat: pick.stat,
        name: pick.name,
        tier,
        val: pick.vals[tier],
        meta,
      });
    }
    return out;
  };

  // 商店 4 格刷新（保留已锁定商品，支持侵蚀诅咒紫焰极品！）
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

    for (let i = 0; i < 4; i++) {
      if (offers[i]) continue;
      const wantWeapon = i === 0 || (i === 1 && Math.random() < 0.65);
      const tier = E.rollTier(wave, player.stats.luck || 0);
      const cursed = Math.random() < curseChance;
      const curseBoost = cursed ? +(0.24 + Math.random() * 0.14).toFixed(2) : 0;
      const curseVal = cursed ? U.randInt(3, 6) : 0;

      if (wantWeapon) {
        const wPool = Object.values(C.WEAPONS).filter((w) => tier >= (w.minTier || 0));
        // 像《土豆兄弟》一样：更高概率刷出与已拥有武器同款或同羁绊的武器，凑套装超爽！
        let pick = wPool[Math.floor(Math.random() * wPool.length)];
        if (ownedTags.length > 0 && Math.random() < 0.55) {
          const matching = wPool.filter((w) =>
            player.weapons.some((pw) => pw.id === w.id) || w.sets.some((t) => ownedTags.includes(t))
          );
          if (matching.length > 0) pick = matching[Math.floor(Math.random() * matching.length)];
        }
        const t = Math.max(tier, pick.minTier || 0);
        const price = Math.round(pick.baseCost * Math.pow(1.72, t) * (1 + (wave - 1) * 0.09) * (cursed ? 1.15 : 1));
        offers[i] = {
          kind: 'weapon',
          itemId: pick.id,
          tier: t,
          price,
          cursed,
          curseBoost,
          curseVal,
          locked: false,
          sold: false,
        };
      } else {
        const availItems = C.ITEMS.filter((it) => {
          if (usedIds.has('item:' + it.id)) return false;
          const owned = player.itemMap[it.id];
          if (it.limit > 0 && owned && owned.count >= it.limit) return false;
          return it.tier <= Math.max(1, tier + 1);
        });
        // 优先匹配刷到的品阶
        let tierItems = availItems.filter((it) => it.tier === tier);
        if (tierItems.length === 0) tierItems = availItems;
        const pick = tierItems[Math.floor(Math.random() * tierItems.length)] || C.ITEMS[0];
        usedIds.add('item:' + pick.id);
        const price = Math.round(pick.cost * (1 + (wave - 1) * 0.1) * (cursed ? 1.15 : 1));
        offers[i] = {
          kind: 'item',
          itemId: pick.id,
          tier: pick.tier,
          price,
          cursed,
          curseBoost,
          curseVal,
          locked: false,
          sold: false,
        };
      }
    }
    return offers;
  };

  // 生成敌方单位（支持紫焰诅咒强化怪：血量更高，掉落 2.2 倍合金！）
  let nextEnemyId = 1;
  E.createEnemy = (type, x, y, wave = 1, cursed = false) => {
    const def = C.ENEMIES[type] || C.ENEMIES.swarmer;
    const waveHpMult = type === 'boss' || type === 'elite'
      ? 1 + (wave - 1) * 0.22
      : 1 + (wave - 1) * 0.26 + Math.pow(Math.max(0, wave - 5), 1.45) * 0.06;
    const waveDmgMult = 1 + (wave - 1) * 0.14;
    const curseHp = cursed ? 1.65 : 1;
    const maxHp = Math.max(3, Math.round(def.hp * waveHpMult * curseHp));

    return {
      id: nextEnemyId++,
      type,
      name: C.ELITE_NAMES[wave] && (type === 'elite' || type === 'boss') ? C.ELITE_NAMES[wave] : def.name,
      cursed,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: def.radius * (cursed ? 1.12 : 1),
      hp: maxHp,
      maxHp,
      speed: def.speed * (cursed ? 1.1 : 1),
      damage: Math.max(1, Math.round(def.damage * waveDmgMult * (cursed ? 1.25 : 1))),
      splash: def.splash || 0,
      coins: Math.round(def.coins * (cursed ? 2.4 : 1)),
      xp: def.xp,
      color: cursed ? '#7e3ff2' : def.color,
      accent: cursed ? '#e0b3ff' : def.accent,
      angle: Math.random() * Math.PI * 2,
      legAngle: Math.random() * Math.PI * 2,
      walkPhase: Math.random() * 6,
      fireTimer: U.randRange(0.5, def.fireCd || 2.0),
      fireCd: def.fireCd || 2.0,
      aimTimer: 0,
      aimAngle: 0,
      aimDist: 560,
      chargeTimer: def.chargeCd || 3.2,
      charging: 0,
      chargeVx: 0,
      chargeVy: 0,
      range: def.range || 360,
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      hitFlash: 0,
      stunTimer: 0,
      slowTimer: 0,
      bossPhase: 0,
      bossTimer: 1.4,
      sweepAngle: 0,
      sweepActive: false,
      sweepWindup: 0,
    };
  };

  // 玩家友方工程哨戒机炮塔
  E.createFriendlyTurret = (x, y, player) => {
    const eng = Math.max(0, player.stats.engineering || 0);
    return {
      x,
      y,
      radius: 16,
      angle: -Math.PI * 0.5,
      cd: U.randRange(0.1, 0.4),
      fireCd: Math.max(0.16, 0.52 / (1 + eng * 0.04)),
      damage: Math.max(4, Math.round(8 + eng * 1.85)),
      range: 370 + eng * 4,
      recoil: 0,
    };
  };

  E.createProjectile = (opts) => ({
    x: opts.x,
    y: opts.y,
    vx: opts.vx,
    vy: opts.vy,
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
    hitIds: new Set(),
    targetId: opts.targetId || null,
    homing: opts.homing || 0,
    isCrit: !!opts.isCrit,
    weaponRef: opts.weaponRef || null,
    extraCoinChance: opts.extraCoinChance || 0,
  });

  E.createMortar = (x, y, tx, ty, radius, damage, fromPlayer, color = '#ff6b42', flightTime = 0.85, weaponRef = null) => ({
    sx: x, sy: y, x, y, tx, ty,
    radius, damage, fromPlayer, color,
    t: 0, duration: flightTime, weaponRef,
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
    glow: !!opts.glow,
    kind: opts.kind || 'circle',
    angle: opts.angle || 0,
    spin: opts.spin || 0,
  });

  E.createRing = (x, y, maxR, color, duration = 0.36, lineWidth = 4) => ({
    x, y, r: 8, maxR, color, t: 0, duration, lineWidth,
  });

  E.createBeam = (x1, y1, x2, y2, color, width = 8, duration = 0.2) => ({
    x1, y1, x2, y2, color, width, t: 0, duration,
  });

  E.createSlash = (x, y, angle, radius, color, duration = 0.16) => ({
    x, y, angle, radius, color, t: 0, duration,
  });

  E.createText = (x, y, text, color = '#fff', size = 14) => ({
    x, y,
    vy: -54 - Math.random() * 20,
    vx: (Math.random() - 0.5) * 28,
    text, color, size, t: 0, duration: 0.68,
  });

  E.createPickup = (kind, x, y, value = 1, fromBag = false) => {
    const a = Math.random() * Math.PI * 2;
    const spd = 45 + Math.random() * 80;
    return {
      kind, // coin, repair, crate
      x, y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      value,
      fromBag,
      bob: Math.random() * Math.PI * 2,
    };
  };

  MG.E = E;
})(window.MG);
