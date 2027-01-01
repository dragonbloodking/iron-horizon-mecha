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

      this.mode = 'title'; // title, playing, levelup, shop, pause, gameover
      this.selectedChassis = 'vanguard';
      this.world = new World(Math.floor(Math.random() * 900000) + 100000);
      this.player = E.createPlayer(this.selectedChassis);

      this.camera = { x: 0, y: 0, zoom: 1, shake: 0 };
      this.enemies = [];
      this.turrets = [];
      this.projectiles = [];
      this.mortars = [];
      this.slashes = [];
      this.particles = [];
      this.rings = [];
      this.beams = [];
      this.texts = [];
      this.pickups = [];
      this.spawnQueue = [];

      this.wave = 1;
      this.waveDuration = 20;
      this.waveTimer = 20;
      this.spawnAcc = 0;
      this.visualTime = 0;
      this.hurtVignette = 0;
      this.kills = 0;
      this.totalDamage = 0;
      this.activeBoss = null;
      this.endlessMode = false;

      // 升级与商店状态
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
      // 统一舒适视野缩放（手机和电脑都能一眼看清周围弹幕与竞技场边界）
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
      });

      window.addEventListener('keyup', (e) => this.input.keys.delete(e.code));
      window.addEventListener('contextmenu', (e) => e.preventDefault());
      window.addEventListener('blur', () => this.input.keys.clear());
    }

    selectChassis(id) {
      this.selectedChassis = id;
      if (this.mode === 'title') {
        this.player = E.createPlayer(id);
      }
    }

    startNewRun() {
      this.world = new World(Math.floor(Math.random() * 900000) + 100000);
      this.player = E.createPlayer(this.selectedChassis);
      this.wave = 1;
      this.kills = 0;
      this.totalDamage = 0;
      this.endlessMode = false;
      this.shopOffers = [];
      this.beginWave(1);
    }

    returnToTitle() {
      this.mode = 'title';
      this.player = E.createPlayer(this.selectedChassis);
      this.enemies = [];
      this.projectiles = [];
      this.pickups = [];
      this.turrets = [];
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

      // 每波开局满状态归位场地正中心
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
      this.slashes = [];
      this.particles = [];
      this.rings = [];
      this.beams = [];
      this.texts = [];
      this.pickups = [];
      this.spawnQueue = [];
      this.activeBoss = null;

      this.waveDuration = Math.min(60, 18 + this.wave * 3);
      this.waveTimer = this.waveDuration;
      this.spawnAcc = 0.8;

      // 自动部署友方工程哨戒机炮塔（工程机甲 + 工程机械臂 + 哨戒蓝图）
      this.turrets = [];
      let turretCount = p.chassis.bonusTurrets || 0;
      for (const w of p.weapons) {
        if (C.WEAPONS[w.id] && C.WEAPONS[w.id].spawnsTurret) turretCount += 1;
      }
      if (p.itemMap['turret_kit']) turretCount += p.itemMap['turret_kit'].count;

      for (let i = 0; i < turretCount; i++) {
        const a = (i / Math.max(1, turretCount)) * Math.PI * 2 + 0.4;
        const dist = 135 + (i % 2) * 55;
        const tx = U.clamp(Math.cos(a) * dist, -this.world.halfW + 90, this.world.halfW - 90);
        const ty = U.clamp(Math.sin(a) * dist, -this.world.halfH + 90, this.world.halfH - 90);
        this.turrets.push(E.createFriendlyTurret(tx, ty, p));
      }

      // 精英或终极领主波次（5 / 10 / 15 / 20 及无尽每 5 波）
      if (this.wave % 5 === 0) {
        const isFinal = this.wave >= 20 && this.wave % 10 === 0;
        this.queueSpawn(isFinal ? 'boss' : 'elite', 0, -this.world.halfH + 140, 1.35, false);
        Audio.bossAlert();
      }

      this.mode = 'playing';
      UI.setMode('playing');
      if (MG.Touch) MG.Touch.updateVisibility();
      Audio.setBiomeMood(this.world.biome.id);
      UI.showToast(`第 ${this.wave} 波 · ${this.world.biome.name}`, 1.8);
    }

    onWaveCleared() {
      const p = this.player;
      // 清空残余敌军与敌弹
      for (const e of this.enemies) {
        this.rings.push(E.createRing(e.x, e.y, e.radius * 1.8, '#ffffff', 0.25, 2));
      }
      this.enemies = [];
      this.spawnQueue = [];
      this.projectiles = [];
      this.mortars = [];
      this.activeBoss = null;

      // 未拾取的合金自动存入储蓄袋（下一波杀怪双倍爆出！）
      let bagged = 0;
      for (const pk of this.pickups) {
        if (pk.kind === 'coin') bagged += pk.value;
      }
      p.baggedCoins += bagged;
      this.pickups = [];

      // 第 20 波通关判定（非无尽模式下弹出通关面板，可选择继续无尽模式）
      if (this.wave === C.MAX_WAVES && !this.endlessMode) {
        Audio.relayCapture();
        this.mode = 'gameover';
        if (MG.Touch) MG.Touch.updateVisibility();
        UI.showGameOver(true);
        return;
      }

      // 结算【收获】属性收益并复利增长（《土豆兄弟》标志性经济滚雪球机制）
      this.lastHarvestGain = 0;
      const harv = Math.round(p.stats.harvest || 0);
      if (harv > 0) {
        p.coins += harv;
        this.grantXp(harv);
        this.lastHarvestGain = harv;
        if (this.wave < 20) {
          const extraRate = p.itemMap['extractor'] ? 0.05 * p.itemMap['extractor'].count : 0;
          p.baseStats.harvest = Math.round((p.baseStats.harvest || 0) + Math.max(1, harv * (0.05 + extraRate)));
        }
      }
      E.recalcStats(p);
      Audio.relayCapture();

      // 先结算本波积攒的升级，再进军械商店
      this.advancePostWaveFlow();
    }

    continueEndless() {
      this.endlessMode = true;
      this.advancePostWaveFlow();
    }

    advancePostWaveFlow() {
      const p = this.player;
      if (p.pendingLevelUps > 0) {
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
      // 仅保留已锁定商品，其余全部重刷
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
        if (!E.canEquipOrMergeWeapon(p, of.itemId, of.tier)) {
          return;
        }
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
      const p = this.player;
      p.xp += amount;
      while (p.xp >= p.xpNext) {
        p.xp -= p.xpNext;
        p.level += 1;
        p.maxHp += 1;
        p.baseStats.maxHp += 1;
        p.hp = Math.min(p.maxHp, p.hp + 1);
        p.pendingLevelUps += 1;
        p.xpNext = Math.round(16 + p.level * 11 + Math.pow(p.level, 1.55) * 2.2);
        Audio.levelUp();
        this.texts.push(E.createText(p.x, p.y - 34, '升级!', '#ffd166', 18));
      }
    }

    // ================= 主循环 =================
    loop(now) {
      // 实时检测画布真实 CSS 尺寸变化（彻底防止手机旋转瞬间只渲染左半屏）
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

      // 贪婪反应炉实时刷新伤害
      if (this.player.itemMap['greed_furnace']) E.recalcStats(this.player);

      this.waveTimer -= dt;
      if (this.waveTimer <= 0) {
        this.waveTimer = 0;
        this.onWaveCleared();
        return;
      }

      for (const pr of this.world.props) {
        if (pr.hitFlash > 0) pr.hitFlash = Math.max(0, pr.hitFlash - dt);
      }

      this.updatePlayer(dt);
      this.updateOrbitWeapons(dt);
      this.updateTurrets(dt);
      this.updateWaveSpawner(dt);
      this.updateSpawnQueue(dt);
      this.updateEnemies(dt);
      this.updateProjectiles(dt);
      this.updateMortars(dt);
      this.updatePickups(dt);
      this.updateEffects(dt);

      // 镜头严格锁定机甲为画面正中心！（彻底解决手机上机甲偏左不在中心的问题）
      this.camera.x = this.player.x;
      this.camera.y = this.player.y;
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
      p.invuln = Math.max(0, p.invuln - dt);
      p.hitFlash = Math.max(0, p.hitFlash - dt);
      p.lifeStealCd = Math.max(0, p.lifeStealCd - dt);
      p.squash = U.lerp(p.squash || 1, 1, Math.min(1, dt * 14));
      p.hpGhost = U.lerp(p.hpGhost, p.hp, Math.min(1, dt * 4.5));

      // 生命再生（支持正负再生，《土豆兄弟》标准规则）
      const regen = p.stats.hpRegen || 0;
      if (regen > 0 && p.hp < p.maxHp) {
        const rate = 0.2 + regen * 0.22; // 每秒回复点数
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
      const spdPct = Math.max(-50, (p.stats.speed || 0) + (p.overdriveTimer > 0 ? 25 : 0));
      const moveSpeed = ch.baseSpeed * (1 + spdPct / 100);

      if (p.dashTimer > 0) {
        p.dashTimer -= dt;
        p.vx = p.dashDirX * ch.dashSpeed;
        p.vy = p.dashDirY * ch.dashSpeed;
        if (Math.random() < 0.75) {
          p.afterimages.push({ x: p.x, y: p.y, angle: p.torsoAngle, alpha: 0.9 });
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

      // 机体正面朝向最近敌人（无敌人时朝移动方向）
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
      p.invuln = p.chassis.dashDuration + 0.16;
      p.dashRecharge = p.dashCd;
      p.squash = 1.28;
      Audio.dash();
      this.rings.push(E.createRing(p.x, p.y, 46, p.chassis.glow, 0.24, 3));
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
            this.damageEnemy(e, dmg, false, '#6bf0ff', null);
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

    // ================= 6 槽浮游挂点武器自动索敌与击发 =================
    updateOrbitWeapons(dt) {
      const p = this.player;
      const count = p.weapons.length;
      if (count === 0) return;
      const orbitR = p.radius + 27;

      for (let i = 0; i < count; i++) {
        const w = p.weapons[i];
        const ws = E.computeWeaponStats(p, w);
        const def = ws.def;
        w.recoil = Math.max(0, (w.recoil || 0) - dt * 34);
        w.cd -= dt;

        const slotAng = -Math.PI * 0.5 + (i / count) * Math.PI * 2 + Math.sin(this.visualTime * 1.3 + i) * 0.06;
        const wx = p.x + Math.cos(slotAng) * orbitR;
        const wy = p.y + Math.sin(slotAng) * orbitR;

        // 搜寻射程内最近敌人（或可破坏补给木箱）
        let target = null;
        let bestD = ws.range;
        for (const e of this.enemies) {
          const d = U.dist(wx, wy, e.x, e.y);
          if (d < bestD) { bestD = d; target = e; }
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
        w.recoil = def.id === 'nuke' || def.id === 'railgun' ? 9 : 5.5;

        const isCrit = Math.random() < ws.critChance;
        const hitDmg = Math.max(1, Math.round(ws.finalDmg * (isCrit ? ws.critMult : 1)));

        if (def.melee) {
          this.slashes.push(E.createSlash(wx, wy, w.angle, ws.range * 0.72, def.color, 0.16));
          Audio.shoot('pulse');
          for (const e of this.enemies.slice()) {
            const d = U.dist(wx, wy, e.x, e.y);
            if (d <= ws.range * 0.78 + e.radius) {
              const diff = Math.abs(U.angleDiff(w.angle, Math.atan2(e.y - wy, e.x - wx)));
              if (diff <= 1.15 || w.id === 'saw') {
                this.damageEnemy(e, hitDmg, isCrit, def.color, w, ws.knockback, ws.lifeStealPct);
              }
            }
          }
          for (const pr of this.world.props.slice()) {
            if (U.dist(wx, wy, pr.x, pr.y) <= ws.range * 0.75 + pr.r) {
              this.damageProp(pr, hitDmg);
            }
          }
        } else if (w.id === 'tesla') {
          this.beams.push(E.createBeam(wx, wy, target.x, target.y, '#c4b5fd', 5, 0.15));
          if (target.hp !== undefined && target.type) {
            this.damageEnemy(target, hitDmg, isCrit, '#c4b5fd', w, ws.knockback, ws.lifeStealPct);
            this.triggerArc(target, Math.round(hitDmg * 0.65), (def.jumps || 3) + w.tier, w);
          } else {
            this.damageProp(target, hitDmg);
          }
          Audio.shoot('pulse');
        } else if (def.beam) {
          const x2 = wx + Math.cos(w.angle) * ws.range;
          const y2 = wy + Math.sin(w.angle) * ws.range;
          this.beams.push(E.createBeam(wx, wy, x2, y2, def.color, 8 + w.tier * 2, 0.2));
          Audio.railgun();
          const dirX = Math.cos(w.angle);
          const dirY = Math.sin(w.angle);
          for (const e of this.enemies.slice()) {
            const vx = e.x - wx;
            const vy = e.y - wy;
            const proj = vx * dirX + vy * dirY;
            if (proj > 0 && proj < ws.range && Math.abs(vx * dirY - vy * dirX) <= e.radius + 11) {
              this.damageEnemy(e, hitDmg, isCrit, def.color, w, ws.knockback, ws.lifeStealPct);
            }
          }
        } else if (def.mortar) {
          this.mortars.push(E.createMortar(wx, wy, target.x, target.y, ws.splash, hitDmg, true, def.color, 0.75, w));
          Audio.shoot('flak');
        } else if (w.id === 'missile' || w.id === 'nuke') {
          this.projectiles.push(E.createProjectile({
            x: wx, y: wy,
            vx: Math.cos(w.angle) * def.speed,
            vy: Math.sin(w.angle) * def.speed,
            radius: w.id === 'nuke' ? 7.5 : 5.5,
            damage: hitDmg,
            fromPlayer: true,
            kind: w.id,
            color: def.color,
            life: 1.9,
            splash: ws.splash,
            knockback: ws.knockback,
            lifeStealPct: ws.lifeStealPct,
            homing: w.id === 'nuke' ? 4.5 : 7.5,
            targetId: target.id || null,
            isCrit,
            weaponRef: w,
          }));
          Audio.missile();
        } else {
          const pellets = ws.pellets;
          for (let k = 0; k < pellets; k++) {
            const fan = pellets > 1
              ? ((k / (pellets - 1)) - 0.5) * (def.spread || 0.25) * 2
              : (Math.random() - 0.5) * (def.spread || 0.05);
            const a = w.angle + fan;
            this.projectiles.push(E.createProjectile({
              x: wx + Math.cos(a) * 10,
              y: wy + Math.sin(a) * 10,
              vx: Math.cos(a) * def.speed,
              vy: Math.sin(a) * def.speed,
              radius: w.id === 'flak' || w.id === 'flamer' ? 5 : 4.2,
              damage: hitDmg,
              fromPlayer: true,
              kind: w.id,
              color: def.color,
              life: ws.range / def.speed,
              pierce: ws.pierce,
              bounce: ws.bounce,
              knockback: ws.knockback,
              lifeStealPct: ws.lifeStealPct,
              isCrit,
              weaponRef: w,
              extraCoinChance: def.extraCoinChance || 0,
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
          tr.recoil = 4.5;
          this.projectiles.push(E.createProjectile({
            x: tr.x + Math.cos(tr.angle) * 14,
            y: tr.y + Math.sin(tr.angle) * 14,
            vx: Math.cos(tr.angle) * 860,
            vy: Math.sin(tr.angle) * 860,
            radius: 3.8,
            damage: tr.damage,
            fromPlayer: true,
            kind: 'turret_shot',
            color: '#a3e635',
            life: tr.range / 860,
          }));
          if (oc) {
            this.triggerArc(tgt, Math.round(tr.damage * 0.7), 2, null);
          }
          Audio.shoot('autocannon');
        }
      }
    }

    // ================= 波次红 × 刷怪导演 =================
    updateWaveSpawner(dt) {
      if (this.waveTimer < 1.3) return; // 最后 1.3s 停止新出红 ×，让场上节奏干净收尾
      this.spawnAcc -= dt;
      if (this.spawnAcc > 0) return;

      const maxOnField = Math.min(54, 14 + this.wave * 3);
      if (this.enemies.length + this.spawnQueue.length >= maxOnField) {
        this.spawnAcc = 0.4;
        return;
      }

      const interval = Math.max(0.45, 1.55 - this.wave * 0.055);
      this.spawnAcc = interval;
      const batch = 2 + Math.floor(this.wave * 0.35);

      const avail = Object.values(C.ENEMIES).filter((e) => e.weight > 0 && this.wave >= e.minWave);
      let totalW = 0;
      avail.forEach((e) => { totalW += e.weight; });

      const curseChance = U.clamp((this.player.stats.curse || 0) * 0.008, 0, 0.45);

      for (let i = 0; i < batch; i++) {
        let r = Math.random() * totalW;
        let pick = avail[0].id;
        for (const e of avail) {
          r -= e.weight;
          if (r <= 0) { pick = e.id; break; }
        }
        // 在有限竞技场内且与玩家保持合理距离生成红 ×
        for (let tries = 0; tries < 8; tries++) {
          const sx = (Math.random() - 0.5) * (this.world.w - 130);
          const sy = (Math.random() - 0.5) * (this.world.h - 130);
          if (U.dist(sx, sy, this.player.x, this.player.y) < 175) continue;
          if (this.world.isPointBlocked(sx, sy, 30)) continue;
          this.queueSpawn(pick, sx, sy, 1.0, Math.random() < curseChance);
          break;
        }
      }
    }

    queueSpawn(type, x, y, delay = 1.0, cursed = false) {
      this.spawnQueue.push({ type, x, y, t: 0, delay, cursed });
    }

    updateSpawnQueue(dt) {
      for (let i = this.spawnQueue.length - 1; i >= 0; i--) {
        const sq = this.spawnQueue[i];
        sq.t += dt;
        if (sq.t >= sq.delay) {
          const e = E.createEnemy(sq.type, sq.x, sq.y, this.wave, sq.cursed);
          this.enemies.push(e);
          if (sq.type === 'boss' || sq.type === 'elite') this.activeBoss = e;
          this.rings.push(E.createRing(sq.x, sq.y, e.radius * 1.9, sq.cursed ? '#c084fc' : '#ff5c5c', 0.22, 3));
          this.spawnQueue.splice(i, 1);
        }
      }
    }

    // ================= 敌人 AI =================
    updateEnemies(dt) {
      const p = this.player;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const dx = p.x - e.x;
        const dy = p.y - e.y;
        const dist = Math.hypot(dx, dy) || 1;

        e.hitFlash = Math.max(0, e.hitFlash - dt);
        e.slowTimer = Math.max(0, e.slowTimer - dt);
        if (e.stunTimer > 0) {
          e.stunTimer -= dt;
          continue;
        }

        const slow = e.slowTimer > 0 ? 0.45 : 1;
        const toPlayer = Math.atan2(dy, dx);
        e.angle = U.lerpAngle(e.angle, toPlayer, Math.min(1, dt * 8));

        if (e.type === 'swarmer') {
          e.vx = (dx / dist) * e.speed * slow;
          e.vy = (dy / dist) * e.speed * slow;
        } else if (e.type === 'beetle') {
          e.vx = (dx / dist) * e.speed * slow;
          e.vy = (dy / dist) * e.speed * slow;
          if (dist <= e.radius + p.radius + 10) {
            this.triggerExplosion(e.x, e.y, e.splash, e.damage, false, '#ff8833', false);
            this.enemies.splice(i, 1);
            continue;
          }
        } else if (e.type === 'charger') {
          if (e.charging > 0) {
            e.charging -= dt;
            e.vx = e.chargeVx;
            e.vy = e.chargeVy;
          } else {
            e.vx = (dx / dist) * e.speed * 0.7 * slow;
            e.vy = (dy / dist) * e.speed * 0.7 * slow;
            e.chargeTimer -= dt * slow;
            if (e.chargeTimer <= 0 && dist < 380) {
              e.chargeTimer = 3.2;
              e.charging = 0.48;
              e.chargeVx = (dx / dist) * 430;
              e.chargeVy = (dy / dist) * 430;
              this.rings.push(E.createRing(e.x, e.y, 44, '#d8b4fe', 0.2, 3));
            }
          }
        } else if (e.type === 'lancer') {
          if (e.aimTimer > 0) {
            e.vx = 0; e.vy = 0;
            e.aimTimer -= dt;
            e.aimDist = this.world.raycastRock(e.x, e.y, e.aimAngle, 580);
            if (e.aimTimer <= 0) {
              const len = e.aimDist;
              const x2 = e.x + Math.cos(e.aimAngle) * len;
              const y2 = e.y + Math.sin(e.aimAngle) * len;
              this.beams.push(E.createBeam(e.x, e.y, x2, y2, '#ff4d6d', 7, 0.2));
              Audio.railgun();
              const dirX = Math.cos(e.aimAngle);
              const dirY = Math.sin(e.aimAngle);
              const vx = p.x - e.x;
              const vy = p.y - e.y;
              const proj = vx * dirX + vy * dirY;
              if (proj > 0 && proj < len && Math.abs(vx * dirY - vy * dirX) <= p.radius + 6) {
                this.damagePlayer(e.damage, true);
              }
              e.fireTimer = e.fireCd;
            }
          } else {
            const mv = dist > 380 ? 1 : dist < 210 ? -0.6 : 0;
            e.vx = (dx / dist) * e.speed * mv * slow;
            e.vy = (dy / dist) * e.speed * mv * slow;
            e.fireTimer -= dt * slow;
            if (e.fireTimer <= 0 && dist < e.range) {
              e.aimTimer = 1.05;
              e.aimAngle = toPlayer;
              e.aimDist = this.world.raycastRock(e.x, e.y, e.aimAngle, 580);
            }
          }
        } else if (e.type === 'boss' || e.type === 'elite') {
          this.updateBossBehavior(e, dt, dx, dy, dist, slow);
        } else {
          // 远程游走无人机/突击轻甲/重装泰坦
          const wantD = e.type === 'drone' ? 210 : 250;
          const rad = dist > wantD + 40 ? 0.9 : dist < wantD - 45 ? -0.6 : 0;
          e.vx = ((dx / dist) * rad + (-dy / dist) * e.strafeDir * 0.55) * e.speed * slow;
          e.vy = ((dy / dist) * rad + (dx / dist) * e.strafeDir * 0.55) * e.speed * slow;
          e.fireTimer -= dt * slow;
          if (e.fireTimer <= 0 && dist < e.range) {
            e.fireTimer = e.fireCd;
            const shots = e.type === 'goliath' ? 3 : 1;
            for (let s = 0; s < shots; s++) {
              const a = toPlayer + (s - (shots - 1) * 0.5) * 0.16;
              this.projectiles.push(E.createProjectile({
                x: e.x + Math.cos(a) * e.radius,
                y: e.y + Math.sin(a) * e.radius,
                vx: Math.cos(a) * 340,
                vy: Math.sin(a) * 340,
                radius: 5.5, damage: e.damage, fromPlayer: false, kind: 'enemy', color: '#ff4757', life: 2.0,
              }));
            }
            Audio.enemyShoot(e.type === 'goliath');
          }
        }

        e.x += e.vx * dt;
        e.y += e.vy * dt;
        this.world.resolveObstacles(e);

        // 碰撞伤害玩家
        if (U.dist(e.x, e.y, p.x, p.y) <= e.radius + p.radius - 2) {
          this.damagePlayer(e.damage, true);
        }

        // 敌群轻微推离防完全重叠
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

    updateBossBehavior(e, dt, dx, dy, dist, slow) {
      const p = this.player;
      const toPlayer = Math.atan2(dy, dx);
      e.vx = (dx / dist) * e.speed * (dist > 220 ? 1 : 0.35) * slow;
      e.vy = (dy / dist) * e.speed * (dist > 220 ? 1 : 0.35) * slow;

      if (e.sweepWindup > 0) {
        e.sweepWindup -= dt;
        e.vx *= 0.2; e.vy *= 0.2;
        if (e.sweepWindup <= 0) {
          e.sweepActive = true;
          e.bossTimer = 1.4;
          Audio.railgun();
        }
        return;
      }
      if (e.sweepActive) {
        e.sweepAngle += 0.95 * dt;
        const x2 = e.x + Math.cos(e.sweepAngle) * 680;
        const y2 = e.y + Math.sin(e.sweepAngle) * 680;
        this.beams.push(E.createBeam(e.x, e.y, x2, y2, '#ff4757', 13, 0.08));
        const dirX = Math.cos(e.sweepAngle);
        const dirY = Math.sin(e.sweepAngle);
        const vx = p.x - e.x;
        const vy = p.y - e.y;
        const proj = vx * dirX + vy * dirY;
        if (proj > 0 && proj < 680 && Math.abs(vx * dirY - vy * dirX) <= p.radius + 9) {
          this.damagePlayer(e.damage, true);
        }
        e.bossTimer -= dt;
        if (e.bossTimer <= 0) {
          e.sweepActive = false;
          e.bossTimer = 1.7;
        }
        return;
      }

      e.bossTimer -= dt * slow;
      if (e.bossTimer <= 0) {
        e.bossPhase = (e.bossPhase + 1) % 3;
        if (e.bossPhase === 0) {
          const cnt = e.type === 'boss' ? 10 : 7;
          for (let k = 0; k < cnt; k++) {
            const a = toPlayer + (k - (cnt - 1) * 0.5) * 0.18;
            this.projectiles.push(E.createProjectile({
              x: e.x + Math.cos(a) * e.radius,
              y: e.y + Math.sin(a) * e.radius,
              vx: Math.cos(a) * 340, vy: Math.sin(a) * 340,
              radius: 6.5, damage: e.damage, fromPlayer: false, kind: 'enemy', color: '#ff4757', life: 2.2,
            }));
          }
          Audio.enemyShoot(true);
          e.bossTimer = 2.0;
        } else if (e.bossPhase === 1) {
          const cnt = e.type === 'boss' ? 3 : 2;
          for (let k = 0; k < cnt; k++) {
            this.mortars.push(E.createMortar(
              e.x, e.y,
              U.clamp(p.x + (Math.random() - 0.5) * 180, -this.world.halfW + 60, this.world.halfW - 60),
              U.clamp(p.y + (Math.random() - 0.5) * 180, -this.world.halfH + 60, this.world.halfH - 60),
              85, e.damage * 1.25, false, '#ff4757', 1.15
            ));
          }
          e.bossTimer = 2.2;
        } else {
          e.sweepWindup = 0.85;
          e.sweepAngle = toPlayer - 0.65;
          Audio.bossAlert();
        }
      }
    }

    // ================= 投射物（含贯通、跳弹反弹、爆炸、生命窃取） =================
    updateProjectiles(dt) {
      const p = this.player;
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        pr.life -= dt;
        if (pr.life <= 0) {
          if (pr.splash > 0) this.triggerExplosion(pr.x, pr.y, pr.splash, pr.damage, pr.fromPlayer, pr.color, pr.kind === 'nuke', null, pr.weaponRef);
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

        // 碰边界墙或岩柱
        if (this.world.isPointBlocked(pr.x, pr.y, pr.radius)) {
          if (pr.splash > 0) {
            this.triggerExplosion(pr.x, pr.y, pr.splash, pr.damage, pr.fromPlayer, pr.color, pr.kind === 'nuke', null, pr.weaponRef);
          } else {
            this.spawnSparks(pr.x, pr.y, pr.color, 3);
          }
          this.projectiles.splice(i, 1);
          continue;
        }

        // 碰战场互动物
        let hitProp = false;
        for (const prop of this.world.props.slice()) {
          if (U.distSq(pr.x, pr.y, prop.x, prop.y) <= (prop.r + pr.radius) * (prop.r + pr.radius)) {
            this.damageProp(prop, pr.damage);
            hitProp = true;
            break;
          }
        }
        if (hitProp) {
          if (pr.splash > 0) this.triggerExplosion(pr.x, pr.y, pr.splash, pr.damage, pr.fromPlayer, pr.color, pr.kind === 'nuke', null, pr.weaponRef);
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
                this.triggerExplosion(pr.x, pr.y, pr.splash, pr.damage, true, pr.color, pr.kind === 'nuke', null, pr.weaponRef);
                consumed = true;
                break;
              }

              this.damageEnemy(e, pr.damage, pr.isCrit, '#ffffff', pr.weaponRef, pr.knockback, pr.lifeStealPct, pr.extraCoinChance, pr.kind === 'turret_shot');

              // 道具【过载电弧电容】触发
              if (p.itemMap['tesla_cap'] && Math.random() < 0.25) {
                const arcDmg = Math.round((15 + (p.stats.elemDmg || 0) * 1.2) * Math.max(0.2, 1 + (p.stats.dmgPct || 0) / 100));
                const dealt = this.triggerArc(e, arcDmg, 1 + p.itemMap['tesla_cap'].count, null);
                p.itemMap['tesla_cap'].trackedVal += dealt;
              }

              // 优先判断跳弹反弹（bounce），再判断贯通（pierce）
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
          this.mortars.splice(i, 1);
        }
      }
    }

    triggerArc(originEnemy, dmg, jumps, weaponRef) {
      let cur = originEnemy;
      let totalDealt = 0;
      const visited = new Set([originEnemy.id]);
      for (let j = 0; j < jumps; j++) {
        let next = null;
        let bestD = 190;
        for (const e of this.enemies) {
          if (visited.has(e.id)) continue;
          const d = U.dist(cur.x, cur.y, e.x, e.y);
          if (d < bestD) { bestD = d; next = e; }
        }
        if (!next) break;
        visited.add(next.id);
        this.beams.push(E.createBeam(cur.x, cur.y, next.x, next.y, '#c4b5fd', 4.5, 0.14));
        totalDealt += this.damageEnemy(next, dmg, false, '#c4b5fd', weaponRef);
        cur = next;
      }
      return totalDealt;
    }

    triggerExplosion(x, y, radius, damage, fromPlayer, color = '#ff8833', big = false, excludeId = null, weaponRef = null) {
      Audio.explosion(big ? 1.35 : 0.85, 0.85);
      this.camera.shake = Math.max(this.camera.shake, big ? 7.5 : 3.5);
      this.world.stampScorch(x, y, radius * 0.58, big ? 0.45 : 0.28);
      this.rings.push(E.createRing(x, y, radius, color, big ? 0.38 : 0.26, big ? 5.5 : 3.5));

      const cnt = big ? 16 : 8;
      for (let i = 0; i < cnt; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = U.randRange(60, radius * 3);
        this.particles.push(E.createParticle({
          x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
          size: U.randRange(5, big ? 12 : 8), endSize: 1,
          color: i % 3 === 0 ? '#fff5c0' : color, life: U.randRange(0.22, 0.45),
        }));
      }

      let dealtSum = 0;
      if (damage > 0) {
        if (fromPlayer) {
          for (const e of this.enemies.slice()) {
            if (e.id === excludeId) continue;
            if (U.dist(x, y, e.x, e.y) <= radius + e.radius) {
              dealtSum += this.damageEnemy(e, damage, false, '#ffcc80', weaponRef, 14);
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
        this.triggerExplosion(prop.x, prop.y, 125, 45 + this.wave * 8, true, '#ff6b35', true);
      } else if (prop.kind === 'cryo') {
        Audio.cryo();
        this.rings.push(E.createRing(prop.x, prop.y, 155, '#6bf0ff', 0.42, 5));
        for (const e of this.enemies) {
          if (U.dist(prop.x, prop.y, e.x, e.y) <= 155 + e.radius) {
            e.slowTimer = 4.0;
            e.stunTimer = Math.max(e.stunTimer, 0.9);
          }
        }
      } else {
        // 补给箱爆出修复晶石与合金
        Audio.pickup();
        this.pickups.push(E.createPickup('repair', prop.x - 8, prop.y, 8));
        this.pickups.push(E.createPickup('coin', prop.x + 10, prop.y, 3));
      }
    }

    damageEnemy(e, rawDmg, isCrit = false, color = '#ffffff', weaponRef = null, knockback = 0, lifeStealPct = 0, extraCoinChance = 0, fromTurret = false) {
      if (e.hp <= 0) return 0;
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

      // 生命窃取判定（最高每 0.1s 触发 1 点回复）
      const p = this.player;
      if (lifeStealPct > 0 && p.lifeStealCd <= 0 && p.hp < p.maxHp) {
        if (Math.random() * 100 < lifeStealPct) {
          p.hp = Math.min(p.maxHp, p.hp + 1);
          p.lifeStealCd = 0.1;
        }
      }

      // 击退（对 Boss 衰减）
      if (knockback > 0) {
        const kbMult = e.type === 'boss' || e.type === 'elite' ? 0.15 : e.type === 'goliath' ? 0.45 : 1;
        const ka = Math.atan2(e.y - p.y, e.x - p.x);
        e.x += Math.cos(ka) * knockback * 0.75 * kbMult;
        e.y += Math.sin(ka) * knockback * 0.75 * kbMult;
      }

      Audio.hitArmor();
      this.spawnSparks(e.x, e.y, isCrit ? '#ffd166' : color, isCrit ? 5 : 2);
      if (this.texts.length < 44) {
        this.texts.push(E.createText(
          e.x + U.randRange(-10, 10),
          e.y - e.radius - 6,
          isCrit ? `${dmg}!` : String(dmg),
          isCrit ? '#ffd166' : color,
          isCrit ? 17 : 13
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

      // 掉落荧光绿合金（若储蓄袋有存货，消耗 1 储蓄额将本枚变为双倍合金！）
      const p = this.player;
      let coinDrops = e.coins + (extraCoinChance > 0 && Math.random() < extraCoinChance ? 1 : 0);
      const pieces = Math.min(8, coinDrops);
      const perVal = Math.max(1, Math.floor(coinDrops / pieces));

      for (let k = 0; k < pieces; k++) {
        let val = perVal;
        let fromBag = false;
        if (p.baggedCoins > 0) {
          p.baggedCoins -= 1;
          val += 1;
          fromBag = true;
        }
        this.pickups.push(E.createPickup('coin', e.x, e.y, val, fromBag));
      }

      // 幸运影响修复晶石掉落率
      const luck = Math.max(0, p.stats.luck || 0);
      const healChance = U.clamp(0.035 + luck * 0.0018, 0.02, 0.25);
      if (isBig || Math.random() < healChance) {
        this.pickups.push(E.createPickup('repair', e.x, e.y, isBig ? 12 : 5));
      }

      // 精英/领主击败直接奖励大量合金并立即完成当波（或继续狂欢）
      if (e.type === 'boss') {
        this.waveTimer = Math.min(this.waveTimer, 1.2);
      }
    }

    // 玩家受击（含 60% 上限闪避判定 + 护甲非线性减伤 + 反伤爆破甲触发）
    damagePlayer(rawDmg, useInvuln = true) {
      const p = this.player;
      if (this.mode !== 'playing') return;
      if (useInvuln && p.invuln > 0) return;

      if (p.aegisTimer > 0) {
        Audio.hitShield();
        p.invuln = 0.25;
        return;
      }

      // 闪避判定（上限 60%）
      const dodgePct = U.clamp(p.stats.dodge || 0, 0, 60);
      if (dodgePct > 0 && Math.random() * 100 < dodgePct) {
        p.invuln = 0.32;
        this.texts.push(E.createText(p.x, p.y - 26, '闪避!', '#7bed9f', 15));
        this.procThorns();
        return;
      }

      // 护甲减伤公式：armor >= 0 -> 15/(15+armor)；负护甲增伤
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
      const dealt = this.triggerExplosion(p.x, p.y, 145, dmg, true, '#fb923c', false);
      entry.trackedVal += dealt;
    }

    updatePickups(dt) {
      const p = this.player;
      const magnet = 125 * Math.max(0.4, 1 + (p.stats.pickupRange || 0) / 100);

      for (let i = this.pickups.length - 1; i >= 0; i--) {
        const pk = this.pickups[i];
        pk.vx *= Math.pow(0.06, dt);
        pk.vy *= Math.pow(0.06, dt);
        const d = U.dist(pk.x, pk.y, p.x, p.y);
        if (d < magnet) {
          const pull = (1 - d / magnet) * 700 + 220;
          pk.vx = ((p.x - pk.x) / (d || 1)) * pull;
          pk.vy = ((p.y - pk.y) / (d || 1)) * pull;
        }
        pk.x += pk.vx * dt;
        pk.y += pk.vy * dt;

        if (d <= p.radius + 16) {
          Audio.pickup();
          p.squash = 1.1;
          if (pk.kind === 'repair') {
            p.hp = Math.min(p.maxHp, p.hp + pk.value);
            this.texts.push(E.createText(p.x, p.y - 24, `+${pk.value}`, '#4ee46e', 15));
            // 道具【反应堆辣酱】触发！（1:1 致敬用户截图3）
            const sauce = p.itemMap['hot_sauce'];
            if (sauce && Math.random() < Math.min(0.95, 0.55 * sauce.count)) {
              const sDmg = Math.round((28 + p.maxHp * 1.8) * Math.max(0.2, 1 + (p.stats.dmgPct || 0) / 100));
              const dealt = this.triggerExplosion(p.x, p.y, 175, sDmg, true, '#ff5252', true);
              sauce.trackedVal += dealt;
            }
          } else {
            p.coins += pk.value;
            this.grantXp(pk.value);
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
