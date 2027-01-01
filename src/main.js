window.MG = window.MG || {};

(function (MG) {
  'use strict';

  const { U, C, E, R, UI, Audio, World } = MG;

  class Game {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.ctx = this.canvas.getContext('2d');
      this.dpr = 1;
      this.width = window.innerWidth;
      this.height = window.innerHeight;

      this.mode = 'title'; // title, playing, crate, levelup, shop, pause, gameover
      this.selectedChassis = 'vanguard';
      this.selectedDanger = 1;
      this.danger = C.DANGERS[0];
      this.world = new World(Math.floor(Math.random() * 900000) + 100000);
      this.player = E.createPlayer(this.selectedChassis, this.selectedDanger);

      this.camera = { x: 0, y: 0, zoom: 1, shake: 0 };
      this.enemies = [];
      this.turrets = [];
      this.projectiles = [];
      this.mortars = [];
      this.hazards = [];
      this.slashes = [];
      this.particles = [];
      this.rings = [];
      this.beams = [];
      this.texts = [];
      this.pickups = [];
      this.spawnQueue = [];
      this.orbitalStrikes = [];
      this.beacon = null;
      this.eventTriggers = [];

      this.wave = 1;
      this.waveDuration = 22;
      this.waveTimer = 22;
      this.spawnAcc = 0;
      this.visualTime = 0;
      this.hurtVignette = 0;
      this.kills = 0;
      this.totalDamage = 0;
      this.perfectCount = 0;
      this.activeBoss = null;
      this.endlessMode = false;

      // 开箱、升级与商店状态
      this.currentCrate = null;
      this.levelChoices = [];
      this.levelRerollCost = 2;
      this.shopOffers = [];
      this.shopRerollCost = 2;
      this.shopRerollStep = 1;
      this.lastHarvestGain = 0;

      this.input = { keys: new Set() };
      this.lastFrame = performance.now();

      this.bindInputs();
      this.resize();
      UI.init(this);
      if (MG.Touch) MG.Touch.init(this);
      this.registerMobileHooks();
      UI.setMode('title');
      requestAnimationFrame((t) => this.loop(t));
    }

    resize() {
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.round(rect.width || window.innerWidth);
      const h = Math.round(rect.height || window.innerHeight);
      if (w < 100 || h < 100) return;
      this.width = w;
      this.height = h;
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.camera.zoom = U.clamp(Math.min(this.width / 1080, this.height / 640) * 1.02, 0.68, 1.15);
    }

    registerMobileHooks() {
      if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      }
      if (window.ResizeObserver) {
        const ro = new ResizeObserver(() => this.resize());
        ro.observe(this.canvas);
      }
      if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
        window.Capacitor.Plugins.App.addListener('backButton', () => {
          if (!document.getElementById('inspect-modal').classList.contains('hidden')) {
            UI.closeInspect();
          } else if (this.mode === 'playing') {
            this.togglePause(true);
          } else if (this.mode === 'pause') {
            this.togglePause(false);
          }
        });
      }
    }

    bindInputs() {
      window.addEventListener('resize', () => this.resize());
      window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 150));

      window.addEventListener('keydown', (e) => {
        const code = e.code;
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
          e.preventDefault();
        }
        Audio.init();
        this.input.keys.add(code);

        if (code === 'Escape' || code === 'KeyP') {
          if (!document.getElementById('inspect-modal').classList.contains('hidden')) {
            UI.closeInspect();
          } else if (this.mode === 'playing' || this.mode === 'pause') {
            this.togglePause();
          }
          return;
        }

        if (this.mode !== 'playing') return;
        if (code === 'Space' || code === 'ShiftLeft') this.tryDash();
        else if (code === 'KeyQ' || code === 'KeyE') this.trySkill();
        else if (code === 'KeyR' || code === 'KeyF') this.tryUlt();
      });

      window.addEventListener('keyup', (e) => this.input.keys.delete(e.code));
      window.addEventListener('contextmenu', (e) => e.preventDefault());
      window.addEventListener('blur', () => this.input.keys.clear());
    }

    selectChassis(id) {
      this.selectedChassis = id;
      if (this.mode === 'title') {
        this.player = E.createPlayer(id, this.selectedDanger);
      }
    }

    selectDanger(lv) {
      this.selectedDanger = lv;
      this.danger = C.DANGERS.find((d) => d.lv === lv) || C.DANGERS[0];
      if (this.mode === 'title') {
        this.player = E.createPlayer(this.selectedChassis, lv);
      }
    }

    startNewRun() {
      this.danger = C.DANGERS.find((d) => d.lv === this.selectedDanger) || C.DANGERS[0];
      this.world = new World(Math.floor(Math.random() * 900000) + 100000);
      this.player = E.createPlayer(this.selectedChassis, this.selectedDanger);
      this.wave = 1;
      this.kills = 0;
      this.totalDamage = 0;
      this.perfectCount = 0;
      this.endlessMode = false;
      this.shopOffers = [];
      this.beginWave(1);
    }

    returnToTitle() {
      this.mode = 'title';
      this.player = E.createPlayer(this.selectedChassis, this.selectedDanger);
      this.enemies = [];
      this.projectiles = [];
      this.pickups = [];
      this.turrets = [];
      this.hazards = [];
      this.beacon = null;
      this.camera.x = 0;
      this.camera.y = 0;
      UI.setMode('title');
      if (MG.Touch) MG.Touch.updateVisibility();
    }

    togglePause(force) {
      if (this.mode !== 'playing' && this.mode !== 'pause') return;
      const pause = force !== undefined ? force : this.mode === 'playing';
      this.mode = pause ? 'pause' : 'playing';
      UI.setMode(this.mode);
      if (MG.Touch) MG.Touch.updateVisibility();
    }

    // ================= 波次生命周期 =================
    beginWave(waveNum) {
      this.wave = waveNum;
      this.world.setupWaveArena(this.wave);
      const p = this.player;
      E.recalcStats(p);

      p.x = 0;
      p.y = 0;
      p.vx = 0;
      p.vy = 0;
      p.hp = p.maxHp;
      p.hpGhost = p.maxHp;
      p.dashRecharge = 0;
      p.skillTimer = 0;
      p.overdriveTimer = 0;
      p.aegisTimer = 0;
      p.turretOverclockTimer = 0;
      p.perfectBuffTimer = 0;
      p.afterimages = [];
      for (const w of p.weapons) {
        w.lastWaveDmg = 0;
        w.cd = Math.random() * 0.15;
      }

      this.camera.x = 0;
      this.camera.y = 0;
      this.camera.shake = 0;

      this.enemies = [];
      this.projectiles = [];
      this.mortars = [];
      this.hazards = [];
      this.slashes = [];
      this.particles = [];
      this.rings = [];
      this.beams = [];
      this.texts = [];
      this.pickups = [];
      this.spawnQueue = [];
      this.orbitalStrikes = [];
      this.beacon = null;
      this.activeBoss = null;

      this.waveDuration = Math.min(60, 20 + this.wave * 3);
      this.waveTimer = this.waveDuration;
      this.spawnAcc = 0.65;

      // 安排本波动态战术争夺事件（超载信标圈 & 赏金盗宝机）
      this.eventTriggers = [this.waveDuration * 0.62];
      const extraEvents = (p.itemMap['beacon_booster'] ? p.itemMap['beacon_booster'].count : 0) + (this.wave >= 5 ? 1 : 0);
      if (extraEvents >= 1) this.eventTriggers.push(this.waveDuration * 0.3);
      if (extraEvents >= 2) this.eventTriggers.push(this.waveDuration * 0.46);

      // 自动部署友方哨戒炮台（★神话机械臂部署2座重型导弹激光炮台！）
      this.turrets = [];
      const turretSpecs = [];
      for (let k = 0; k < (p.chassis.bonusTurrets || 0); k++) turretSpecs.push(false);
      for (const w of p.weapons) {
        if (C.WEAPONS[w.id] && C.WEAPONS[w.id].spawnsTurret) {
          if (w.tier >= 4) { turretSpecs.push(true, true); }
          else turretSpecs.push(false);
        }
      }
      if (p.itemMap['turret_kit']) {
        for (let k = 0; k < p.itemMap['turret_kit'].count; k++) turretSpecs.push(false);
      }

      for (let i = 0; i < turretSpecs.length; i++) {
        const a = (i / Math.max(1, turretSpecs.length)) * Math.PI * 2 + 0.4;
        const dist = 140 + (i % 2) * 58;
        const tx = U.clamp(Math.cos(a) * dist, -this.world.halfW + 90, this.world.halfW - 90);
        const ty = U.clamp(Math.sin(a) * dist, -this.world.halfH + 90, this.world.halfH - 90);
        this.turrets.push(E.createFriendlyTurret(tx, ty, p, turretSpecs[i]));
      }

      // 精英或终极领主波次（5 / 10 / 15 / 20 及无尽每 5 波）
      if (this.wave % 5 === 0) {
        const isFinal = this.wave >= 20 && this.wave % 10 === 0;
        this.queueSpawn(isFinal ? 'boss' : 'elite', 0, -this.world.halfH + 150, 1.3, false);
        Audio.bossAlert();
      }

      this.mode = 'playing';
      UI.setMode('playing');
      if (MG.Touch) MG.Touch.updateVisibility();
      Audio.setBiomeMood(this.world.biome.id);
      UI.showToast(`危险 ${this.danger.lv} · 第 ${this.wave} 波 · ${this.world.biome.name}`, 1.8);
    }

    onWaveCleared() {
      const p = this.player;
      for (const e of this.enemies) {
        this.rings.push(E.createRing(e.x, e.y, e.radius * 1.8, '#ffffff', 0.25, 2));
      }
      this.enemies = [];
      this.spawnQueue = [];
      this.projectiles = [];
      this.mortars = [];
      this.hazards = [];
      this.orbitalStrikes = [];
      this.beacon = null;
      this.activeBoss = null;

      // 仅吸附波末紧贴机甲吸金圈内的掉落物；远处逾期未捡的合金直接消散，绝不无脑溢出！
      const magnet = 140 * Math.max(0.5, 1 + (p.stats.pickupRange || 0) / 100);
      for (const pk of this.pickups) {
        if (U.dist(pk.x, pk.y, p.x, p.y) <= magnet) {
          if (pk.kind === 'coin') {
            p.coins += pk.value;
            if (pk.xp) this.grantXp(pk.xp);
          } else if (pk.kind === 'crate') {
            p.pendingCrates += 1;
          }
        }
      }
      this.pickups = [];

      if (this.wave === C.MAX_WAVES && !this.endlessMode) {
        Audio.relayCapture();
        this.mode = 'gameover';
        if (MG.Touch) MG.Touch.updateVisibility();
        UI.showGameOver(true);
        return;
      }

      // 结算【收获】纯经济复利（不再白送全额升级经验，防止无脑暴升等级）
      this.lastHarvestGain = 0;
      const harv = Math.round(p.stats.harvest || 0);
      if (harv > 0) {
        p.coins += harv;
        this.lastHarvestGain = harv;
        if (this.wave < 20) {
          const extraRate = p.itemMap['extractor'] ? 0.05 * p.itemMap['extractor'].count : 0;
          p.baseStats.harvest = Math.round((p.baseStats.harvest || 0) + Math.max(1, harv * (0.05 + extraRate)));
        }
      }
      E.recalcStats(p);
      Audio.relayCapture();

      this.advancePostWaveFlow();
    }

    continueEndless() {
      this.endlessMode = true;
      this.advancePostWaveFlow();
    }

    // 波末结算管线：1.开启军械宝箱 -> 2.升级选属性 -> 3.逛军械商店
    advancePostWaveFlow() {
      const p = this.player;
      if (p.pendingCrates > 0) {
        p.pendingCrates -= 1;
        this.currentCrate = E.rollCrateItem(p, this.wave);
        this.mode = 'crate';
        if (MG.Touch) MG.Touch.updateVisibility();
        UI.setMode('crate');
        UI.renderCrate(this.currentCrate);
      } else if (p.pendingLevelUps > 0) {
        p.pendingLevelUps -= 1;
        this.levelRerollCost = Math.max(2, Math.round(1 + this.wave * 0.8));
        this.levelChoices = E.rollLevelChoices(p, this.wave, 4);
        this.mode = 'levelup';
        if (MG.Touch) MG.Touch.updateVisibility();
        UI.setMode('levelup');
        UI.renderLevelUp(this.levelChoices, this.levelRerollCost);
      } else {
        this.openShop();
      }
    }

    resolveCrate(takeItem) {
      const p = this.player;
      const cr = this.currentCrate;
      if (!cr) {
        this.advancePostWaveFlow();
        return;
      }
      if (takeItem) {
        const ok = E.addItem(p, cr.def.id, cr.cursed, cr.curseVal);
        if (!ok) p.coins += cr.sellVal;
        Audio.levelUp();
      } else {
        p.coins += cr.sellVal;
        Audio.pickup();
      }
      this.currentCrate = null;
      E.recalcStats(p);
      this.advancePostWaveFlow();
    }

    rerollLevelUp() {
      const p = this.player;
      if (p.coins < this.levelRerollCost) return;
      Audio.click();
      p.coins -= this.levelRerollCost;
      this.levelRerollCost += Math.max(1, Math.floor(this.wave * 0.5));
      this.levelChoices = E.rollLevelChoices(p, this.wave, 4);
      UI.renderLevelUp(this.levelChoices, this.levelRerollCost);
    }

    pickLevelChoice(idx) {
      const ch = this.levelChoices[idx];
      if (!ch) return;
      this.player.baseStats[ch.stat] = (this.player.baseStats[ch.stat] || 0) + ch.val;
      E.recalcStats(this.player);
      this.advancePostWaveFlow();
    }

    openShop() {
      const baseReroll = Math.max(2, Math.floor(this.wave * 1.1));
      this.shopRerollStep = Math.max(1, Math.floor(this.wave * 0.5));
      this.shopRerollCost = baseReroll;
      this.shopOffers = E.rollShopOffers(this.player, this.wave, this.shopOffers);
      this.mode = 'shop';
      if (MG.Touch) MG.Touch.updateVisibility();
      UI.setMode('shop');
    }

    rerollShop() {
      const p = this.player;
      if (p.coins < this.shopRerollCost) return;
      Audio.click();
      p.coins -= this.shopRerollCost;
      this.shopRerollCost += this.shopRerollStep;
      const lockedOnly = this.shopOffers.map((o) => (o && o.locked && !o.sold ? o : null));
      this.shopOffers = E.rollShopOffers(p, this.wave, lockedOnly);
      E.recalcStats(p);
      UI.renderShop();
    }

    buyShopOffer(idx) {
      const p = this.player;
      const of = this.shopOffers[idx];
      if (!of || of.sold || p.coins < of.price) return;

      if (of.kind === 'weapon') {
        if (!E.canEquipOrMergeWeapon(p, of.itemId, of.tier)) return;
        p.coins -= of.price;
        E.equipShopWeapon(p, of);
      } else {
        const ok = E.addItem(p, of.itemId, of.cursed, of.curseVal);
        if (!ok) return;
        p.coins -= of.price;
      }

      of.sold = true;
      of.locked = false;
      Audio.pickup();
      E.recalcStats(p);
      UI.renderShop();
    }

    startNextWave() {
      this.beginWave(this.wave + 1);
    }

    grantXp(amount) {
      if (amount <= 0) return;
      const p = this.player;
      p.xp += amount;
      while (p.xp >= p.xpNext) {
        p.xp -= p.xpNext;
        p.level += 1;
        p.maxHp += 1;
        p.baseStats.maxHp += 1;
        p.hp = Math.min(p.maxHp, p.hp + 1);
        p.pendingLevelUps += 1;
        p.xpNext = E.xpRequiredForLevel(p.level);
        Audio.levelUp();
        this.texts.push(E.createText(p.x, p.y - 34, '升级!', '#ffd166', 18));
      }
    }

    addUltCharge(amount) {
      const p = this.player;
      const wasReady = p.ultCharge >= 100;
      p.ultCharge = U.clamp(p.ultCharge + amount, 0, 100);
      if (!wasReady && p.ultCharge >= 100) {
        Audio.relayCapture();
        this.texts.push(E.createText(p.x, p.y - 38, '★必杀就绪!', '#ffd166', 17));
      }
    }

    // 合并式生成绿色合金晶石（控制同屏数量，拒绝满地碎粒溢出）
    spawnCoinDrop(x, y, coinVal, xpVal = 0) {
      if (coinVal <= 0) return;
      const coinCount = this.pickups.reduce((n, pk) => n + (pk.kind === 'coin' ? 1 : 0), 0);
      const mergeRadius = coinCount >= C.MAX_GROUND_COINS ? 220 : 46;

      let best = null;
      let bestD = mergeRadius;
      for (const pk of this.pickups) {
        if (pk.kind !== 'coin') continue;
        const d = U.dist(x, y, pk.x, pk.y);
        if (d < bestD) {
          bestD = d;
          best = pk;
        }
      }
      if (best) {
        best.value += coinVal;
        best.xp = (best.xp || 0) + xpVal;
        best.life = Math.min(C.COIN_LIFETIME, Math.max(best.life, 6.2));
        return;
      }

      const pk = E.createPickup('coin', x, y, coinVal);
      pk.xp = xpVal;
      this.pickups.push(pk);
    }

    // ================= 主循环 =================
    loop(now) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 100 && (Math.abs(rect.width - this.width) > 1 || Math.abs(rect.height - this.height) > 1)) {
        this.resize();
      }

      const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
      this.lastFrame = now;
      this.visualTime += dt;

      if (this.mode === 'title') {
        this.camera.x = 0;
        this.camera.y = 0;
        this.player.torsoAngle = this.visualTime * 0.4;
        UI.updateChassisPreviews(this.visualTime);
      } else if (this.mode === 'playing') {
        this.update(dt);
        UI.updateHud(dt);
      }

      R.render(this.ctx, this.width, this.height, this);
      requestAnimationFrame((t) => this.loop(t));
    }

    update(dt) {
      this.hurtVignette = Math.max(0, this.hurtVignette - dt * 1.8);
      this.camera.shake = Math.max(0, this.camera.shake - dt * 28);

      if (this.player.itemMap['greed_furnace']) E.recalcStats(this.player);

      this.waveTimer -= dt;
      if (this.waveTimer <= 0) {
        this.waveTimer = 0;
        this.onWaveCleared();
        return;
      }

      // 检查是否到达战中战术事件触发时刻
      for (let i = this.eventTriggers.length - 1; i >= 0; i--) {
        if (this.waveTimer <= this.eventTriggers[i]) {
          this.eventTriggers.splice(i, 1);
          this.spawnTacticalEvent();
        }
      }

      for (const pr of this.world.props) {
        if (pr.hitFlash > 0) pr.hitFlash = Math.max(0, pr.hitFlash - dt);
      }

      this.updatePlayer(dt);
      this.updateBeacon(dt);
      this.updateOrbitalStrikes(dt);
      this.updateOrbitWeapons(dt);
      this.updateTurrets(dt);
      this.updateWaveSpawner(dt);
      this.updateSpawnQueue(dt);
      this.updateEnemies(dt);
      this.updateProjectiles(dt);
      this.updateMortars(dt);
      this.updateHazards(dt);
      this.updatePickups(dt);
      this.updateEffects(dt);

      this.camera.x = this.player.x;
      this.camera.y = this.player.y;
    }

    // 刷出战中战术目标：【超载信标圈】或【赏金盗宝机】
    spawnTacticalEvent() {
      const p = this.player;
      const hasLootDrone = this.enemies.some((e) => e.type === 'loot_drone');
      const wantBeacon = !this.beacon && (hasLootDrone || Math.random() < 0.65);

      let tx = 0;
      let ty = 0;
      for (let tries = 0; tries < 16; tries++) {
        const rx = (Math.random() - 0.5) * (this.world.w - 280);
        const ry = (Math.random() - 0.5) * (this.world.h - 260);
        const d = U.dist(rx, ry, p.x, p.y);
        if (d < 210 || d > 540) continue;
        if (this.world.isPointBlocked(rx, ry, 55)) continue;
        tx = rx; ty = ry;
        break;
      }

      if (wantBeacon) {
        this.beacon = {
          x: tx, y: ty,
          radius: 104,
          progress: 0,
          need: 2.8,
          life: 13.0,
          maxLife: 13.0,
          inside: false,
        };
        Audio.bossAlert();
        this.rings.push(E.createRing(tx, ty, 130, '#4cd4f0', 0.45, 5));
        UI.showToast('⚡ 超载信标已降落！占领信标圈夺取军械空投箱', 2.2);
      } else if (!hasLootDrone) {
        const ld = E.createEnemy('loot_drone', tx, ty, this.wave, false, this.danger);
        this.enemies.push(ld);
        Audio.relayCapture();
        this.rings.push(E.createRing(tx, ty, 90, '#ffd166', 0.4, 4));
        UI.showToast('💰 赏金盗宝机闯入战场！9秒内击毁爆出宝箱', 2.2);
      }
    }

    updateBeacon(dt) {
      const b = this.beacon;
      if (!b) return;
      const p = this.player;
      const inside = U.dist(p.x, p.y, b.x, b.y) <= b.radius + p.radius * 0.4;
      b.inside = inside;

      if (inside) {
        b.progress += dt;
        if (b.progress >= b.need) {
          // 信标充能完成：天雷清场 + 大招充能 + 必掉军械宝箱！
          Audio.skillEmp();
          if (MG.Touch) MG.Touch.vibrate(32);
          this.camera.shake = 7;
          this.rings.push(E.createRing(b.x, b.y, 260, '#4cd4f0', 0.45, 6));
          const blastDmg = Math.round((42 + this.wave * 15) * Math.max(0.4, 1 + (p.stats.dmgPct || 0) / 100));
          for (const e of this.enemies.slice()) {
            if (U.dist(b.x, b.y, e.x, e.y) <= 260 + e.radius) {
              e.stunTimer = Math.max(e.stunTimer, 1.5);
              this.damageEnemy(e, blastDmg, true, '#4cd4f0', null, 24, 0, 0, false, null, true);
            }
          }
          this.addUltCharge(35);
          this.pickups.push(E.createPickup('crate', b.x, b.y, 1));
          this.spawnCoinDrop(b.x + 18, b.y, 5 + this.wave, 6);
          this.texts.push(E.createText(b.x, b.y - 28, '⚡信标超载完成!', '#4cd4f0', 18));
          UI.showToast('⚡ 信标占领成功！获得空投军械箱与 +35% 必杀能量', 2.0);
          this.beacon = null;
          return;
        }
      } else {
        b.life -= dt;
        b.progress = Math.max(0, b.progress - dt * 0.25);
        if (b.life <= 0) {
          this.texts.push(E.createText(b.x, b.y - 16, '信标消散', '#9ca3af', 14));
          this.beacon = null;
        }
      }
    }

    updateOrbitalStrikes(dt) {
      for (let i = this.orbitalStrikes.length - 1; i >= 0; i--) {
        const s = this.orbitalStrikes[i];
        s.delay -= dt;
        if (s.delay <= 0) {
          this.beams.push(E.createBeam(s.x, s.y - 460, s.x, s.y, '#ffd166', 18, 0.22));
          this.triggerExplosion(s.x, s.y, s.radius, s.damage, true, '#ffb347', true);
          this.orbitalStrikes.splice(i, 1);
        }
      }
    }

    updatePlayer(dt) {
      const p = this.player;
      const ch = p.chassis;
      const k = this.input.keys;

      p.dashRecharge = Math.max(0, p.dashRecharge - dt);
      p.skillTimer = Math.max(0, p.skillTimer - dt);
      p.overdriveTimer = Math.max(0, p.overdriveTimer - dt);
      p.aegisTimer = Math.max(0, p.aegisTimer - dt);
      p.turretOverclockTimer = Math.max(0, p.turretOverclockTimer - dt);
      p.perfectBuffTimer = Math.max(0, p.perfectBuffTimer - dt);
      p.invuln = Math.max(0, p.invuln - dt);
      p.hitFlash = Math.max(0, p.hitFlash - dt);
      p.lifeStealCd = Math.max(0, p.lifeStealCd - dt);
      p.squash = U.lerp(p.squash || 1, 1, Math.min(1, dt * 14));
      p.hpGhost = U.lerp(p.hpGhost, p.hp, Math.min(1, dt * 4.5));

      const regen = p.stats.hpRegen || 0;
      if (regen > 0 && p.hp < p.maxHp) {
        const rate = 0.2 + regen * 0.22;
        p.regenAcc += rate * dt;
        if (p.regenAcc >= 1) {
          const heal = Math.floor(p.regenAcc);
          p.regenAcc -= heal;
          p.hp = Math.min(p.maxHp, p.hp + heal);
        }
      }

      for (let i = p.afterimages.length - 1; i >= 0; i--) {
        p.afterimages[i].alpha -= dt * 4;
        if (p.afterimages[i].alpha <= 0) p.afterimages.splice(i, 1);
      }

      let ix = 0;
      let iy = 0;
      if (k.has('KeyW') || k.has('ArrowUp')) iy -= 1;
      if (k.has('KeyS') || k.has('ArrowDown')) iy += 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) ix -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) ix += 1;
      if (MG.Touch && MG.Touch.enabled && (Math.abs(MG.Touch.moveX) > 0.01 || Math.abs(MG.Touch.moveY) > 0.01)) {
        ix = MG.Touch.moveX;
        iy = MG.Touch.moveY;
      }
      const ilen = Math.hypot(ix, iy);
      if (ilen > 1) { ix /= ilen; iy /= ilen; }

      const surf = this.world.sampleSurfaceAt(p.x, p.y);
      const spdPct = Math.max(-50, (p.stats.speed || 0) + (p.overdriveTimer > 0 ? 25 : 0) + (p.perfectBuffTimer > 0 ? 15 : 0));
      const moveSpeed = ch.baseSpeed * (1 + spdPct / 100);

      if (p.dashTimer > 0) {
        p.dashTimer -= dt;
        p.vx = p.dashDirX * ch.dashSpeed;
        p.vy = p.dashDirY * ch.dashSpeed;
        if (Math.random() < 0.8) {
          p.afterimages.push({
            x: p.x, y: p.y, angle: p.torsoAngle, alpha: 0.92,
            gold: p.perfectBuffTimer > 0,
          });
        }
        if (!p.perfectDashChecked) {
          this.checkPerfectDash(p);
        }
      } else {
        const accel = surf === 'ice' ? 5.2 : 14;
        const blend = 1 - Math.exp(-accel * dt);
        p.vx = U.lerp(p.vx, ix * moveSpeed, blend);
        p.vy = U.lerp(p.vy, iy * moveSpeed, blend);
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      this.world.resolveObstacles(p);

      if (surf === 'lava' && p.dashTimer <= 0 && p.invuln <= 0) {
        this.damagePlayer(3, true);
      }

      const spd = Math.hypot(p.vx, p.vy);
      if (spd > 24 && p.dashTimer <= 0) {
        const ma = Math.atan2(p.vy, p.vx);
        p.legAngle = U.lerpAngle(p.legAngle, ma, 1 - Math.exp(-12 * dt));
        p.walkPhase += (spd / 30) * dt;
        const stepIdx = Math.floor(p.walkPhase / Math.PI);
        if (stepIdx !== p.lastStepIndex) {
          p.lastStepIndex = stepIdx;
          this.world.stampFootprint(p.x, p.y, p.legAngle, 7);
          Audio.footstep();
        }
      }

      let closest = null;
      let bestD = 560;
      for (const e of this.enemies) {
        const d = U.dist(p.x, p.y, e.x, e.y);
        if (d < bestD) { bestD = d; closest = e; }
      }
      if (closest) {
        p.torsoAngle = U.lerpAngle(p.torsoAngle, Math.atan2(closest.y - p.y, closest.x - p.x), 1 - Math.exp(-12 * dt));
      } else if (spd > 25) {
        p.torsoAngle = U.lerpAngle(p.torsoAngle, Math.atan2(p.vy, p.vx), 1 - Math.exp(-10 * dt));
      }
    }

    // 极限闪避判定：擦过敌弹、冲撞怪、激光束或即将落地的迫击炮时触发！
    checkPerfectDash(p) {
      let grazed = false;
      const grazeR = p.radius + 28;

      for (const pr of this.projectiles) {
        if (pr.fromPlayer) continue;
        if (U.dist(p.x, p.y, pr.x, pr.y) <= grazeR + pr.radius) {
          grazed = true;
          break;
        }
      }

      if (!grazed) {
        for (const e of this.enemies) {
          const d = U.dist(p.x, p.y, e.x, e.y);
          if (d <= e.radius + p.radius + 18 && e.damage > 0) {
            grazed = true;
            break;
          }
          if (e.type === 'spinner' && d <= 185) {
            for (let b = 0; b < 4; b++) {
              const ba = e.laserRot + b * Math.PI * 0.5;
              const dx = Math.cos(ba);
              const dy = Math.sin(ba);
              const vx = p.x - e.x;
              const vy = p.y - e.y;
              const proj = vx * dx + vy * dy;
              if (proj > 0 && proj < 175 && Math.abs(vx * dy - vy * dx) <= p.radius + 14) {
                grazed = true;
                break;
              }
            }
            if (grazed) break;
          }
        }
      }

      if (!grazed) {
        for (const m of this.mortars) {
          if (m.fromPlayer) continue;
          if (m.duration - m.t < 0.28 && U.dist(p.x, p.y, m.tx, m.ty) <= m.radius + p.radius) {
            grazed = true;
            break;
          }
        }
      }

      if (grazed) {
        p.perfectDashChecked = true;
        p.dashRecharge = Math.max(0.25, p.dashRecharge * 0.48);
        p.perfectBuffTimer = 3.2;
        this.perfectCount += 1;
        this.addUltCharge(18);
        Audio.skillShield();
        if (MG.Touch) MG.Touch.vibrate(26);
        this.rings.push(E.createRing(p.x, p.y, 120, '#ffd166', 0.34, 4.5));
        this.texts.push(E.createText(p.x, p.y - 34, '⚡极限闪避!', '#ffd166', 18));
        this.procThorns();
      }
    }

    tryDash() {
      const p = this.player;
      if (p.dashRecharge > 0 || p.dashTimer > 0) return;
      const k = this.input.keys;
      let dx = 0;
      let dy = 0;
      if (k.has('KeyW') || k.has('ArrowUp')) dy -= 1;
      if (k.has('KeyS') || k.has('ArrowDown')) dy += 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) dx -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) dx += 1;
      if (MG.Touch && MG.Touch.enabled && (Math.abs(MG.Touch.moveX) > 0.05 || Math.abs(MG.Touch.moveY) > 0.05)) {
        dx = MG.Touch.moveX;
        dy = MG.Touch.moveY;
      }
      if (dx === 0 && dy === 0) {
        dx = Math.cos(p.legAngle);
        dy = Math.sin(p.legAngle);
      } else {
        const l = Math.hypot(dx, dy);
        dx /= l; dy /= l;
      }
      p.dashDirX = dx;
      p.dashDirY = dy;
      p.dashTimer = p.chassis.dashDuration;
      p.perfectDashChecked = false;
      p.invuln = p.chassis.dashDuration + 0.16;
      p.dashRecharge = p.dashCd;
      p.squash = 1.28;
      Audio.dash();
      this.rings.push(E.createRing(p.x, p.y, 48, p.chassis.glow, 0.24, 3));
      this.checkPerfectDash(p);
    }

    trySkill() {
      const p = this.player;
      if (p.skillTimer > 0) return;
      const sk = p.chassis.skill;
      p.skillTimer = p.skillCd;

      if (sk.id === 'overdrive') {
        p.overdriveTimer = sk.duration;
        Audio.skillShield();
        this.rings.push(E.createRing(p.x, p.y, 130, '#ffb347', 0.38, 5));
        UI.showToast('过载狂飙：攻速+55% · 移速+25%', 1.5);
      } else if (sk.id === 'aegis') {
        p.aegisTimer = sk.duration;
        Audio.skillShield();
        this.rings.push(E.createRing(p.x, p.y, 170, '#ffd166', 0.4, 5));
        for (const e of this.enemies) {
          const d = U.dist(p.x, p.y, e.x, e.y);
          if (d < 190) {
            const a = Math.atan2(e.y - p.y, e.x - p.x);
            e.x += Math.cos(a) * 65;
            e.y += Math.sin(a) * 65;
          }
        }
        UI.showToast('能量穹盾展开！', 1.5);
      } else if (sk.id === 'emp') {
        Audio.skillEmp();
        UI.triggerEmpFlash();
        this.camera.shake = 8;
        this.rings.push(E.createRing(p.x, p.y, sk.radius, '#6bf0ff', 0.45, 6));
        this.projectiles = this.projectiles.filter((pr) => pr.fromPlayer);
        const dmg = Math.round((sk.damage + (p.stats.elemDmg || 0) * 2) * (1 + (p.stats.dmgPct || 0) / 100));
        for (const e of this.enemies.slice()) {
          if (U.dist(e.x, e.y, p.x, p.y) <= sk.radius + e.radius) {
            e.stunTimer = sk.stun;
            this.damageEnemy(e, dmg, false, '#6bf0ff', null, 0, 0, 0, false, null, true);
          }
        }
      } else if (sk.id === 'turret_overclock') {
        p.turretOverclockTimer = sk.duration;
        Audio.skillShield();
        for (const tr of this.turrets) {
          this.rings.push(E.createRing(tr.x, tr.y, 90, '#a3e635', 0.36, 4));
        }
        UI.showToast('全场哨戒炮台超频！', 1.5);
      }
    }

    // 四机甲专属终结必杀技（100% 充能释放）
    tryUlt() {
      const p = this.player;
      if (p.ultCharge < 100) return;
      p.ultCharge = 0;
      p.invuln = Math.max(p.invuln, 1.0);
      this.camera.shake = 11;
      UI.triggerEmpFlash();
      if (MG.Touch) MG.Touch.vibrate(45);

      const ult = p.chassis.ult || { id: 'orbital_rain', name: '天基轰炸' };
      const ultBase = Math.round((54 + this.wave * 20 + p.level * 12) * Math.max(0.4, 1 + (p.stats.dmgPct || 0) / 100));

      if (ult.id === 'orbital_rain') {
        Audio.skillEmp();
        UI.showToast('★ 终结必杀：天基轨道轰炸！', 1.8);
        for (let i = 0; i < 12; i++) {
          let sx = p.x + U.randRange(-320, 320);
          let sy = p.y + U.randRange(-240, 240);
          if (this.enemies.length > 0) {
            const pick = this.enemies[i % this.enemies.length];
            sx = pick.x + U.randRange(-36, 36);
            sy = pick.y + U.randRange(-36, 36);
          }
          sx = U.clamp(sx, -this.world.halfW + 60, this.world.halfW - 60);
          sy = U.clamp(sy, -this.world.halfH + 60, this.world.halfH - 60);
          this.orbitalStrikes.push({ x: sx, y: sy, radius: 138, damage: Math.round(ultBase * 1.18), delay: i * 0.09 });
        }
      } else if (ult.id === 'supernova') {
        Audio.explosion(1.6, 1.0);
        UI.showToast('★ 终结必杀：核融震地冲击！', 1.8);
        const heal = Math.max(5, Math.round(p.maxHp * 0.25));
        p.hp = Math.min(p.maxHp, p.hp + heal);
        this.texts.push(E.createText(p.x, p.y - 36, `+${heal} ❤`, '#4ee46e', 18));
        this.projectiles = this.projectiles.filter((pr) => pr.fromPlayer);
        this.rings.push(E.createRing(p.x, p.y, 400, '#ff8833', 0.52, 8));
        for (const e of this.enemies.slice()) {
          if (U.dist(p.x, p.y, e.x, e.y) <= 400 + e.radius) {
            e.stunTimer = Math.max(e.stunTimer, 2.2);
            this.damageEnemy(e, Math.round(ultBase * 2.35), true, '#ffb347', null, 38, 0, 0, false, null, true);
          }
        }
      } else if (ult.id === 'omni_slash') {
        Audio.railgun();
        UI.showToast('★ 终结必杀：十六连次元剑岚！', 1.8);
        this.projectiles = this.projectiles.filter((pr) => pr.fromPlayer);
        p.perfectBuffTimer = Math.max(p.perfectBuffTimer, 4.2);
        this.slashes.push(E.createSlash(p.x, p.y, 0, 220, '#6bf0ff', 0.32, true));
        const hitSet = new Set();
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          const x2 = p.x + Math.cos(a) * 680;
          const y2 = p.y + Math.sin(a) * 680;
          this.beams.push(E.createBeam(p.x, p.y, x2, y2, '#7bf6ff', 10, 0.28));
          const dx = Math.cos(a);
          const dy = Math.sin(a);
          for (const e of this.enemies.slice()) {
            const vx = e.x - p.x;
            const vy = e.y - p.y;
            const proj = vx * dx + vy * dy;
            if (proj > 0 && proj < 680 && Math.abs(vx * dy - vy * dx) <= e.radius + 22) {
              const mult = hitSet.has(e.id) ? 0.35 : 1.85;
              hitSet.add(e.id);
              this.damageEnemy(e, Math.round(ultBase * mult), true, '#7bf6ff', null, 18, 0, 0, false, null, true);
            }
          }
        }
      } else if (ult.id === 'drop_fortress') {
        Audio.skillEmp();
        UI.showToast('★ 终结必杀：母巢重炮空降！', 1.8);
        p.turretOverclockTimer = 6.5;
        for (let s = -1; s <= 1; s += 2) {
          const tx = U.clamp(p.x + s * 95, -this.world.halfW + 85, this.world.halfW - 85);
          const ty = U.clamp(p.y + U.randRange(-40, 40), -this.world.halfH + 85, this.world.halfH - 85);
          this.turrets.push(E.createFriendlyTurret(tx, ty, p, true));
          this.beams.push(E.createBeam(tx, ty - 420, tx, ty, '#a3e635', 14, 0.24));
          this.triggerExplosion(tx, ty, 150, Math.round(ultBase * 1.15), true, '#a3e635', true);
        }
      }
    }

    // ================= 6 槽浮游挂点武器自动索敌与击发（支持 ★ 神话形态质变！） =================
    updateOrbitWeapons(dt) {
      const p = this.player;
      const count = p.weapons.length;
      if (count === 0) return;
      const orbitR = p.radius + 27;

      for (let i = 0; i < count; i++) {
        const w = p.weapons[i];
        const ws = E.computeWeaponStats(p, w);
        const def = ws.def;
        const isMythic = ws.isMythic;
        w.recoil = Math.max(0, (w.recoil || 0) - dt * 34);
        w.cd -= dt;

        const slotAng = -Math.PI * 0.5 + (i / count) * Math.PI * 2 + Math.sin(this.visualTime * 1.3 + i) * 0.06;
        const wx = p.x + Math.cos(slotAng) * orbitR;
        const wy = p.y + Math.sin(slotAng) * orbitR;

        // 优先锁定赏金盗宝机或最近敌人
        let target = null;
        let bestD = ws.range;
        for (const e of this.enemies) {
          const d = U.dist(wx, wy, e.x, e.y);
          const effD = e.type === 'loot_drone' ? d * 0.72 : d;
          if (d <= ws.range && effD < bestD) { bestD = effD; target = e; }
        }
        if (!target) {
          for (const pr of this.world.props) {
            if (pr.kind !== 'supply_crate') continue;
            const d = U.dist(wx, wy, pr.x, pr.y);
            if (d < bestD) { bestD = d; target = pr; }
          }
        }

        if (target) {
          w.angle = U.lerpAngle(w.angle, Math.atan2(target.y - wy, target.x - wx), Math.min(1, dt * 18));
        } else {
          w.angle = U.lerpAngle(w.angle, p.torsoAngle, Math.min(1, dt * 8));
        }

        if (!target || w.cd > 0) continue;
        w.cd = ws.cd;
        w.recoil = def.id === 'nuke' || def.id === 'railgun' ? 9.5 : 5.5;

        const isCrit = Math.random() < ws.critChance;
        const hitDmg = Math.max(1, Math.round(ws.finalDmg * (isCrit ? ws.critMult : 1)));

        if (def.melee) {
          const fullCircle = isMythic && w.id === 'saw';
          this.slashes.push(E.createSlash(wx, wy, w.angle, ws.range * (fullCircle ? 0.86 : 0.74), isMythic ? '#ffd166' : def.color, 0.17, fullCircle));
          Audio.shoot('pulse');
          for (const e of this.enemies.slice()) {
            const d = U.dist(wx, wy, e.x, e.y);
            if (d <= ws.range * 0.82 + e.radius) {
              const diff = Math.abs(U.angleDiff(w.angle, Math.atan2(e.y - wy, e.x - wx)));
              if (fullCircle || diff <= 1.15 || w.id === 'saw') {
                this.damageEnemy(e, hitDmg, isCrit, def.color, w, ws.knockback, ws.lifeStealPct, 0, false, null, true);
              }
            }
          }
          for (const pr of this.world.props.slice()) {
            if (U.dist(wx, wy, pr.x, pr.y) <= ws.range * 0.78 + pr.r) {
              this.damageProp(pr, hitDmg);
            }
          }
          // ★神话近战衍生投射物：电锯飞轮 / 振金次元剑气波
          if (isMythic && (w.id === 'saw' || w.id === 'blade')) {
            this.projectiles.push(E.createProjectile({
              x: wx, y: wy,
              vx: Math.cos(w.angle) * (w.id === 'blade' ? 780 : 620),
              vy: Math.sin(w.angle) * (w.id === 'blade' ? 780 : 620),
              radius: w.id === 'blade' ? 12 : 9,
              damage: Math.round(hitDmg * 0.85),
              fromPlayer: true,
              kind: w.id === 'blade' ? 'wave_blade' : 'chakram',
              color: w.id === 'blade' ? '#7bf6ff' : '#ffd166',
              life: 0.62,
              pierce: 6,
              knockback: ws.knockback,
              lifeStealPct: ws.lifeStealPct,
              isCrit,
              weaponRef: w,
            }));
          }
        } else if (w.id === 'tesla') {
          this.beams.push(E.createBeam(wx, wy, target.x, target.y, isMythic ? '#ffd166' : '#c4b5fd', isMythic ? 7 : 5, 0.16));
          if (target.hp !== undefined && target.type) {
            if (isMythic) target.stunTimer = Math.max(target.stunTimer, 0.45);
            this.damageEnemy(target, hitDmg, isCrit, '#c4b5fd', w, ws.knockback, ws.lifeStealPct, 0, false, null, true);
            const jumps = isMythic ? 8 : (def.jumps || 3) + w.tier;
            this.triggerArc(target, Math.round(hitDmg * (isMythic ? 0.8 : 0.65)), jumps, w, isMythic);
          } else {
            this.damageProp(target, hitDmg);
          }
          Audio.shoot('pulse');
        } else if (def.beam) {
          const beamAngles = isMythic ? [w.angle - 0.14, w.angle, w.angle + 0.14] : [w.angle];
          Audio.railgun();
          for (const ba of beamAngles) {
            const x2 = wx + Math.cos(ba) * ws.range;
            const y2 = wy + Math.sin(ba) * ws.range;
            this.beams.push(E.createBeam(wx, wy, x2, y2, isMythic ? '#ffd166' : def.color, 8 + w.tier * 2, 0.22));
            const dirX = Math.cos(ba);
            const dirY = Math.sin(ba);
            for (const e of this.enemies.slice()) {
              const vx = e.x - wx;
              const vy = e.y - wy;
              const proj = vx * dirX + vy * dirY;
              if (proj > 0 && proj < ws.range && Math.abs(vx * dirY - vy * dirX) <= e.radius + 12) {
                this.damageEnemy(e, hitDmg, isCrit, def.color, w, ws.knockback, ws.lifeStealPct, 0, false, null, true);
              }
            }
          }
        } else if (def.mortar) {
          const cnt = ws.pellets;
          for (let k = 0; k < cnt; k++) {
            const ox = k === 0 ? 0 : U.randRange(-55, 55);
            const oy = k === 0 ? 0 : U.randRange(-55, 55);
            this.mortars.push(E.createMortar(wx, wy, target.x + ox, target.y + oy, ws.splash, hitDmg, true, def.color, 0.74, w));
          }
          Audio.shoot('flak');
        } else if (w.id === 'missile' || w.id === 'nuke') {
          const cnt = ws.pellets;
          for (let k = 0; k < cnt; k++) {
            const a = w.angle + (cnt > 1 ? (k - (cnt - 1) * 0.5) * 0.24 : 0);
            this.projectiles.push(E.createProjectile({
              x: wx, y: wy,
              vx: Math.cos(a) * def.speed,
              vy: Math.sin(a) * def.speed,
              radius: w.id === 'nuke' ? (isMythic ? 9.5 : 7.5) : 5.5,
              damage: hitDmg,
              fromPlayer: true,
              kind: w.id,
              color: isMythic ? '#ffd166' : def.color,
              life: 1.9,
              splash: ws.splash,
              stunOnHit: isMythic && w.id === 'nuke' ? 1.4 : 0,
              knockback: ws.knockback,
              lifeStealPct: ws.lifeStealPct,
              homing: w.id === 'nuke' ? 4.8 : 7.8,
              targetId: target.id || null,
              isCrit,
              weaponRef: w,
            }));
          }
          Audio.missile();
        } else {
          const pellets = ws.pellets;
          const coinChance = isMythic && w.id === 'harvester' ? 0.5 : (def.extraCoinChance || 0);
          if (isMythic && w.id === 'harvester' && isCrit && Math.random() < 0.25) {
            p.coins += 1;
          }
          for (let k = 0; k < pellets; k++) {
            const fan = pellets > 1
              ? ((k / (pellets - 1)) - 0.5) * (def.spread || 0.24) * 2
              : (Math.random() - 0.5) * (def.spread || 0.05);
            const a = w.angle + fan;
            this.projectiles.push(E.createProjectile({
              x: wx + Math.cos(a) * 10,
              y: wy + Math.sin(a) * 10,
              vx: Math.cos(a) * def.speed,
              vy: Math.sin(a) * def.speed,
              radius: w.id === 'flak' || w.id === 'flamer' ? 5.2 : 4.3,
              damage: hitDmg,
              fromPlayer: true,
              kind: w.id,
              color: isMythic && w.id === 'flamer' ? '#7bf6ff' : def.color,
              life: ws.range / def.speed,
              pierce: ws.pierce,
              bounce: ws.bounce,
              splash: ws.splash,
              knockback: ws.knockback,
              lifeStealPct: ws.lifeStealPct,
              isCrit,
              weaponRef: w,
              extraCoinChance: coinChance,
            }));
          }
          Audio.shoot(w.id === 'pulse' ? 'pulse' : w.id === 'flak' ? 'flak' : 'autocannon');
        }
      }
    }

    updateTurrets(dt) {
      const p = this.player;
      const oc = p.turretOverclockTimer > 0;
      for (const tr of this.turrets) {
        tr.recoil = Math.max(0, (tr.recoil || 0) - dt * 30);
        tr.cd -= dt * (oc ? 2.1 : 1);
        let tgt = null;
        let bestD = tr.range;
        for (const e of this.enemies) {
          const d = U.dist(tr.x, tr.y, e.x, e.y);
          if (d < bestD) { bestD = d; tgt = e; }
        }
        if (!tgt) continue;
        tr.angle = U.lerpAngle(tr.angle, Math.atan2(tgt.y - tr.y, tgt.x - tr.x), Math.min(1, dt * 15));
        if (tr.cd <= 0) {
          tr.cd = tr.fireCd;
          tr.recoil = tr.heavy ? 6 : 4.5;
          const barrels = tr.heavy ? [-0.05, 0.05] : [0];
          for (const off of barrels) {
            const a = tr.angle + off;
            this.projectiles.push(E.createProjectile({
              x: tr.x + Math.cos(a) * 15,
              y: tr.y + Math.sin(a) * 15,
              vx: Math.cos(a) * 900,
              vy: Math.sin(a) * 900,
              radius: tr.heavy ? 4.5 : 3.8,
              damage: tr.damage,
              fromPlayer: true,
              kind: 'turret_shot',
              color: tr.heavy ? '#ffd166' : '#a3e635',
              life: tr.range / 900,
              splash: tr.heavy ? 36 : 0,
            }));
          }
          if (oc) {
            this.triggerArc(tgt, Math.round(tr.damage * 0.7), 2, null, false);
          }
          Audio.shoot('autocannon');
        }
      }
    }

    // ================= 波次红 × 刷怪导演（结合危险等级 1~5 动态加压） =================
    updateWaveSpawner(dt) {
      if (this.waveTimer < 1.3) return;
      this.spawnAcc -= dt;
      if (this.spawnAcc > 0) return;

      const sMult = this.danger ? this.danger.spawnMult : 1;
      const maxOnField = Math.min(68, Math.round((16 + this.wave * 3.2) * sMult));
      if (this.enemies.length + this.spawnQueue.length >= maxOnField) {
        this.spawnAcc = 0.35;
        return;
      }

      const interval = Math.max(0.36, (1.42 - this.wave * 0.052) / Math.sqrt(sMult));
      this.spawnAcc = interval;
      const batch = Math.max(2, Math.round((2.2 + this.wave * 0.38) * Math.sqrt(sMult)));

      // 危险 >= 2 或第 1 波后半程提前解锁毒虫/自爆火虫侦察兵，保证首波就有层次感
      const effWave = this.wave === 1 && (this.danger.lv >= 2 || this.waveTimer < 11) ? 2 : this.wave;
      const avail = Object.values(C.ENEMIES).filter((e) => e.weight > 0 && effWave >= e.minWave);
      let totalW = 0;
      avail.forEach((e) => { totalW += e.weight; });

      const curseChance = U.clamp((this.player.stats.curse || 0) * 0.009 + (this.danger.lv >= 3 ? 0.04 : 0), 0, 0.5);

      for (let i = 0; i < batch; i++) {
        let r = Math.random() * totalW;
        let pick = avail[0].id;
        for (const e of avail) {
          r -= e.weight;
          if (r <= 0) { pick = e.id; break; }
        }
        for (let tries = 0; tries < 8; tries++) {
          const sx = (Math.random() - 0.5) * (this.world.w - 130);
          const sy = (Math.random() - 0.5) * (this.world.h - 130);
          if (U.dist(sx, sy, this.player.x, this.player.y) < 175) continue;
          if (this.world.isPointBlocked(sx, sy, 30)) continue;
          this.queueSpawn(pick, sx, sy, 0.95, Math.random() < curseChance);
          break;
        }
      }
    }

    queueSpawn(type, x, y, delay = 0.95, cursed = false) {
      this.spawnQueue.push({ type, x, y, t: 0, delay, cursed });
    }

    updateSpawnQueue(dt) {
      for (let i = this.spawnQueue.length - 1; i >= 0; i--) {
        const sq = this.spawnQueue[i];
        sq.t += dt;
        if (sq.t >= sq.delay) {
          const e = E.createEnemy(sq.type, sq.x, sq.y, this.wave, sq.cursed, this.danger);
          this.enemies.push(e);
          if (sq.type === 'boss' || sq.type === 'elite') this.activeBoss = e;
          this.rings.push(E.createRing(sq.x, sq.y, e.radius * 1.9, sq.cursed ? '#c084fc' : '#ff5c5c', 0.22, 3));
          this.spawnQueue.splice(i, 1);
        }
      }
    }

    // ================= 16 类敌军差异化 AI =================
    updateEnemies(dt) {
      const p = this.player;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const dx = p.x - e.x;
        const dy = p.y - e.y;
        const dist = Math.hypot(dx, dy) || 1;

        e.hitFlash = Math.max(0, e.hitFlash - dt);
        e.slowTimer = Math.max(0, e.slowTimer - dt);
        e.buffTimer = Math.max(0, (e.buffTimer || 0) - dt);
        e.healTargetId = null;

        if (e.stunTimer > 0) {
          e.stunTimer -= dt;
          continue;
        }

        const slow = (e.slowTimer > 0 ? 0.45 : 1) * (e.buffTimer > 0 ? 1.24 : 1);
        const toPlayer = Math.atan2(dy, dx);

        if (e.type === 'loot_drone') {
          // 赏金盗宝机：满场风筝逃跑，倒计时结束则传送溜走
          e.fleeLife -= dt;
          if (e.fleeLife <= 0) {
            this.rings.push(E.createRing(e.x, e.y, 50, '#ffd166', 0.28, 3));
            this.texts.push(E.createText(e.x, e.y - 16, '盗宝机逃脱!', '#cbd5e1', 14));
            this.enemies.splice(i, 1);
            continue;
          }
          let away = Math.atan2(-dy, -dx);
          if (Math.abs(e.x) > this.world.halfW - 140 || Math.abs(e.y) > this.world.halfH - 140) {
            away = Math.atan2(-e.y, -e.x) + e.strafeDir * 0.65;
          }
          e.fleeAngle = U.lerpAngle(e.fleeAngle, away + Math.sin(this.visualTime * 3 + e.id) * 0.5, dt * 4);
          e.angle = e.fleeAngle;
          e.vx = Math.cos(e.fleeAngle) * e.speed;
          e.vy = Math.sin(e.fleeAngle) * e.speed;
        } else if (e.type === 'swarmer' || e.type === 'acid_bug' || e.type === 'mini_shard' || e.type === 'splitter') {
          e.angle = U.lerpAngle(e.angle, toPlayer, Math.min(1, dt * 9));
          e.vx = (dx / dist) * e.speed * slow;
          e.vy = (dy / dist) * e.speed * slow;
        } else if (e.type === 'shielder') {
          // 重盾机兵：正面持盾稳步逼近（转向有阻尼，玩家可绕背破盾！）
          e.angle = U.lerpAngle(e.angle, toPlayer, Math.min(1, dt * 3.8));
          e.vx = Math.cos(e.angle) * e.speed * slow;
          e.vy = Math.sin(e.angle) * e.speed * slow;
        } else if (e.type === 'beetle') {
          e.angle = U.lerpAngle(e.angle, toPlayer, Math.min(1, dt * 10));
          e.vx = (dx / dist) * e.speed * slow;
          e.vy = (dy / dist) * e.speed * slow;
          if (dist <= e.radius + p.radius + 11) {
            this.triggerExplosion(e.x, e.y, e.splash, e.damage, false, '#ff8833', false);
            this.enemies.splice(i, 1);
            continue;
          }
        } else if (e.type === 'charger') {
          if (e.chargeWindup > 0) {
            e.chargeWindup -= dt;
            e.vx = 0; e.vy = 0;
            e.angle = e.aimAngle;
            if (e.chargeWindup <= 0) {
              e.charging = 0.48;
              e.chargeVx = Math.cos(e.aimAngle) * 540;
              e.chargeVy = Math.sin(e.aimAngle) * 540;
              Audio.dash();
              this.rings.push(E.createRing(e.x, e.y, 46, '#d8b4fe', 0.2, 3));
            }
          } else if (e.charging > 0) {
            e.charging -= dt;
            e.vx = e.chargeVx;
            e.vy = e.chargeVy;
          } else {
            e.angle = U.lerpAngle(e.angle, toPlayer, Math.min(1, dt * 8));
            e.vx = (dx / dist) * e.speed * 0.75 * slow;
            e.vy = (dy / dist) * e.speed * 0.75 * slow;
            e.chargeTimer -= dt * slow;
            if (e.chargeTimer <= 0 && dist < 420) {
              e.chargeTimer = 2.9;
              e.chargeWindup = 0.52;
              e.aimAngle = toPlayer;
            }
          }
        } else if (e.type === 'lancer') {
          if (e.aimTimer > 0) {
            e.vx = 0; e.vy = 0;
            e.angle = e.aimAngle;
            e.aimTimer -= dt;
            e.aimDist = this.world.raycastRock(e.x, e.y, e.aimAngle, 620);
            if (e.aimTimer <= 0) {
              const len = e.aimDist;
              const x2 = e.x + Math.cos(e.aimAngle) * len;
              const y2 = e.y + Math.sin(e.aimAngle) * len;
              this.beams.push(E.createBeam(e.x, e.y, x2, y2, '#ff4d6d', 7.5, 0.2));
              Audio.railgun();
              const dirX = Math.cos(e.aimAngle);
              const dirY = Math.sin(e.aimAngle);
              const vx = p.x - e.x;
              const vy = p.y - e.y;
              const proj = vx * dirX + vy * dirY;
              if (proj > 0 && proj < len && Math.abs(vx * dirY - vy * dirX) <= p.radius + 7) {
                this.damagePlayer(e.damage, true);
              }
              e.fireTimer = e.fireCd;
            }
          } else {
            e.angle = U.lerpAngle(e.angle, toPlayer, Math.min(1, dt * 8));
            const mv = dist > 380 ? 1 : dist < 210 ? -0.6 : 0;
            e.vx = (dx / dist) * e.speed * mv * slow;
            e.vy = (dy / dist) * e.speed * mv * slow;
            e.fireTimer -= dt * slow;
            if (e.fireTimer <= 0 && dist < e.range) {
              e.aimTimer = 0.95;
              e.aimAngle = toPlayer;
              e.aimDist = this.world.raycastRock(e.x, e.y, e.aimAngle, 620);
            }
          }
        } else if (e.type === 'spawner') {
          // 工程母巢机：退往远端源源不断孵化自爆火虫/残片
          e.angle += dt * 1.1;
          const mv = dist < 380 ? -0.85 : dist > 520 ? 0.5 : 0;
          e.vx = ((dx / dist) * mv + (-dy / dist) * 0.35 * e.strafeDir) * e.speed * slow;
          e.vy = ((dy / dist) * mv + (dx / dist) * 0.35 * e.strafeDir) * e.speed * slow;
          e.summonTimer -= dt * slow;
          if (e.summonTimer <= 0 && this.enemies.length < 64) {
            e.summonTimer = 3.4;
            const childType = Math.random() < 0.55 ? 'beetle' : 'mini_shard';
            const ca = toPlayer + U.randRange(-0.5, 0.5);
            this.queueSpawn(childType, e.x + Math.cos(ca) * 32, e.y + Math.sin(ca) * 32, 0.45, false);
          }
        } else if (e.type === 'healer') {
          // 战地维修机：环绕友军治疗并施加加速狂暴
          e.angle = U.lerpAngle(e.angle, toPlayer, Math.min(1, dt * 6));
          const mv = dist < 240 ? -0.75 : dist > 340 ? 0.75 : 0;
          e.vx = ((dx / dist) * mv + (-dy / dist) * 0.6 * e.strafeDir) * e.speed * slow;
          e.vy = ((dy / dist) * mv + (dx / dist) * 0.6 * e.strafeDir) * e.speed * slow;
          e.healTimer -= dt;
          let bestAlly = null;
          let bestScore = -1;
          for (const ally of this.enemies) {
            if (ally === e || ally.type === 'healer' || ally.type === 'loot_drone') continue;
            const ad = U.dist(e.x, e.y, ally.x, ally.y);
            if (ad <= 220) {
              const missing = ally.maxHp - ally.hp;
              const score = missing + (ally.type === 'elite' || ally.type === 'boss' ? 80 : 15);
              if (score > bestScore) { bestScore = score; bestAlly = ally; }
            }
          }
          if (bestAlly) {
            e.healTargetId = bestAlly.id;
            bestAlly.buffTimer = Math.max(bestAlly.buffTimer || 0, 0.5);
            if (e.healTimer <= 0) {
              e.healTimer = 1.25;
              const heal = Math.min(75, Math.max(6, Math.round(bestAlly.maxHp * 0.12)));
              if (bestAlly.hp < bestAlly.maxHp) {
                bestAlly.hp = Math.min(bestAlly.maxHp, bestAlly.hp + heal);
                this.texts.push(E.createText(bestAlly.x, bestAlly.y - bestAlly.radius - 6, `+${heal}`, '#4ee46e', 12));
              }
            }
          }
        } else if (e.type === 'mortar_bug') {
          e.angle = U.lerpAngle(e.angle, toPlayer, Math.min(1, dt * 6));
          const mv = dist > 420 ? 0.85 : dist < 240 ? -0.6 : 0;
          e.vx = ((dx / dist) * mv + (-dy / dist) * 0.4 * e.strafeDir) * e.speed * slow;
          e.vy = ((dy / dist) * mv + (dx / dist) * 0.4 * e.strafeDir) * e.speed * slow;
          e.fireTimer -= dt * slow;
          if (e.fireTimer <= 0 && dist < e.range) {
            e.fireTimer = e.fireCd;
            const tx = U.clamp(p.x + p.vx * 0.36 + U.randRange(-35, 35), -this.world.halfW + 55, this.world.halfW - 55);
            const ty = U.clamp(p.y + p.vy * 0.36 + U.randRange(-35, 35), -this.world.halfH + 55, this.world.halfH - 55);
            this.mortars.push(E.createMortar(e.x, e.y, tx, ty, 76, e.damage, false, '#ff6b42', 1.05));
            Audio.enemyShoot(false);
          }
        } else if (e.type === 'spinner') {
          // 十字旋转激光塔：慢速推进 + 4 道致命旋转红激光刃
          e.laserRot += 1.25 * dt * slow;
          e.angle = e.laserRot;
          e.vx = (dx / dist) * e.speed * slow;
          e.vy = (dy / dist) * e.speed * slow;
          if (dist < 185 + p.radius) {
            for (let b = 0; b < 4; b++) {
              const ba = e.laserRot + b * Math.PI * 0.5;
              const bx = Math.cos(ba);
              const by = Math.sin(ba);
              const vx = p.x - e.x;
              const vy = p.y - e.y;
              const proj = vx * bx + vy * by;
              if (proj > 0 && proj < 172 && Math.abs(vx * by - vy * bx) <= p.radius + 5) {
                this.damagePlayer(e.damage, true);
                break;
              }
            }
          }
        } else if (e.type === 'boss' || e.type === 'elite') {
          this.updateBossBehavior(e, dt, dx, dy, dist, slow);
        } else {
          // 游击无人机 / 三连突击兵(raider) / 重装泰坦(goliath)
          e.angle = U.lerpAngle(e.angle, toPlayer, Math.min(1, dt * 8));
          const wantD = e.type === 'drone' ? 215 : 255;
          const rad = dist > wantD + 40 ? 0.9 : dist < wantD - 45 ? -0.6 : 0;
          e.vx = ((dx / dist) * rad + (-dy / dist) * e.strafeDir * 0.55) * e.speed * slow;
          e.vy = ((dy / dist) * rad + (dx / dist) * e.strafeDir * 0.55) * e.speed * slow;

          if (e.burstLeft > 0) {
            e.burstGap -= dt;
            if (e.burstGap <= 0) {
              e.burstLeft -= 1;
              e.burstGap = 0.13;
              const a = toPlayer + (Math.random() - 0.5) * 0.08;
              this.projectiles.push(E.createProjectile({
                x: e.x + Math.cos(a) * e.radius,
                y: e.y + Math.sin(a) * e.radius,
                vx: Math.cos(a) * 370, vy: Math.sin(a) * 370,
                radius: 5.5, damage: e.damage, fromPlayer: false, kind: 'enemy', color: '#ff4757', life: 2.0,
              }));
              Audio.enemyShoot(false);
            }
          } else {
            e.fireTimer -= dt * slow;
            if (e.fireTimer <= 0 && dist < e.range) {
              e.fireTimer = e.fireCd;
              if (e.type === 'raider') {
                e.burstLeft = 3;
                e.burstGap = 0;
              } else {
                const shots = e.type === 'goliath' ? 5 : 1;
                for (let s = 0; s < shots; s++) {
                  const a = toPlayer + (s - (shots - 1) * 0.5) * 0.17;
                  this.projectiles.push(E.createProjectile({
                    x: e.x + Math.cos(a) * e.radius,
                    y: e.y + Math.sin(a) * e.radius,
                    vx: Math.cos(a) * 350,
                    vy: Math.sin(a) * 350,
                    radius: e.type === 'goliath' ? 6.5 : 5.2,
                    damage: e.damage, fromPlayer: false, kind: 'enemy', color: '#ff4757', life: 2.1,
                  }));
                }
                Audio.enemyShoot(e.type === 'goliath');
              }
            }
          }
        }

        e.x += e.vx * dt;
        e.y += e.vy * dt;
        this.world.resolveObstacles(e);

        if (e.damage > 0 && U.dist(e.x, e.y, p.x, p.y) <= e.radius + p.radius - 2) {
          this.damagePlayer(e.damage, true);
        }

        for (let j = i - 1; j >= 0; j--) {
          const o = this.enemies[j];
          const ox = e.x - o.x;
          const oy = e.y - o.y;
          const md = e.radius + o.radius;
          const d2 = ox * ox + oy * oy;
          if (d2 < md * md && d2 > 0.01) {
            const d = Math.sqrt(d2);
            const push = (md - d) * 0.35;
            e.x += (ox / d) * push;
            e.y += (oy / d) * push;
            o.x -= (ox / d) * push;
            o.y -= (oy / d) * push;
          }
        }
      }
    }

    // 4 款机制迥异的精英与终极领主 AI（暴君冲锋 / 女武神十字狙击 / 深渊母舰召唤 / 利维坦双阶段狂暴）
    updateBossBehavior(e, dt, dx, dy, dist, slow) {
      const p = this.player;
      const toPlayer = Math.atan2(dy, dx);
      const style = e.eliteStyle || 'leviathan';

      if (e.type === 'boss' && !e.enraged && e.hp <= e.maxHp * 0.55) {
        e.enraged = true;
        Audio.bossAlert();
        this.rings.push(E.createRing(e.x, e.y, 260, '#ff3b4e', 0.45, 7));
        UI.showToast('⚠ 终极领主【铁幕利维坦】进入二阶段狂暴！', 2.2);
      }

      const rageSpd = e.enraged ? 1.32 : 1;

      if (e.chargeWindup > 0) {
        e.chargeWindup -= dt;
        e.vx = 0; e.vy = 0;
        e.angle = e.aimAngle;
        if (e.chargeWindup <= 0) {
          e.charging = 0.52;
          e.chargeVx = Math.cos(e.aimAngle) * 620;
          e.chargeVy = Math.sin(e.aimAngle) * 620;
          Audio.dash();
        }
        return;
      }
      if (e.charging > 0) {
        e.charging -= dt;
        e.vx = e.chargeVx;
        e.vy = e.chargeVy;
        return;
      }

      e.angle = U.lerpAngle(e.angle, toPlayer, Math.min(1, dt * 6));
      e.vx = (dx / dist) * e.speed * rageSpd * (dist > 220 ? 1 : 0.35) * slow;
      e.vy = (dy / dist) * e.speed * rageSpd * (dist > 220 ? 1 : 0.35) * slow;

      if (e.sweepWindup > 0) {
        e.sweepWindup -= dt;
        e.vx *= 0.15; e.vy *= 0.15;
        if (e.sweepWindup <= 0) {
          e.sweepActive = true;
          e.bossTimer = style === 'valkyrie' ? 0.35 : 1.5;
          Audio.railgun();
        }
        return;
      }

      if (e.sweepActive) {
        const dual = style === 'hive' || e.enraged;
        const cross = style === 'valkyrie';
        e.sweepAngle += (cross ? 0.25 : 1.05 * rageSpd) * dt;
        const beamCount = cross ? 4 : (dual ? 2 : 1);
        for (let b = 0; b < beamCount; b++) {
          const ba = e.sweepAngle + (b / beamCount) * Math.PI * 2;
          const x2 = e.x + Math.cos(ba) * 700;
          const y2 = e.y + Math.sin(ba) * 700;
          this.beams.push(E.createBeam(e.x, e.y, x2, y2, '#ff4757', 13, 0.08));
          const dirX = Math.cos(ba);
          const dirY = Math.sin(ba);
          const vx = p.x - e.x;
          const vy = p.y - e.y;
          const proj = vx * dirX + vy * dirY;
          if (proj > 0 && proj < 700 && Math.abs(vx * dirY - vy * dirX) <= p.radius + 9) {
            this.damagePlayer(e.damage, true);
          }
        }
        e.bossTimer -= dt;
        if (e.bossTimer <= 0) {
          e.sweepActive = false;
          e.bossTimer = 1.5 / rageSpd;
        }
        return;
      }

      e.bossTimer -= dt * slow * rageSpd;
      if (e.bossTimer <= 0) {
        e.bossPhase = (e.bossPhase + 1) % 3;

        if (style === 'crusher') {
          if (e.bossPhase !== 2) {
            e.chargeWindup = 0.55;
            e.aimAngle = toPlayer;
            e.bossTimer = 0.85;
          } else {
            for (let k = 0; k < 10; k++) {
              const a = (k / 10) * Math.PI * 2;
              this.projectiles.push(E.createProjectile({
                x: e.x + Math.cos(a) * e.radius, y: e.y + Math.sin(a) * e.radius,
                vx: Math.cos(a) * 330, vy: Math.sin(a) * 330,
                radius: 6.5, damage: e.damage, fromPlayer: false, kind: 'enemy', color: '#ff4757', life: 2.2,
              }));
            }
            Audio.enemyShoot(true);
            e.bossTimer = 1.8;
          }
        } else if (style === 'valkyrie') {
          if (e.bossPhase === 0) {
            e.chargeWindup = 0.35;
            e.aimAngle = toPlayer + e.strafeDir * 0.45;
            e.strafeDir *= -1;
            e.bossTimer = 1.0;
          } else if (e.bossPhase === 1) {
            for (let k = 0; k < 9; k++) {
              const a = toPlayer + (k - 4) * 0.16;
              this.projectiles.push(E.createProjectile({
                x: e.x + Math.cos(a) * e.radius, y: e.y + Math.sin(a) * e.radius,
                vx: Math.cos(a) * 410, vy: Math.sin(a) * 410,
                radius: 6, damage: e.damage, fromPlayer: false, kind: 'enemy', color: '#7bf6ff', life: 2.1,
              }));
            }
            Audio.enemyShoot(true);
            e.bossTimer = 1.5;
          } else {
            e.sweepWindup = 0.75;
            e.sweepAngle = toPlayer;
            Audio.bossAlert();
          }
        } else if (style === 'hive') {
          if (e.bossPhase === 0 && this.enemies.length < 56) {
            for (let k = -1; k <= 1; k++) {
              this.queueSpawn(k === 0 ? 'acid_bug' : 'beetle', e.x + k * 48, e.y + 42, 0.55, false);
            }
            e.bossTimer = 2.0;
          } else if (e.bossPhase === 1) {
            for (let k = 0; k < 3; k++) {
              this.mortars.push(E.createMortar(
                e.x, e.y,
                U.clamp(p.x + U.randRange(-140, 140), -this.world.halfW + 60, this.world.halfW - 60),
                U.clamp(p.y + U.randRange(-140, 140), -this.world.halfH + 60, this.world.halfH - 60),
                86, e.damage * 1.2, false, '#58b847', 1.1
              ));
            }
            e.bossTimer = 2.0;
          } else {
            e.sweepWindup = 0.8;
            e.sweepAngle = toPlayer - 0.55;
            Audio.bossAlert();
          }
        } else {
          // 终极领主·铁幕利维坦
          if (e.bossPhase === 0) {
            const cnt = e.enraged ? 13 : 9;
            for (let k = 0; k < cnt; k++) {
              const a = toPlayer + (k - (cnt - 1) * 0.5) * 0.17;
              this.projectiles.push(E.createProjectile({
                x: e.x + Math.cos(a) * e.radius,
                y: e.y + Math.sin(a) * e.radius,
                vx: Math.cos(a) * 370, vy: Math.sin(a) * 370,
                radius: 7, damage: e.damage, fromPlayer: false, kind: 'enemy', color: '#ff4757', life: 2.3,
              }));
            }
            Audio.enemyShoot(true);
            e.bossTimer = 1.8;
          } else if (e.bossPhase === 1) {
            const cnt = e.enraged ? 4 : 3;
            for (let k = 0; k < cnt; k++) {
              this.mortars.push(E.createMortar(
                e.x, e.y,
                U.clamp(p.x + (Math.random() - 0.5) * 200, -this.world.halfW + 60, this.world.halfW - 60),
                U.clamp(p.y + (Math.random() - 0.5) * 200, -this.world.halfH + 60, this.world.halfH - 60),
                90, e.damage * 1.25, false, '#ff4757', 1.05
              ));
            }
            e.bossTimer = 1.9;
          } else {
            e.sweepWindup = 0.8;
            e.sweepAngle = toPlayer - 0.65;
            Audio.bossAlert();
          }
        }
      }
    }

    // ================= 投射物、毒池与跳弹 =================
    updateProjectiles(dt) {
      const p = this.player;
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        pr.life -= dt;
        if (pr.life <= 0) {
          if (pr.splash > 0) this.triggerExplosion(pr.x, pr.y, pr.splash, pr.damage, pr.fromPlayer, pr.color, pr.kind === 'nuke', null, pr.weaponRef, pr.stunOnHit);
          this.projectiles.splice(i, 1);
          continue;
        }

        if (pr.homing > 0 && pr.fromPlayer) {
          let tgt = pr.targetId ? this.enemies.find((e) => e.id === pr.targetId) : null;
          if (!tgt && this.enemies.length > 0) {
            let bestD = 420;
            for (const e of this.enemies) {
              const d = U.dist(pr.x, pr.y, e.x, e.y);
              if (d < bestD) { bestD = d; tgt = e; }
            }
          }
          if (tgt) {
            const cur = Math.atan2(pr.vy, pr.vx);
            const spd = Math.hypot(pr.vx, pr.vy);
            const next = U.lerpAngle(cur, Math.atan2(tgt.y - pr.y, tgt.x - pr.x), Math.min(1, pr.homing * dt));
            pr.vx = Math.cos(next) * spd;
            pr.vy = Math.sin(next) * spd;
            pr.angle = next;
          }
        }

        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;

        if (this.world.isPointBlocked(pr.x, pr.y, pr.radius)) {
          if (pr.splash > 0) {
            this.triggerExplosion(pr.x, pr.y, pr.splash, pr.damage, pr.fromPlayer, pr.color, pr.kind === 'nuke', null, pr.weaponRef, pr.stunOnHit);
          } else {
            this.spawnSparks(pr.x, pr.y, pr.color, 3);
          }
          this.projectiles.splice(i, 1);
          continue;
        }

        let hitProp = false;
        for (const prop of this.world.props.slice()) {
          if (U.distSq(pr.x, pr.y, prop.x, prop.y) <= (prop.r + pr.radius) * (prop.r + pr.radius)) {
            this.damageProp(prop, pr.damage);
            hitProp = true;
            break;
          }
        }
        if (hitProp) {
          if (pr.splash > 0) this.triggerExplosion(pr.x, pr.y, pr.splash, pr.damage, pr.fromPlayer, pr.color, pr.kind === 'nuke', null, pr.weaponRef, pr.stunOnHit);
          this.projectiles.splice(i, 1);
          continue;
        }

        if (pr.fromPlayer) {
          let consumed = false;
          for (const e of this.enemies.slice()) {
            if (pr.hitIds.has(e.id)) continue;
            if (U.distSq(pr.x, pr.y, e.x, e.y) <= (e.radius + pr.radius) * (e.radius + pr.radius)) {
              pr.hitIds.add(e.id);
              if (pr.splash > 0 && (pr.kind === 'missile' || pr.kind === 'nuke')) {
                this.triggerExplosion(pr.x, pr.y, pr.splash, pr.damage, true, pr.color, pr.kind === 'nuke', null, pr.weaponRef, pr.stunOnHit);
                consumed = true;
                break;
              }

              const bypass = pr.kind === 'wave_blade' || pr.kind === 'chakram';
              this.damageEnemy(e, pr.damage, pr.isCrit, '#ffffff', pr.weaponRef, pr.knockback, pr.lifeStealPct, pr.extraCoinChance, pr.kind === 'turret_shot', pr.angle, bypass);

              if (pr.splash > 0) {
                this.triggerExplosion(pr.x, pr.y, pr.splash, Math.round(pr.damage * 0.55), true, pr.color, false, e.id, pr.weaponRef);
              }

              if (p.itemMap['tesla_cap'] && Math.random() < 0.25) {
                const arcDmg = Math.round((15 + (p.stats.elemDmg || 0) * 1.2) * Math.max(0.2, 1 + (p.stats.dmgPct || 0) / 100));
                const dealt = this.triggerArc(e, arcDmg, 1 + p.itemMap['tesla_cap'].count, null, false);
                p.itemMap['tesla_cap'].trackedVal += dealt;
              }

              if (pr.bounce > 0) {
                pr.bounce -= 1;
                pr.damage = Math.max(1, Math.round(pr.damage * 0.65));
                let nextTgt = null;
                let bestD = 260;
                for (const oe of this.enemies) {
                  if (pr.hitIds.has(oe.id)) continue;
                  const d = U.dist(pr.x, pr.y, oe.x, oe.y);
                  if (d < bestD) { bestD = d; nextTgt = oe; }
                }
                if (nextTgt) {
                  const spd = Math.hypot(pr.vx, pr.vy);
                  const na = Math.atan2(nextTgt.y - pr.y, nextTgt.x - pr.x);
                  pr.vx = Math.cos(na) * spd;
                  pr.vy = Math.sin(na) * spd;
                  pr.angle = na;
                  pr.life = Math.max(pr.life, 0.45);
                  break;
                } else {
                  consumed = true;
                  break;
                }
              } else if (pr.pierce > 0) {
                pr.pierce -= 1;
                pr.damage = Math.max(1, Math.round(pr.damage * 0.85));
              } else {
                consumed = true;
                break;
              }
            }
          }
          if (consumed) this.projectiles.splice(i, 1);
        } else {
          if (U.distSq(pr.x, pr.y, p.x, p.y) <= (p.radius + pr.radius) * (p.radius + pr.radius)) {
            if (p.dashTimer > 0 && !p.perfectDashChecked) this.checkPerfectDash(p);
            this.damagePlayer(pr.damage, true);
            this.projectiles.splice(i, 1);
          }
        }
      }
    }

    updateMortars(dt) {
      for (let i = this.mortars.length - 1; i >= 0; i--) {
        const m = this.mortars[i];
        m.t += dt;
        const prog = U.clamp(m.t / m.duration, 0, 1);
        m.x = U.lerp(m.sx, m.tx, prog);
        m.y = U.lerp(m.sy, m.ty, prog);
        if (prog >= 1) {
          this.triggerExplosion(m.tx, m.ty, m.radius, m.damage, m.fromPlayer, m.color, true, null, m.weaponRef);
          if (!m.fromPlayer && m.color === '#58b847') {
            this.hazards.push(E.createHazardPool(m.tx, m.ty, 62, 'acid', 4.0, Math.round(m.damage * 0.55)));
          }
          this.mortars.splice(i, 1);
        }
      }
    }

    updateHazards(dt) {
      const p = this.player;
      for (let i = this.hazards.length - 1; i >= 0; i--) {
        const hz = this.hazards[i];
        hz.t += dt;
        if (hz.t >= hz.duration) {
          this.hazards.splice(i, 1);
          continue;
        }
        hz.tick -= dt;
        if (hz.tick <= 0 && p.dashTimer <= 0 && U.dist(p.x, p.y, hz.x, hz.y) <= hz.radius + p.radius * 0.5) {
          hz.tick = 0.5;
          this.damagePlayer(hz.damage, true);
        }
      }
    }

    triggerArc(originEnemy, dmg, jumps, weaponRef, stun = false) {
      let cur = originEnemy;
      let totalDealt = 0;
      const visited = new Set([originEnemy.id]);
      const jumpRange = stun ? 260 : 195;
      for (let j = 0; j < jumps; j++) {
        let next = null;
        let bestD = jumpRange;
        for (const e of this.enemies) {
          if (visited.has(e.id)) continue;
          const d = U.dist(cur.x, cur.y, e.x, e.y);
          if (d < bestD) { bestD = d; next = e; }
        }
        if (!next) break;
        visited.add(next.id);
        this.beams.push(E.createBeam(cur.x, cur.y, next.x, next.y, stun ? '#ffd166' : '#c4b5fd', stun ? 6 : 4.5, 0.14));
        if (stun) next.stunTimer = Math.max(next.stunTimer, 0.45);
        totalDealt += this.damageEnemy(next, dmg, false, '#c4b5fd', weaponRef, 0, 0, 0, false, null, true);
        cur = next;
      }
      return totalDealt;
    }

    triggerExplosion(x, y, radius, damage, fromPlayer, color = '#ff8833', big = false, excludeId = null, weaponRef = null, stunDur = 0) {
      Audio.explosion(big ? 1.35 : 0.85, 0.85);
      this.camera.shake = Math.max(this.camera.shake, big ? 7.5 : 3.5);
      this.world.stampScorch(x, y, radius * 0.58, big ? 0.45 : 0.28);
      this.rings.push(E.createRing(x, y, radius, color, big ? 0.38 : 0.26, big ? 5.5 : 3.5));

      const cnt = big ? 15 : 7;
      for (let i = 0; i < cnt; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = U.randRange(60, radius * 2.8);
        this.particles.push(E.createParticle({
          x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
          size: U.randRange(5, big ? 11 : 7), endSize: 1,
          color: i % 3 === 0 ? '#fff5c0' : color, life: U.randRange(0.22, 0.44),
        }));
      }

      let dealtSum = 0;
      if (damage > 0) {
        if (fromPlayer) {
          for (const e of this.enemies.slice()) {
            if (e.id === excludeId) continue;
            if (U.dist(x, y, e.x, e.y) <= radius + e.radius) {
              if (stunDur > 0) e.stunTimer = Math.max(e.stunTimer, stunDur);
              dealtSum += this.damageEnemy(e, damage, false, '#ffcc80', weaponRef, 14, 0, 0, false, null, true);
            }
          }
        } else if (U.dist(x, y, this.player.x, this.player.y) <= radius + this.player.radius) {
          this.damagePlayer(damage, true);
        }

        for (const prop of this.world.props.slice()) {
          if (U.dist(x, y, prop.x, prop.y) <= radius + prop.r) {
            this.damageProp(prop, damage * 0.8);
          }
        }
      }
      return dealtSum;
    }

    damageProp(prop, dmg) {
      prop.hp -= dmg;
      prop.hitFlash = 0.08;
      if (prop.hp > 0) return;
      const idx = this.world.props.indexOf(prop);
      if (idx !== -1) this.world.props.splice(idx, 1);

      if (prop.kind === 'barrel') {
        this.triggerExplosion(prop.x, prop.y, 128, 48 + this.wave * 9, true, '#ff6b35', true);
      } else if (prop.kind === 'cryo') {
        Audio.cryo();
        this.rings.push(E.createRing(prop.x, prop.y, 158, '#6bf0ff', 0.42, 5));
        for (const e of this.enemies) {
          if (U.dist(prop.x, prop.y, e.x, e.y) <= 158 + e.radius) {
            e.slowTimer = 4.0;
            e.stunTimer = Math.max(e.stunTimer, 0.9);
          }
        }
      } else {
        Audio.pickup();
        this.pickups.push(E.createPickup('repair', prop.x - 8, prop.y, 8));
        this.spawnCoinDrop(prop.x + 10, prop.y, 3, 2);
      }
    }

    damageEnemy(e, rawDmg, isCrit = false, color = '#ffffff', weaponRef = null, knockback = 0, lifeStealPct = 0, extraCoinChance = 0, fromTurret = false, hitAngle = null, bypassShield = false) {
      if (e.hp <= 0) return 0;

      // 重盾机兵正面弧形护盾：减免 65% 正面直射弹幕！绕侧后方、近战、爆炸、磁轨死光可破盾
      let shielded = false;
      if (e.frontalShield && !bypassShield && e.stunTimer <= 0 && hitAngle !== null) {
        const incomingFrom = hitAngle + Math.PI;
        if (Math.abs(U.angleDiff(incomingFrom, e.angle)) < 1.1) {
          rawDmg *= 0.35;
          shielded = true;
        }
      }

      const dmg = Math.max(1, Math.round(rawDmg));
      const actual = Math.min(e.hp, dmg);
      e.hp -= dmg;
      e.hitFlash = 0.08;
      this.totalDamage += actual;

      if (weaponRef) {
        weaponRef.lastWaveDmg += actual;
        weaponRef.totalDmg += actual;
      }
      if (fromTurret && this.player.itemMap['turret_kit']) {
        this.player.itemMap['turret_kit'].trackedVal += actual;
      }

      const p = this.player;
      if (lifeStealPct > 0 && p.lifeStealCd <= 0 && p.hp < p.maxHp) {
        if (Math.random() * 100 < lifeStealPct) {
          p.hp = Math.min(p.maxHp, p.hp + 1);
          p.lifeStealCd = 0.1;
        }
      }

      if (knockback > 0 && !shielded) {
        const kbMult = e.type === 'boss' || e.type === 'elite' ? 0.14 : e.type === 'goliath' ? 0.4 : 1;
        const ka = Math.atan2(e.y - p.y, e.x - p.x);
        e.x += Math.cos(ka) * knockback * 0.75 * kbMult;
        e.y += Math.sin(ka) * knockback * 0.75 * kbMult;
      }

      Audio.hitArmor();
      this.spawnSparks(e.x, e.y, shielded ? '#7bf6ff' : (isCrit ? '#ffd166' : color), isCrit ? 5 : 2);
      if (this.texts.length < 44) {
        this.texts.push(E.createText(
          e.x + U.randRange(-10, 10),
          e.y - e.radius - 6,
          shielded ? `格挡 ${dmg}` : (isCrit ? `${dmg}!` : String(dmg)),
          shielded ? '#7bf6ff' : (isCrit ? '#ffd166' : color),
          isCrit ? 17 : 12.5
        ));
      }

      if (e.hp <= 0) {
        this.onEnemyKilled(e, extraCoinChance);
      }
      return actual;
    }

    onEnemyKilled(e, extraCoinChance = 0) {
      const idx = this.enemies.indexOf(e);
      if (idx !== -1) this.enemies.splice(idx, 1);
      this.kills += 1;

      const isBig = e.type === 'boss' || e.type === 'elite';
      if (isBig && this.activeBoss === e) this.activeBoss = null;

      this.rings.push(E.createRing(e.x, e.y, e.radius * 1.9, e.cursed ? '#c084fc' : '#ff8c42', 0.25, 3.5));

      // 终结大招充能
      this.addUltCharge(isBig ? 28 : e.type === 'goliath' || e.type === 'loot_drone' ? 9 : 2.3);

      // 特殊亡语机制：剧毒孢子虫留腐蚀毒池 / 分裂晶簇怪裂变 3 只高速残片
      if (e.type === 'acid_bug') {
        this.hazards.push(E.createHazardPool(e.x, e.y, 64, 'acid', 4.5, Math.max(4, Math.round(e.damage * 0.75))));
      } else if (e.type === 'splitter') {
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2 + Math.random() * 0.5;
          const child = E.createEnemy('mini_shard', e.x + Math.cos(a) * 18, e.y + Math.sin(a) * 18, this.wave, false, this.danger);
          this.enemies.push(child);
        }
      }

      const p = this.player;
      // 35% 经验击杀即得，65% 经验随绿色合金晶石拾取获得（且按掉落概率精简地面数量）
      const directXp = Math.ceil((e.xp || 2) * 0.35);
      const dropXp = Math.max(1, (e.xp || 2) - directXp);
      this.grantXp(directXp);

      const bonusCoin = extraCoinChance > 0 && Math.random() < extraCoinChance ? (extraCoinChance >= 0.45 ? 2 : 1) : 0;
      const shouldDropCoin = bonusCoin > 0 || Math.random() <= (e.dropChance !== undefined ? e.dropChance : 0.7);
      if (shouldDropCoin) {
        const totalCoins = e.coins + bonusCoin;
        if (totalCoins >= 12) {
          // 精英/盗宝机分成 3 颗高价值大晶石爆开，爽感足且不卡顿
          const parts = 3;
          const per = Math.floor(totalCoins / parts);
          for (let k = 0; k < parts; k++) {
            const pk = E.createPickup('coin', e.x, e.y, k === 0 ? totalCoins - per * 2 : per);
            pk.xp = k === 0 ? dropXp : 0;
            this.pickups.push(pk);
          }
        } else {
          this.spawnCoinDrop(e.x, e.y, totalCoins, dropXp);
        }
      }

      // 精英 / 领主 / 赏金盗宝机必爆【军械宝箱】！
      if (e.dropsCrate) {
        this.pickups.push(E.createPickup('crate', e.x, e.y, 1));
        UI.showToast('📦 爆出战利品军械箱！快去拾取', 1.8);
      }

      const luck = Math.max(0, p.stats.luck || 0);
      const healChance = U.clamp(0.032 + luck * 0.0018, 0.02, 0.24);
      if (isBig || Math.random() < healChance) {
        this.pickups.push(E.createPickup('repair', e.x, e.y, isBig ? 12 : 5));
      }

      if (e.type === 'boss') {
        this.waveTimer = Math.min(this.waveTimer, 1.5);
      }
    }

    damagePlayer(rawDmg, useInvuln = true) {
      const p = this.player;
      if (this.mode !== 'playing') return;
      if (useInvuln && p.invuln > 0) return;

      if (p.aegisTimer > 0) {
        Audio.hitShield();
        p.invuln = 0.25;
        return;
      }

      const dodgePct = U.clamp(p.stats.dodge || 0, 0, 60);
      if (dodgePct > 0 && Math.random() * 100 < dodgePct) {
        p.invuln = 0.32;
        this.texts.push(E.createText(p.x, p.y - 26, '闪避!', '#7bed9f', 15));
        this.procThorns();
        return;
      }

      const armor = p.stats.armor || 0;
      const mult = armor >= 0 ? 15 / (15 + armor) : 1 - armor * 0.04;
      const dmg = Math.max(1, Math.round(rawDmg * mult));

      p.hp -= dmg;
      p.invuln = 0.45;
      p.hitFlash = 0.1;
      p.squash = 0.78;
      this.hurtVignette = 0.7;
      this.camera.shake = 6.5;
      Audio.playerHurt(false);
      if (MG.Touch) MG.Touch.vibrate(22);
      this.texts.push(E.createText(p.x, p.y - 26, `-${dmg}`, '#ff5c5c', 16));
      this.procThorns();

      if (p.hp <= 0) {
        p.hp = 0;
        this.triggerExplosion(p.x, p.y, 150, 0, true, '#ff5c5c', true);
        this.mode = 'gameover';
        if (MG.Touch) MG.Touch.updateVisibility();
        UI.showGameOver(false);
      }
    }

    procThorns() {
      const p = this.player;
      const entry = p.itemMap['thorns_hull'];
      if (!entry) return;
      const dmg = Math.round((24 + Math.max(0, p.stats.armor || 0) * 3.5) * Math.max(0.2, 1 + (p.stats.dmgPct || 0) / 100)) * entry.count;
      const dealt = this.triggerExplosion(p.x, p.y, 150, dmg, true, '#fb923c', false);
      entry.trackedVal += dealt;
    }

    updatePickups(dt) {
      const p = this.player;
      const magnet = 126 * Math.max(0.4, 1 + (p.stats.pickupRange || 0) / 100);

      for (let i = this.pickups.length - 1; i >= 0; i--) {
        const pk = this.pickups[i];
        const d = U.dist(pk.x, pk.y, p.x, p.y);

        // 进入磁吸范围后锁定不消失；未捡起的地面掉落超时闪烁后永久消散！
        if (d >= magnet) {
          pk.life -= dt;
          if (pk.life <= 0) {
            this.particles.push(E.createParticle({
              x: pk.x, y: pk.y, vx: 0, vy: -22, size: 4, endSize: 0.5,
              color: pk.kind === 'crate' ? '#ffd166' : '#43e87a', life: 0.25,
            }));
            this.pickups.splice(i, 1);
            continue;
          }
        }

        pk.vx *= Math.pow(0.06, dt);
        pk.vy *= Math.pow(0.06, dt);
        if (d < magnet) {
          const pull = (1 - d / magnet) * 720 + 230;
          pk.vx = ((p.x - pk.x) / (d || 1)) * pull;
          pk.vy = ((p.y - pk.y) / (d || 1)) * pull;
        }
        pk.x += pk.vx * dt;
        pk.y += pk.vy * dt;

        if (d <= p.radius + 17) {
          Audio.pickup();
          p.squash = 1.1;
          if (pk.kind === 'repair') {
            p.hp = Math.min(p.maxHp, p.hp + pk.value);
            this.texts.push(E.createText(p.x, p.y - 24, `+${pk.value}`, '#4ee46e', 15));
            const sauce = p.itemMap['hot_sauce'];
            if (sauce && Math.random() < Math.min(0.95, 0.6 * sauce.count)) {
              const sDmg = Math.round((28 + p.maxHp * 1.8) * Math.max(0.2, 1 + (p.stats.dmgPct || 0) / 100));
              const dealt = this.triggerExplosion(p.x, p.y, 178, sDmg, true, '#ff5252', true);
              sauce.trackedVal += dealt;
            }
          } else if (pk.kind === 'crate') {
            p.pendingCrates += 1;
            Audio.relayCapture();
            this.texts.push(E.createText(p.x, p.y - 32, '📦军械宝箱!', '#ffd166', 17));
          } else {
            p.coins += pk.value;
            if (pk.xp) this.grantXp(pk.xp);
            if (pk.value >= 3) {
              this.texts.push(E.createText(p.x, p.y - 22, `+${pk.value}`, '#6ee7b7', 13));
            }
          }
          this.pickups.splice(i, 1);
        }
      }
    }

    updateEffects(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) { this.particles.splice(i, 1); continue; }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= Math.pow(pt.drag, dt * 60);
        pt.vy *= Math.pow(pt.drag, dt * 60);
      }
      if (this.particles.length > 220) this.particles.splice(0, this.particles.length - 220);

      for (let i = this.slashes.length - 1; i >= 0; i--) {
        this.slashes[i].t += dt;
        if (this.slashes[i].t >= this.slashes[i].duration) this.slashes.splice(i, 1);
      }
      for (let i = this.rings.length - 1; i >= 0; i--) {
        this.rings[i].t += dt;
        if (this.rings[i].t >= this.rings[i].duration) this.rings.splice(i, 1);
      }
      for (let i = this.beams.length - 1; i >= 0; i--) {
        this.beams[i].t += dt;
        if (this.beams[i].t >= this.beams[i].duration) this.beams.splice(i, 1);
      }
      for (let i = this.texts.length - 1; i >= 0; i--) {
        const ft = this.texts[i];
        ft.t += dt;
        ft.x += ft.vx * dt;
        ft.y += ft.vy * dt;
        ft.vy *= 0.92;
        if (ft.t >= ft.duration) this.texts.splice(i, 1);
      }
    }

    spawnSparks(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = U.randRange(80, 210);
        this.particles.push(E.createParticle({
          x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
          size: 3, endSize: 0.8, color, life: U.randRange(0.12, 0.24), kind: 'spark',
        }));
      }
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    MG.game = new Game();
  });
})(window.MG);
