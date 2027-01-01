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

      this.mode = 'title'; // title, playing, levelup, pause, map, gameover
      this.selectedChassis = 'vanguard';
      this.world = new World(Math.floor(Math.random() * 899999) + 100000);
      this.player = E.createPlayer(this.selectedChassis);
      this.currentBiome = C.BIOMES.rustland;

      this.camera = { x: 0, y: 0, zoom: 1, shake: 0 };
      this.enemies = [];
      this.projectiles = [];
      this.mortars = [];
      this.particles = [];
      this.rings = [];
      this.beams = [];
      this.texts = [];
      this.pickups = [];
      this.orbitalStrikes = [];
      this.lockTargets = [];
      this.spawnQueue = [];

      this.elapsed = 0;
      this.visualTime = 0;
      this.hitstop = 0;
      this.hurtVignette = 0;
      this.kills = 0;
      this.bossesKilled = 0;
      this.relaysCaptured = 0;
      this.score = 0;
      this.maxDistMeters = 0;
      this.threatLevel = 1;
      this.activeBoss = null;
      this.capturingPoi = null;
      this.ambushTimer = 9;
      this.lastBiomeId = 'rustland';

      this.input = {
        keys: new Set(),
        mouseX: window.innerWidth * 0.6,
        mouseY: window.innerHeight * 0.45,
        mouseLeft: false,
        mouseRight: false,
      };

      this.lastFrame = performance.now();
      this.bindInputs();
      this.resize();
      UI.init(this);
      if (MG.Touch) MG.Touch.init(this);
      this.registerMobileHooks();
      UI.setMode('title');
      requestAnimationFrame((t) => this.loop(t));
    }

    registerMobileHooks() {
      // 注册离线 Service Worker（仅在 http/https 下生效，file:// 不报错）
      if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      }
      // Capacitor Android 物理返回键处理
      if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
        window.Capacitor.Plugins.App.addListener('backButton', () => {
          if (this.mode === 'map') this.toggleMap(false);
          else if (this.mode === 'playing') this.togglePause(true);
          else if (this.mode === 'pause') this.togglePause(false);
        });
      }
    }

    resize() {
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      // 优先取真实可视区域尺寸，防止 Android 挖孔屏/横屏切换产生左侧或底部黑边
      const vv = window.visualViewport;
      const w = Math.ceil(vv ? vv.width : window.innerWidth);
      const h = Math.ceil(vv ? vv.height : window.innerHeight);
      this.width = Math.max(320, w);
      this.height = Math.max(240, h);
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.camera.zoom = U.clamp(Math.min(this.width / 1280, this.height / 760) * 1.04, 0.72, 1.16);
    }

    bindInputs() {
      window.addEventListener('resize', () => this.resize());
      window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 180));
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', () => this.resize());
      }

      window.addEventListener('keydown', (e) => {
        const code = e.code;
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(code)) {
          if (document.activeElement.tagName !== 'INPUT') e.preventDefault();
        }
        if (document.activeElement.tagName === 'INPUT') return;

        Audio.init();
        this.input.keys.add(code);

        if (this.mode === 'levelup') {
          if (code === 'Digit1') this.pickUpgrade(0);
          else if (code === 'Digit2') this.pickUpgrade(1);
          else if (code === 'Digit3') this.pickUpgrade(2);
          return;
        }

        if (code === 'Escape' || code === 'KeyP') {
          if (this.mode === 'map') this.toggleMap(false);
          else if (this.mode === 'playing' || this.mode === 'pause') this.togglePause();
          return;
        }
        if (code === 'KeyM' || code === 'Tab') {
          if (this.mode === 'playing' || this.mode === 'map') this.toggleMap();
          return;
        }

        if (this.mode !== 'playing') return;

        if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
          this.tryDash();
        } else if (code === 'KeyQ') {
          this.trySkill();
        } else if (code === 'KeyE') {
          this.trySecondary();
        } else if (code === 'KeyR') {
          this.tryActiveVent();
        }
      });

      window.addEventListener('keyup', (e) => {
        this.input.keys.delete(e.code);
      });

      window.addEventListener('mousemove', (e) => {
        this.input.mouseX = e.clientX;
        this.input.mouseY = e.clientY;
      });

      this.canvas.addEventListener('mousedown', (e) => {
        Audio.init();
        if (e.button === 0) this.input.mouseLeft = true;
        if (e.button === 2) this.input.mouseRight = true;
      });

      window.addEventListener('mouseup', (e) => {
        if (e.button === 0) this.input.mouseLeft = false;
        if (e.button === 2) this.input.mouseRight = false;
      });

      window.addEventListener('contextmenu', (e) => e.preventDefault());

      window.addEventListener('blur', () => {
        this.input.keys.clear();
        this.input.mouseLeft = false;
        this.input.mouseRight = false;
      });
    }

    selectChassis(id) {
      this.selectedChassis = id;
      if (this.mode === 'title') {
        this.player = E.createPlayer(id);
      }
    }

    previewNewSeed(seedStr) {
      const seed = seedStr ? U.hashString(seedStr) : Math.floor(Math.random() * 899999) + 100000;
      this.world = new World(seed);
    }

    startNewRun(seedStr) {
      const seed = seedStr
        ? (/^\d+$/.test(seedStr) ? (parseInt(seedStr, 10) >>> 0) : U.hashString(seedStr))
        : (Math.floor(Math.random() * 899999) + 100000);

      this.world = new World(seed);
      this.player = E.createPlayer(this.selectedChassis);
      this.enemies = [];
      this.projectiles = [];
      this.mortars = [];
      this.particles = [];
      this.rings = [];
      this.beams = [];
      this.texts = [];
      this.pickups = [];
      this.orbitalStrikes = [];
      this.lockTargets = [];
      this.spawnQueue = [];
      this.elapsed = 0;
      this.hitstop = 0;
      this.hurtVignette = 0;
      this.kills = 0;
      this.bossesKilled = 0;
      this.relaysCaptured = 0;
      this.score = 0;
      this.maxDistMeters = 0;
      this.threatLevel = 1;
      this.activeBoss = null;
      this.capturingPoi = null;
      this.ambushTimer = 8;
      this.camera.x = 0;
      this.camera.y = 0;
      this.camera.shake = 0;
      this.currentBiome = this.world.getBiomeAt(0, 0);
      this.lastBiomeId = this.currentBiome.id;
      Audio.setBiomeMood(this.currentBiome.id);

      // 立即生成周围区块与初始巡逻队
      this.world.markDiscovered(0, 0, 1);
      this.world.getActiveChunks(0, 0, C.ACTIVE_CHUNK_RADIUS, this);
      this.mode = 'playing';
      UI.setMode('playing');
      if (MG.Touch) MG.Touch.updateVisibility();
      UI.showToast('部署完成！向四周探索中继塔、补给仓与领主信号', 3.4);
    }

    returnToTitle() {
      this.mode = 'title';
      this.player = E.createPlayer(this.selectedChassis);
      this.enemies = [];
      this.projectiles = [];
      this.mortars = [];
      this.pickups = [];
      UI.setMode('title');
      if (MG.Touch) MG.Touch.updateVisibility();
    }

    togglePause(force) {
      if (this.mode !== 'playing' && this.mode !== 'pause') return;
      const pause = force !== undefined ? force : this.mode === 'playing';
      this.mode = pause ? 'pause' : 'playing';
      this.input.mouseLeft = false;
      this.input.mouseRight = false;
      UI.setMode(this.mode);
      if (MG.Touch) MG.Touch.updateVisibility();
    }

    toggleMap(force) {
      if (this.mode !== 'playing' && this.mode !== 'map') return;
      const open = force !== undefined ? force : this.mode === 'playing';
      this.mode = open ? 'map' : 'playing';
      this.input.mouseLeft = false;
      this.input.mouseRight = false;
      UI.setMode(this.mode);
      if (MG.Touch) MG.Touch.updateVisibility();
    }

    pickUpgrade(idx) {
      const ch = UI.currentChoices[idx];
      if (!ch) return;
      if (ch.isWeapon) {
        const res = E.addOrMergeWeapon(this.player, ch.weaponId);
        UI.showToast(
          res.action === 'upgrade'
            ? `武器升阶：${res.name} ${C.TIER_LABELS[res.tier]}！`
            : `已挂载：${res.name}（${this.player.weapons.length}/${C.MAX_WEAPONS}）`,
          2.2
        );
        UI.refreshWeaponDock();
      } else {
        E.applyUpgrade(this.player, ch.id);
        UI.showToast(`已安装：${ch.name}`, 2.0);
      }
      UI.refreshUpgradesStrip();
      // 检查是否还有积压等级
      if (this.player.xp >= this.player.xpNext) {
        this.triggerLevelUp();
      } else {
        this.mode = 'playing';
        UI.setMode('playing');
        if (MG.Touch) MG.Touch.updateVisibility();
      }
    }

    triggerLevelUp() {
      this.player.xp -= this.player.xpNext;
      this.player.level += 1;
      this.player.xpNext = Math.round(75 * Math.pow(1.26, this.player.level - 1));
      // 升级奖励少量急救修复与护盾回充
      this.player.shield = Math.min(this.player.maxShield, this.player.shield + this.player.maxShield * 0.4);
      const choices = E.rollUpgrades(this.player, 3);
      Audio.levelUp();
      if (choices.length > 0) {
        this.mode = 'levelup';
        if (MG.Touch) MG.Touch.updateVisibility();
        UI.showLevelUp(choices);
      } else {
        // 所有模块已满，转化为全额修复 + 高额积分
        this.player.hull = this.player.maxHull;
        this.score += 400;
        UI.showToast('核心过载：装甲已完全修复！+400 积分');
      }
    }

    addXp(amount) {
      const p = this.player;
      const gain = Math.round(amount * p.stats.scrapMult);
      p.scrap += gain;
      p.xp += gain;
      if (p.xp >= p.xpNext && this.mode === 'playing') {
        this.triggerLevelUp();
      }
    }

    spawnEnemy(type, x, y, threat, bossMeta = null) {
      if (this.enemies.length >= 62 && type !== 'boss') return null;
      const e = E.createEnemy(type, x, y, threat, bossMeta);
      this.enemies.push(e);
      return e;
    }

    loop(now) {
      const rawDt = Math.min(0.05, (now - this.lastFrame) / 1000);
      this.lastFrame = now;
      this.visualTime += rawDt;

      if (this.mode === 'title') {
        // 标题背景实时巡航镜头 + 选甲卡片机库全息预览动画
        this.camera.x = Math.sin(this.visualTime * 0.1) * 140;
        this.camera.y = Math.cos(this.visualTime * 0.08) * 90;
        this.player.torsoAngle = this.visualTime * 0.35;
        this.currentBiome = this.world.getBiomeAt(this.camera.x, this.camera.y);
        UI.updateChassisPreviews(this.visualTime);
      } else if (this.mode === 'playing') {
        if (this.hitstop > 0) {
          this.hitstop -= rawDt;
        } else {
          this.update(rawDt);
        }
        UI.updateHud(rawDt);
      }

      R.render(this.ctx, this.width, this.height, this, this.mode === 'playing' || this.mode === 'title' ? rawDt : 0);
      requestAnimationFrame((t) => this.loop(t));
    }

    worldMouse() {
      const dx = (this.input.mouseX - this.width * 0.5) / this.camera.zoom;
      const dy = (this.input.mouseY - this.height * 0.5) / this.camera.zoom;
      return { x: this.camera.x + dx, y: this.camera.y + dy };
    }

    update(dt) {
      this.elapsed += dt;
      this.world.frameTick++;
      this.hurtVignette = Math.max(0, this.hurtVignette - dt * 1.8);
      this.camera.shake = Math.max(0, this.camera.shake - dt * 28);

      const p = this.player;
      const activeChunks = this.world.getActiveChunks(p.x, p.y, C.ACTIVE_CHUNK_RADIUS, this);
      this.world.markDiscovered(p.x, p.y, 1);

      // 生态群落检测与提示
      const biome = this.world.getBiomeAt(p.x, p.y);
      this.currentBiome = biome;
      if (biome.id !== this.lastBiomeId) {
        this.lastBiomeId = biome.id;
        Audio.setBiomeMood(biome.id);
        UI.showToast(`进入扇区：${biome.name}`, 2.6);
      }

      const distM = Math.hypot(p.x, p.y) / C.PX_PER_METER;
      if (distM > this.maxDistMeters) this.maxDistMeters = distM;
      this.threatLevel = this.world.getThreatLevel(p.x, p.y, this.elapsed, this.relaysCaptured);

      // 道具受击闪烁衰减
      for (const ch of activeChunks) {
        for (const pr of ch.props) {
          if (pr.hitFlash > 0) pr.hitFlash = Math.max(0, pr.hitFlash - dt);
        }
      }

      // 降落基地停机坪缓慢整备维修
      if (Math.hypot(p.x, p.y) < 115 && p.hull < p.maxHull) {
        p.hull = Math.min(p.maxHull, p.hull + 10 * dt);
        p.heat = Math.max(0, p.heat - 18 * dt);
        if (Math.random() < 0.08) {
          this.particles.push(E.createParticle({
            x: p.x + U.randRange(-24, 24),
            y: p.y + U.randRange(-24, 24),
            vx: 0, vy: -32,
            size: 3.5, endSize: 0.5,
            color: '#58d68d', glow: true, life: 0.45,
          }));
        }
      }

      this.updatePlayer(dt, activeChunks, biome);
      this.updateOrbitWeapons(dt);
      this.updateSpawnQueue(dt);
      this.updatePois(dt, activeChunks);
      this.updateDirector(dt, activeChunks);
      this.updateOrbital(dt);
      this.updateEnemies(dt, activeChunks);
      this.updateProjectiles(dt, activeChunks);
      this.updateMortars(dt, activeChunks);
      this.updatePickups(dt);
      this.updateEffects(dt);

      // 相机平滑跟随 + 鼠标前瞻偏移（极大提升视野舒适度）
      const wm = this.worldMouse();
      const lookX = U.clamp((wm.x - p.x) * 0.14, -95, 95);
      const lookY = U.clamp((wm.y - p.y) * 0.14, -75, 75);
      this.camera.x = U.lerp(this.camera.x, p.x + lookX, 1 - Math.exp(-8 * dt));
      this.camera.y = U.lerp(this.camera.y, p.y + lookY, 1 - Math.exp(-8 * dt));
    }

    updatePlayer(dt, activeChunks, biome) {
      const p = this.player;
      const ch = p.chassis;
      const k = this.input.keys;

      // 冷却与状态衰减
      p.primaryTimer = Math.max(0, p.primaryTimer - dt);
      p.secondaryTimer = Math.max(0, p.secondaryTimer - dt);
      p.skillTimer = Math.max(0, p.skillTimer - dt);
      p.overdriveTimer = Math.max(0, p.overdriveTimer - dt);
      p.aegisTimer = Math.max(0, p.aegisTimer - dt);
      p.invuln = Math.max(0, p.invuln - dt);
      p.hitFlash = Math.max(0, p.hitFlash - dt);
      p.muzzleFlash = Math.max(0, p.muzzleFlash - dt);
      p.recoilL = Math.max(0, p.recoilL - dt * 42);
      p.recoilR = Math.max(0, p.recoilR - dt * 42);
      p.squash = U.lerp(p.squash || 1, 1, Math.min(1, dt * 14));
      p.hullGhost = U.lerp(p.hullGhost, p.hull, Math.min(1, dt * 4));

      // 冲刺充能
      if (p.dashCharges < p.maxDashCharges) {
        p.dashRecharge -= dt;
        if (p.dashRecharge <= 0) {
          p.dashCharges++;
          p.dashRecharge = p.dashCharges < p.maxDashCharges ? p.dashCd : 0;
        }
      }

      // 护盾回复
      p.shieldDelay += dt;
      if (p.shieldDelay > 3.0 && p.shield < p.maxShield) {
        p.shield = Math.min(p.maxShield, p.shield + p.shieldRegen * dt);
      }

      // 残影更新
      for (let i = p.afterimages.length - 1; i >= 0; i--) {
        p.afterimages[i].alpha -= dt * 3.8;
        if (p.afterimages[i].alpha <= 0) p.afterimages.splice(i, 1);
      }

      // 移动输入（兼容键鼠与手机触控摇杆）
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
      if (ilen > 1) {
        ix /= ilen;
        iy /= ilen;
      }

      // 表面效果（冰面低摩擦 / 岩浆裂隙升温伤）
      const surf = this.world.sampleSurfaceAt(p.x, p.y);
      const speedMult = (p.overdriveTimer > 0 ? 1.2 : 1) * (p.venting ? 0.72 : 1);
      if (p.dashTimer > 0) {
        p.dashTimer -= dt;
        p.vx = p.dashDirX * ch.dashSpeed;
        p.vy = p.dashDirY * ch.dashSpeed;
        if (Math.random() < 0.75) {
          p.afterimages.push({ x: p.x, y: p.y, angle: p.torsoAngle, alpha: 0.9 });
        }
        if (p.dashTimer <= 0 && p.stats.dashEmp > 0) {
          this.triggerExplosion(p.x, p.y, 110 + p.stats.dashEmp * 28, 28 * p.stats.dashEmp * p.stats.damageMult, true, '#4cd4f0', false);
          Audio.skillEmp();
        }
      } else {
        const accel = surf === 'ice' ? 4.8 : 11.5 * biome.frictionMult;
        const tvx = ix * p.speed * speedMult;
        const tvy = iy * p.speed * speedMult;
        const blend = 1 - Math.exp(-accel * dt);
        p.vx = U.lerp(p.vx, tvx, blend);
        p.vy = U.lerp(p.vy, tvy, blend);
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      this.world.resolveObstacles(p, activeChunks);

      // 脚步周期与地面脚印
      const spd = Math.hypot(p.vx, p.vy);
      if (spd > 28 && p.dashTimer <= 0) {
        const moveAng = Math.atan2(p.vy, p.vx);
        p.legAngle = U.lerpAngle(p.legAngle, moveAng, 1 - Math.exp(-10 * dt));
        p.walkPhase += (spd / 32) * dt;
        const stepIdx = Math.floor(p.walkPhase / Math.PI);
        if (stepIdx !== p.lastStepIndex) {
          p.lastStepIndex = stepIdx;
          const side = stepIdx % 2 === 0 ? -1 : 1;
          const fx = p.x + Math.cos(p.legAngle + Math.PI * 0.5) * (side * p.radius * 0.6);
          const fy = p.y + Math.sin(p.legAngle + Math.PI * 0.5) * (side * p.radius * 0.6);
          this.world.stampFootprint(fx, fy, p.legAngle, p.chassis.id === 'bastion' ? 9 : 7);
          Audio.footstep();
          this.spawnDust(fx, fy, biome.dust, 2);
        }
      }

      // 炮塔独立追踪鼠标 / 触控右摇杆（含移动端自动锁敌辅助）
      const wm = this.worldMouse();
      const touch = MG.Touch && MG.Touch.enabled ? MG.Touch : null;
      let targetAng = Math.atan2(wm.y - p.y, wm.x - p.x);
      if (touch) {
        const autoTarget = touch.autoAim ? touch.findAutoAimTarget(p, this.enemies) : null;
        if (touch.aimActive && Math.hypot(touch.aimX, touch.aimY) > 0.18) {
          targetAng = Math.atan2(touch.aimY, touch.aimX);
        } else if (autoTarget) {
          targetAng = Math.atan2(autoTarget.y - p.y, autoTarget.x - p.x);
        } else if (spd > 28) {
          targetAng = Math.atan2(p.vy, p.vx);
        } else {
          targetAng = p.torsoAngle;
        }
      }
      p.torsoAngle = U.lerpAngle(p.torsoAngle, targetAng, 1 - Math.exp(-ch.turnRate * dt));

      // 散热与环境热影响
      let cool = p.coolRate * biome.coolMult;
      if (surf === 'water') cool *= 1.35;
      else if (surf === 'ice') cool *= 1.25;
      if (p.venting) cool *= 2.4;
      if (p.overheated) cool *= 1.45;
      if (p.overdriveTimer > 0) p.heat = 0;

      // 岩浆裂隙灼热
      if (surf === 'lava' && p.dashTimer <= 0) {
        p.heat = Math.min(p.heatCap, p.heat + 14 * dt);
        p.ambientWarn += dt;
        if (p.ambientWarn > 0.35) {
          p.ambientWarn = 0;
          this.damagePlayer(5, false);
        }
      } else {
        p.heat = Math.max(0, p.heat + (biome.ambientHeat - cool) * dt);
      }

      if (p.overheated && p.heat <= p.heatCap * 0.36) {
        p.overheated = false;
        p.venting = false;
        this.onVentComplete();
      }
      if (p.venting && p.heat <= 1) {
        p.venting = false;
      }

      // 低血量冒烟警报
      if (p.hull < p.maxHull * 0.4 && Math.random() < 0.28) {
        this.particles.push(E.createParticle({
          x: p.x + U.randRange(-10, 10),
          y: p.y + U.randRange(-10, 10),
          vx: U.randRange(-18, 18),
          vy: U.randRange(-32, -10),
          size: 7,
          endSize: 16,
          color: p.hull < p.maxHull * 0.2 ? '#2c2c2c' : '#555555',
          alpha: 0.55,
          life: 0.65,
        }));
      }

      // 飞弹自动锁定准星附近的敌军
      this.updateLockTargets(wm);

      // 武器击发（兼容键鼠与触控右摇杆）
      const touchFire = MG.Touch && MG.Touch.enabled && MG.Touch.firing;
      if ((this.input.mouseLeft || touchFire) && !p.overheated && !p.venting) {
        this.tryPrimary();
      }
      if (this.input.mouseRight && !p.overheated && !p.venting) {
        this.trySecondary();
      }
    }

    onVentComplete() {
      const p = this.player;
      if (p.stats.novaVent > 0) {
        p.shield = Math.min(p.maxShield, p.shield + p.maxShield * 0.5);
        this.triggerExplosion(p.x, p.y, 175 + p.stats.novaVent * 35, 52 * p.stats.novaVent * p.stats.damageMult, true, '#ff9f43', false);
        UI.showToast('热能护盾环爆发！', 1.4);
      }
    }

    updateLockTargets(wm) {
      this.lockTargets = [];
      if (this.player.chassis.secondary.type !== 'missile' || this.player.secondaryTimer > 0.4) return;
      const maxLocks = this.player.chassis.secondary.count + this.player.stats.missileExtra;
      const cands = [];
      const refX = MG.Touch && MG.Touch.enabled ? this.player.x : wm.x;
      const refY = MG.Touch && MG.Touch.enabled ? this.player.y : wm.y;
      const maxRefD = MG.Touch && MG.Touch.enabled ? 780 : 260;
      for (const e of this.enemies) {
        const dMouse = U.dist(refX, refY, e.x, e.y);
        const dPlayer = U.dist(this.player.x, this.player.y, e.x, e.y);
        if (dMouse < maxRefD && dPlayer < 820) {
          cands.push({ e, score: dMouse });
        }
      }
      cands.sort((a, b) => a.score - b.score);
      for (let i = 0; i < Math.min(maxLocks, cands.length); i++) {
        this.lockTargets.push(cands[i].e);
      }
    }

    tryDash() {
      const p = this.player;
      if (p.dashCharges <= 0 || p.dashTimer > 0) return;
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
        dx = Math.cos(p.torsoAngle);
        dy = Math.sin(p.torsoAngle);
      } else {
        const l = Math.hypot(dx, dy);
        dx /= l; dy /= l;
      }
      p.dashDirX = dx;
      p.dashDirY = dy;
      p.dashTimer = p.chassis.dashDuration;
      p.squash = 1.28;
      p.invuln = p.chassis.dashDuration + 0.14;
      p.dashCharges--;
      if (p.dashRecharge <= 0) p.dashRecharge = p.dashCd;
      Audio.dash();
      this.camera.shake = Math.max(this.camera.shake, 3.5);
      this.rings.push(E.createRing(p.x, p.y, 48, p.chassis.glow, 0.25, 3));
      this.spawnDust(p.x, p.y, 'rgba(220,245,255,0.65)', 6);
    }

    tryActiveVent() {
      const p = this.player;
      if (p.heat < 15 || p.venting) return;
      p.venting = true;
      Audio.vent();
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2;
        this.particles.push(E.createParticle({
          x: p.x, y: p.y,
          vx: Math.cos(a) * U.randRange(60, 140),
          vy: Math.sin(a) * U.randRange(60, 140),
          size: 8, endSize: 20,
          color: '#e6f2f8', alpha: 0.65, life: 0.45,
        }));
      }
      if (p.stats.novaVent > 0 && p.heat > p.heatCap * 0.45) {
        this.onVentComplete();
      }
    }

    trySkill() {
      const p = this.player;
      if (p.skillTimer > 0) return;
      const sk = p.chassis.skill;
      p.skillTimer = p.skillCd;

      if (sk.type === 'overdrive') {
        p.overdriveTimer = sk.duration;
        p.heat = 0;
        p.overheated = false;
        p.venting = false;
        Audio.skillShield();
        this.rings.push(E.createRing(p.x, p.y, 130, '#ff9f43', 0.42, 5));
        UI.showToast('过载散热激活：无限冷却 + 极速倾泻！', 1.8);
      } else if (sk.type === 'aegis') {
        p.aegisTimer = sk.duration;
        p.shield = p.maxShield;
        Audio.skillShield();
        this.rings.push(E.createRing(p.x, p.y, 150, '#ffd166', 0.4, 5));
        UI.showToast('偏转力场展开！', 1.8);
      } else if (sk.type === 'emp') {
        Audio.skillEmp();
        UI.triggerEmpFlash();
        this.camera.shake = Math.max(this.camera.shake, 9);
        this.rings.push(E.createRing(p.x, p.y, sk.radius, '#6bf0ff', 0.48, 7));
        // 清除敌方弹幕
        this.projectiles = this.projectiles.filter((pr) => pr.fromPlayer || U.dist(pr.x, pr.y, p.x, p.y) > sk.radius);
        for (const e of this.enemies) {
          if (U.dist(e.x, e.y, p.x, p.y) <= sk.radius + e.radius) {
            e.stunTimer = Math.max(e.stunTimer, sk.stun);
            this.damageEnemy(e, sk.damage * p.stats.damageMult, false, '#6bf0ff');
          }
        }
        UI.showToast('电磁脉冲释放！敌军瘫痪', 1.6);
      }
    }

    tryPrimary() {
      const p = this.player;
      if (p.primaryTimer > 0) return;
      const w = p.chassis.primary;
      const rateMult = p.stats.fireRateMult * (p.overdriveTimer > 0 ? 1.45 : 1);
      p.primaryTimer = w.fireRate / rateMult;

      // 高温增伤（70% - 96% 区间）
      const heatRatio = p.heat / p.heatCap;
      const isThermal = heatRatio >= 0.7 && !p.overheated;
      const thermalMult = isThermal ? (1 + p.stats.thermalBonus) : 1;

      p.barrelSide = 1 - p.barrelSide;
      const sideSign = p.barrelSide === 0 ? -1 : 1;
      if (p.barrelSide === 0) p.recoilL = w.recoil; else p.recoilR = w.recoil;
      p.muzzleFlash = 0.065;

      const cos = Math.cos(p.torsoAngle);
      const sin = Math.sin(p.torsoAngle);
      const mx = p.x + cos * 30 - sin * (sideSign * p.radius * 0.85);
      const my = p.y + sin * 30 + cos * (sideSign * p.radius * 0.85);

      const basePellets = (w.pellets || 1) + p.stats.multishot;
      const extraSpread = p.stats.multishot * 0.032;

      for (let i = 0; i < basePellets; i++) {
        const fan = basePellets > 1 ? ((i / (basePellets - 1)) - 0.5) * (w.spread + extraSpread) * 2 : 0;
        const a = p.torsoAngle + fan + (Math.random() - 0.5) * w.spread * 0.55;
        const isCrit = Math.random() < p.stats.critChance;
        const dmg = w.damage * p.stats.damageMult * thermalMult * (isCrit ? p.stats.critMult : 1);
        this.projectiles.push(E.createProjectile({
          x: mx,
          y: my,
          vx: Math.cos(a) * w.projSpeed,
          vy: Math.sin(a) * w.projSpeed,
          radius: w.type === 'flak' ? 5.5 : 4.2,
          damage: dmg,
          fromPlayer: true,
          kind: w.type,
          color: isThermal ? '#ff9f43' : w.color,
          life: w.range / w.projSpeed,
          pierce: p.stats.pierce,
          splash: (w.splash || 0) + (p.stats.explosive > 0 ? 44 + p.stats.explosive * 14 : 0),
          isCrit,
          isThermal,
        }));
      }

      // 抛壳（动能机炮/霰弹）
      if (w.type !== 'pulse') {
        const shellAng = p.torsoAngle + sideSign * Math.PI * 0.58 + (Math.random() - 0.5) * 0.3;
        this.particles.push(E.createParticle({
          x: p.x + cos * 6 - sin * (sideSign * 14),
          y: p.y + sin * 6 + cos * (sideSign * 14),
          vx: Math.cos(shellAng) * U.randRange(65, 115),
          vy: Math.sin(shellAng) * U.randRange(65, 115),
          size: 3, endSize: 3,
          color: '#e5b84b',
          life: 0.75,
          drag: 0.9,
          kind: 'casing',
          angle: Math.random() * Math.PI,
          spin: U.randRange(-14, 14),
        }));
      }

      Audio.shoot(w.type);
      this.camera.shake = Math.max(this.camera.shake, w.type === 'flak' ? 3.2 : 1.0);

      if (p.overdriveTimer <= 0) {
        p.heat = Math.min(p.heatCap, p.heat + w.heat);
        if (p.heat >= p.heatCap) {
          p.overheated = true;
          Audio.overheat();
          UI.showToast('警告：反应堆过热，自动强制排热中！按 R 加速', 1.8);
        }
      }
    }

    trySecondary() {
      const p = this.player;
      if (p.secondaryTimer > 0) return;
      const s = p.chassis.secondary;
      p.secondaryTimer = p.secondaryCd;

      const wm = this.worldMouse();
      if (s.type === 'missile') {
        const count = s.count + p.stats.missileExtra;
        for (let i = 0; i < count; i++) {
          const offset = (i - (count - 1) * 0.5) * 0.24;
          const a = p.torsoAngle + offset;
          const lock = this.lockTargets.length > 0 ? this.lockTargets[i % this.lockTargets.length] : null;
          this.projectiles.push(E.createProjectile({
            x: p.x + Math.cos(p.torsoAngle) * 10,
            y: p.y + Math.sin(p.torsoAngle) * 10,
            vx: Math.cos(a) * (s.projSpeed * 0.8),
            vy: Math.sin(a) * (s.projSpeed * 0.8),
            radius: 6,
            damage: s.damage * p.stats.damageMult,
            fromPlayer: true,
            kind: 'missile',
            color: s.color,
            life: 2.2,
            splash: s.splash,
            homing: 7.5,
            targetId: lock ? lock.id : null,
          }));
        }
        Audio.missile();
        this.camera.shake = Math.max(this.camera.shake, 3.5);
      } else if (s.type === 'mortar') {
        const count = 1 + Math.floor(p.stats.missileExtra * 0.5);
        const touchAuto = MG.Touch && MG.Touch.enabled ? MG.Touch.findAutoAimTarget(p, this.enemies) : null;
        const aimTx = touchAuto ? touchAuto.x : (MG.Touch && MG.Touch.enabled ? p.x + Math.cos(p.torsoAngle) * 260 : wm.x);
        const aimTy = touchAuto ? touchAuto.y : (MG.Touch && MG.Touch.enabled ? p.y + Math.sin(p.torsoAngle) * 260 : wm.y);
        for (let i = 0; i < count; i++) {
          const ox = i === 0 ? 0 : (Math.random() - 0.5) * 90;
          const oy = i === 0 ? 0 : (Math.random() - 0.5) * 90;
          this.mortars.push(E.createMortar(
            p.x, p.y, aimTx + ox, aimTy + oy,
            s.splash,
            s.damage * p.stats.damageMult * (1 + p.stats.missileExtra * 0.25),
            true, s.color, 0.78
          ));
        }
        Audio.shoot('flak');
        this.camera.shake = Math.max(this.camera.shake, 5.5);
      } else if (s.type === 'railgun') {
        const x1 = p.x + Math.cos(p.torsoAngle) * 26;
        const y1 = p.y + Math.sin(p.torsoAngle) * 26;
        const x2 = x1 + Math.cos(p.torsoAngle) * s.range;
        const y2 = y1 + Math.sin(p.torsoAngle) * s.range;
        this.beams.push(E.createBeam(x1, y1, x2, y2, s.color, 13, 0.28));
        Audio.railgun();
        this.camera.shake = Math.max(this.camera.shake, 7.5);
        this.hitstop = 0.032;

        const dmg = s.damage * p.stats.damageMult * (1 + p.stats.missileExtra * 0.28);
        const dirX = Math.cos(p.torsoAngle);
        const dirY = Math.sin(p.torsoAngle);
        for (const e of this.enemies.slice()) {
          const vx = e.x - x1;
          const vy = e.y - y1;
          const proj = vx * dirX + vy * dirY;
          if (proj < 0 || proj > s.range) continue;
          const perp = Math.abs(vx * dirY - vy * dirX);
          if (perp <= e.radius + 14) {
            this.damageEnemy(e, dmg, true, '#7bf6ff');
          }
        }
      }

      if (p.overdriveTimer <= 0) {
        p.heat = Math.min(p.heatCap, p.heat + s.heat);
      }
    }

    updatePois(dt, activeChunks) {
      const p = this.player;
      let capturing = null;
      for (const ch of activeChunks) {
        const poi = ch.poi;
        if (!poi || poi.done) continue;
        const d = U.dist(p.x, p.y, poi.x, poi.y);

        if (poi.type === 'relay') {
          if (d <= poi.radius) {
            capturing = poi;
            poi.progress = Math.min(1, poi.progress + dt * 0.16);
            poi.waveTimer -= dt;
            if (poi.waveTimer <= 0) {
              poi.waveTimer = 2.8;
              const a = Math.random() * Math.PI * 2;
              this.queueSpawnEnemy(Math.random() < 0.6 ? 'drone' : 'raider', poi.x + Math.cos(a) * 280, poi.y + Math.sin(a) * 280, this.threatLevel, 0.85);
            }
            if (poi.progress >= 1) {
              poi.done = true;
              const st = this.world.getState(ch.cx, ch.cy);
              st.poiDone = true;
              this.relaysCaptured++;
              this.score += 350;
              const revealed = this.world.revealRadius(poi.x, poi.y, 6);
              p.hull = Math.min(p.maxHull, p.hull + 40);
              this.pickups.push(E.createPickup('core', poi.x + 25, poi.y + 25, 110));
              this.rings.push(E.createRing(poi.x, poi.y, 380, '#58d68d', 0.75, 6));
              Audio.relayCapture();
              UI.showToast(`中继同步完成！已扫描 ${revealed} 处周边信号 · +350 积分`, 3.4);
            }
          } else if (poi.progress > 0) {
            poi.progress = Math.max(0, poi.progress - dt * 0.04);
          }
        } else if (poi.type === 'boss') {
          const st = this.world.getState(ch.cx, ch.cy);
          if (!st.bossSpawned && !st.bossDead && d < 540) {
            st.bossSpawned = true;
            const b = this.spawnEnemy('boss', poi.x, poi.y, this.threatLevel + (poi.tier || 1), {
              name: poi.name,
              chunkKey: ch.key,
            });
            this.activeBoss = b;
            Audio.bossAlert();
            UI.showBossBanner(`警告：${poi.name} 已进入作战范围！`, 3.6);
            this.camera.shake = 10;
          }
        }
      }
      this.capturingPoi = capturing;
    }

    // 土豆兄弟核心玩法：最多 6 把浮游挂点武装独立索敌、后坐、升级、自动倾泻火力！
    updateOrbitWeapons(dt) {
      const p = this.player;
      if (!p.weapons || p.weapons.length === 0) return;
      const count = p.weapons.length;
      const orbitR = p.radius + 26;
      const heatRatio = p.heat / p.heatCap;
      const isThermal = heatRatio >= 0.7 && !p.overheated;
      const thermalMult = isThermal ? (1 + p.stats.thermalBonus) : 1;
      const rateMult = p.stats.fireRateMult * (p.overdriveTimer > 0 ? 1.45 : 1);

      for (let i = 0; i < count; i++) {
        const w = p.weapons[i];
        const def = C.WEAPONS[w.id];
        if (!def) continue;
        w.recoil = Math.max(0, (w.recoil || 0) - dt * 34);
        w.cd -= dt * rateMult;

        const slotAng = -Math.PI * 0.5 + (i / count) * Math.PI * 2 + Math.sin(this.visualTime * 1.2 + i) * 0.08;
        const wx = p.x + Math.cos(slotAng) * orbitR;
        const wy = p.y + Math.sin(slotAng) * orbitR;

        let target = null;
        let bestD = def.range;
        for (const e of this.enemies) {
          const d = U.dist(wx, wy, e.x, e.y);
          if (d < bestD) { bestD = d; target = e; }
        }
        if (target) {
          w.angle = U.lerpAngle(w.angle, Math.atan2(target.y - wy, target.x - wx), Math.min(1, dt * 16));
        } else {
          w.angle = U.lerpAngle(w.angle, p.torsoAngle, Math.min(1, dt * 8));
        }

        if (!target || w.cd > 0 || p.overheated || p.venting) continue;
        const tierMult = C.TIER_MULT[w.tier] || 1;
        w.cd = def.fireCd / (1 + w.tier * 0.14);
        w.recoil = def.id === 'flak' || def.id === 'railgun' ? 8 : 5;
        const dmg = def.damage * tierMult * p.stats.damageMult * thermalMult;
        const isCrit = Math.random() < p.stats.critChance;
        const finalDmg = isCrit ? dmg * p.stats.critMult : dmg;

        if (w.id === 'saw') {
          this.damageEnemy(target, finalDmg, isCrit, '#c8f065');
          const ka = Math.atan2(target.y - p.y, target.x - p.x);
          target.x += Math.cos(ka) * 18;
          target.y += Math.sin(ka) * 18;
          this.spawnSparks(target.x, target.y, '#c8f065', 4);
        } else if (w.id === 'tesla') {
          this.beams.push(E.createBeam(wx, wy, target.x, target.y, '#b3a0ff', 4.5, 0.14));
          this.damageEnemy(target, finalDmg, isCrit, '#b3a0ff');
          this.triggerArc(target, finalDmg * 0.65, (def.jumps || 2) + w.tier);
        } else if (w.id === 'railgun') {
          const x2 = wx + Math.cos(w.angle) * def.range;
          const y2 = wy + Math.sin(w.angle) * def.range;
          this.beams.push(E.createBeam(wx, wy, x2, y2, '#7bf6ff', 8 + w.tier * 2, 0.22));
          Audio.railgun();
          const dirX = Math.cos(w.angle);
          const dirY = Math.sin(w.angle);
          for (const e of this.enemies.slice()) {
            const vx = e.x - wx;
            const vy = e.y - wy;
            const proj = vx * dirX + vy * dirY;
            if (proj > 0 && proj < def.range && Math.abs(vx * dirY - vy * dirX) <= e.radius + 10) {
              this.damageEnemy(e, finalDmg, isCrit, '#7bf6ff');
            }
          }
        } else if (w.id === 'mortar') {
          this.mortars.push(E.createMortar(wx, wy, target.x, target.y, def.splash + w.tier * 12, finalDmg, true, '#ff8a50', 0.72));
          Audio.shoot('flak');
        } else if (w.id === 'missile') {
          this.projectiles.push(E.createProjectile({
            x: wx, y: wy,
            vx: Math.cos(w.angle) * def.speed,
            vy: Math.sin(w.angle) * def.speed,
            radius: 5.5, damage: finalDmg, fromPlayer: true, kind: 'missile',
            color: def.color, life: 1.9, splash: def.splash + w.tier * 10, homing: 8, targetId: target.id,
          }));
          Audio.missile();
        } else {
          const pellets = (def.pellets || 1) + (w.id === 'flak' ? w.tier : 0);
          for (let k = 0; k < pellets; k++) {
            const spread = pellets > 1 ? ((k / (pellets - 1)) - 0.5) * (def.spread || 0.2) * 2 : (Math.random() - 0.5) * (def.spread || 0.05);
            const a = w.angle + spread;
            this.projectiles.push(E.createProjectile({
              x: wx + Math.cos(a) * 10,
              y: wy + Math.sin(a) * 10,
              vx: Math.cos(a) * def.speed,
              vy: Math.sin(a) * def.speed,
              radius: w.id === 'flak' ? 4.8 : 4,
              damage: finalDmg,
              fromPlayer: true,
              kind: w.id,
              color: C.TIER_COLORS[w.tier] === C.TIER_COLORS[0] ? def.color : C.TIER_COLORS[w.tier],
              life: def.range / def.speed,
              pierce: p.stats.pierce,
              splash: p.stats.explosive > 0 ? 38 + p.stats.explosive * 12 : 0,
              isCrit, isThermal,
            }));
          }
          Audio.shoot(w.id === 'pulse' ? 'pulse' : w.id === 'flak' ? 'flak' : 'autocannon');
        }
      }
    }

    // 刷怪预警队列：先显示红 × 0.9s，再重装砸地登场
    queueSpawnEnemy(type, x, y, threat, delay = 0.9) {
      if (this.enemies.length + this.spawnQueue.length >= 64) return;
      this.spawnQueue.push({ type, x, y, threat, t: 0, delay });
    }

    updateSpawnQueue(dt) {
      for (let i = this.spawnQueue.length - 1; i >= 0; i--) {
        const sq = this.spawnQueue[i];
        sq.t += dt;
        if (sq.t >= sq.delay) {
          const e = this.spawnEnemy(sq.type, sq.x, sq.y, sq.threat);
          if (e) {
            e.aggro = true;
            this.rings.push(E.createRing(sq.x, sq.y, e.radius * 2, '#ff6b6b', 0.24, 3));
          }
          this.spawnQueue.splice(i, 1);
        }
      }
    }

    // 动态导演刷怪：保证探索途中持续有节奏的遭遇战（采用红 × 预警刷新！）
    updateDirector(dt) {
      this.ambushTimer -= dt;
      if (this.ambushTimer > 0) return;
      const dist = Math.hypot(this.player.x, this.player.y);
      if (dist < 420) {
        this.ambushTimer = 5;
        return;
      }
      this.ambushTimer = Math.max(4.5, 11.5 - this.threatLevel * 0.7);
      if (this.enemies.length > 26 || this.activeBoss) return;

      const count = 2 + Math.min(4, Math.floor(this.threatLevel * 0.6));
      const baseAngle = Math.random() * Math.PI * 2;
      for (let i = 0; i < count; i++) {
        const a = baseAngle + (i - count * 0.5) * 0.25;
        const r = 560 + Math.random() * 140;
        const ex = this.player.x + Math.cos(a) * r;
        const ey = this.player.y + Math.sin(a) * r;
        const roll = Math.random();
        let type = 'drone';
        if (this.threatLevel >= 3 && roll > 0.85) type = 'goliath';
        else if (this.threatLevel >= 2 && roll > 0.68) type = 'lancer';
        else if (roll > 0.45) type = 'raider';
        else if (roll > 0.24) type = 'beetle';
        this.queueSpawnEnemy(type, ex, ey, this.threatLevel, 0.95);
      }
    }

    updateOrbital(dt) {
      const p = this.player;
      if (p.stats.orbitalLevel > 0) {
        p.stats.orbitalTimer -= dt;
        if (p.stats.orbitalTimer <= 0 && this.enemies.length > 0) {
          p.stats.orbitalTimer = Math.max(2.6, 5.5 - p.stats.orbitalLevel * 0.7);
          // 优先锁定血量最高/最近的强敌
          let target = this.enemies[0];
          let bestScore = -Infinity;
          for (const e of this.enemies) {
            const d = U.dist(p.x, p.y, e.x, e.y);
            if (d > 760) continue;
            const sc = e.maxHp - d * 0.4;
            if (sc > bestScore) { bestScore = sc; target = e; }
          }
          if (target) {
            this.orbitalStrikes.push({
              x: target.x,
              y: target.y,
              radius: 95 + p.stats.orbitalLevel * 18,
              damage: (140 + p.stats.orbitalLevel * 65) * p.stats.damageMult,
              t: 0,
              delay: 0.9,
            });
          }
        }
      }

      for (let i = this.orbitalStrikes.length - 1; i >= 0; i--) {
        const s = this.orbitalStrikes[i];
        s.t += dt;
        if (s.t >= s.delay) {
          this.beams.push(E.createBeam(s.x, s.y - 680, s.x, s.y, '#ffd166', 28, 0.36));
          this.triggerExplosion(s.x, s.y, s.radius, s.damage, true, '#ffd166', true);
          Audio.orbitalStrike();
          this.camera.shake = Math.max(this.camera.shake, 11);
          this.orbitalStrikes.splice(i, 1);
        }
      }
    }

    updateEnemies(dt, activeChunks) {
      const p = this.player;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const dx = p.x - e.x;
        const dy = p.y - e.y;
        const dist = Math.hypot(dx, dy) || 1;

        // 远离玩家且非 Boss 则回收，避免无限积累
        if (dist > 1900 && e.type !== 'boss') {
          this.enemies.splice(i, 1);
          continue;
        }

        e.hitFlash = Math.max(0, e.hitFlash - dt);
        e.slowTimer = Math.max(0, e.slowTimer - dt);
        if (e.stunTimer > 0) {
          e.stunTimer -= dt;
          continue;
        }

        const slowMult = e.slowTimer > 0 ? 0.45 : 1;
        // 开放世界警戒半径：未惊动巡逻队会在原地警戒，避免一开局全图敌军直扑基地
        if (!e.aggro) {
          const detectR = e.type === 'turret' ? e.range : e.type === 'lancer' ? 560 : 480;
          if (dist < detectR || e.hp < e.maxHp) {
            e.aggro = true;
          } else {
            // 在原地待机或小幅巡游
            e.vx = 0; e.vy = 0;
            if (e.type !== 'turret') {
              const hx = (e.homeX || e.x) - e.x;
              const hy = (e.homeY || e.y) - e.y;
              if (Math.hypot(hx, hy) > 120) {
                e.angle = Math.atan2(hy, hx);
                e.vx = Math.cos(e.angle) * e.speed * 0.35;
                e.vy = Math.sin(e.angle) * e.speed * 0.35;
                e.x += e.vx * dt;
                e.y += e.vy * dt;
              } else {
                e.angle += Math.sin(this.visualTime * 0.9 + e.id) * 0.4 * dt;
              }
            }
            continue;
          }
        }
        const toPlayerAng = Math.atan2(dy, dx);
        e.angle = U.lerpAngle(e.angle, toPlayerAng, Math.min(1, dt * (e.type === 'boss' ? 3.5 : 7)));

        e.strafeTimer -= dt;
        if (e.strafeTimer <= 0) {
          e.strafeTimer = U.randRange(1.6, 3.4);
          e.strafeDir = -e.strafeDir;
        }

        if (e.type === 'beetle') {
          e.vx = (dx / dist) * e.speed * slowMult;
          e.vy = (dy / dist) * e.speed * slowMult;
          if (dist < e.radius + p.radius + 16) {
            this.triggerExplosion(e.x, e.y, e.splash, e.damage, false, '#ff8833', false);
            this.enemies.splice(i, 1);
            continue;
          }
        } else if (e.type === 'turret') {
          e.vx = 0; e.vy = 0;
          e.fireTimer -= dt * slowMult;
          if (e.fireTimer <= 0 && dist < e.range) {
            e.fireTimer = e.fireCd;
            this.mortars.push(E.createMortar(e.x, e.y, p.x + p.vx * 0.35, p.y + p.vy * 0.35, e.splash, e.damage, false, '#ff5252', 1.15));
            Audio.enemyShoot(true);
          }
        } else if (e.type === 'lancer') {
          if (e.aimTimer > 0) {
            e.vx = 0; e.vy = 0;
            e.aimTimer -= dt;
            e.aimDist = this.world.raycastRock(e.x, e.y, e.aimAngle, 760, activeChunks);
            if (e.aimTimer <= 0) {
              const rayLen = e.aimDist;
              const x2 = e.x + Math.cos(e.aimAngle) * rayLen;
              const y2 = e.y + Math.sin(e.aimAngle) * rayLen;
              this.beams.push(E.createBeam(e.x, e.y, x2, y2, '#ff4d6d', 7, 0.22));
              Audio.railgun();
              // 判定激光是否命中玩家（可躲在岩石后阻挡！）
              const dirX = Math.cos(e.aimAngle);
              const dirY = Math.sin(e.aimAngle);
              const vx = p.x - e.x;
              const vy = p.y - e.y;
              const proj = vx * dirX + vy * dirY;
              const perp = Math.abs(vx * dirY - vy * dirX);
              if (proj > 0 && proj < rayLen && perp <= p.radius + 6) {
                this.damagePlayer(e.damage, true);
              } else if (rayLen < 758) {
                this.spawnSparks(x2, y2, '#ff7675', 6);
              }
              e.fireTimer = e.fireCd;
            }
          } else {
            const moveSpd = dist > 460 ? 1 : dist < 260 ? -0.6 : 0;
            e.vx = (dx / dist) * e.speed * moveSpd * slowMult;
            e.vy = (dy / dist) * e.speed * moveSpd * slowMult;
            e.fireTimer -= dt * slowMult;
            if (e.fireTimer <= 0 && dist < e.range) {
              e.aimTimer = 1.05;
              e.aimAngle = toPlayerAng;
              e.aimDist = this.world.raycastRock(e.x, e.y, e.aimAngle, 760, activeChunks);
            }
          }
        } else if (e.type === 'boss') {
          this.updateBoss(e, dt, dx, dy, dist, slowMult);
        } else {
          // 无人机 / 双足轻甲 / 重装泰坦 通用机动绕侧
          const desired = e.type === 'drone' ? 210 : e.type === 'goliath' ? 290 : 260;
          const radial = dist > desired + 45 ? 0.9 : dist < desired - 55 ? -0.65 : 0;
          const tx = -dy / dist;
          const ty = dx / dist;
          e.vx = ((dx / dist) * radial + tx * e.strafeDir * 0.65) * e.speed * slowMult;
          e.vy = ((dy / dist) * radial + ty * e.strafeDir * 0.65) * e.speed * slowMult;

          e.fireTimer -= dt * slowMult;
          if (e.fireTimer <= 0 && dist < e.range) {
            e.fireTimer = e.fireCd;
            if (e.type === 'goliath') {
              for (let k = -1; k <= 1; k++) {
                const a = toPlayerAng + k * 0.14;
                this.projectiles.push(E.createProjectile({
                  x: e.x + Math.cos(a) * 26, y: e.y + Math.sin(a) * 26,
                  vx: Math.cos(a) * 410, vy: Math.sin(a) * 410,
                  radius: 6, damage: e.damage, fromPlayer: false, kind: 'enemy', color: '#ff9642', life: 1.8,
                }));
              }
              Audio.enemyShoot(true);
            } else {
              this.projectiles.push(E.createProjectile({
                x: e.x + Math.cos(toPlayerAng) * 16, y: e.y + Math.sin(toPlayerAng) * 16,
                vx: Math.cos(toPlayerAng) * 390, vy: Math.sin(toPlayerAng) * 390,
                radius: 5, damage: e.damage, fromPlayer: false, kind: 'enemy', color: '#ff5e57', life: 1.7,
              }));
              Audio.enemyShoot(false);
            }
          }
        }

        // 位移与防重叠
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        const mspd = Math.hypot(e.vx, e.vy);
        if (mspd > 10) {
          e.legAngle = U.lerpAngle(e.legAngle, Math.atan2(e.vy, e.vx), Math.min(1, dt * 8));
          e.walkPhase += (mspd / 32) * dt;
        }
        this.world.resolveObstacles(e, activeChunks);

        // 敌我轻微碰撞分离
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

    updateBoss(e, dt, dx, dy, dist, slowMult) {
      const p = this.player;
      const hpRatio = e.hp / e.maxHp;
      const toPlayer = Math.atan2(dy, dx);

      // 保持威胁距离逼近
      if (dist > 250) {
        e.vx = (dx / dist) * e.speed * slowMult;
        e.vy = (dy / dist) * e.speed * slowMult;
      } else {
        e.vx = (-dy / dist) * e.speed * 0.7 * e.strafeDir * slowMult;
        e.vy = (dx / dist) * e.speed * 0.7 * e.strafeDir * slowMult;
      }

      if (e.sweepWindup > 0) {
        e.sweepWindup -= dt;
        e.vx *= 0.25; e.vy *= 0.25;
        if (e.sweepWindup <= 0) {
          e.sweepActive = true;
          e.bossTimer = 1.65;
          Audio.railgun();
        }
        return;
      }
      if (e.sweepActive) {
        e.sweepAngle += e.sweepDir * 0.92 * dt;
        const x2 = e.x + Math.cos(e.sweepAngle) * 760;
        const y2 = e.y + Math.sin(e.sweepAngle) * 760;
        this.beams.push(E.createBeam(e.x, e.y, x2, y2, '#ff4f5e', 14, 0.08));
        const dirX = Math.cos(e.sweepAngle);
        const dirY = Math.sin(e.sweepAngle);
        const vx = p.x - e.x;
        const vy = p.y - e.y;
        const proj = vx * dirX + vy * dirY;
        const perp = Math.abs(vx * dirY - vy * dirX);
        if (proj > 0 && proj < 760 && perp <= p.radius + 10) {
          this.damagePlayer(e.damage * 1.1, true);
        }
        e.bossTimer -= dt;
        if (e.bossTimer <= 0) {
          e.sweepActive = false;
          e.bossTimer = 1.6;
        }
        return;
      }

      e.bossTimer -= dt * slowMult;
      if (e.bossTimer <= 0) {
        e.bossPhase = (e.bossPhase + 1) % 3;
        if (e.bossPhase === 0) {
          // 扇形重炮齐射
          const cnt = hpRatio < 0.5 ? 11 : 8;
          for (let i = 0; i < cnt; i++) {
            const a = toPlayer + (i - (cnt - 1) * 0.5) * 0.16;
            this.projectiles.push(E.createProjectile({
              x: e.x + Math.cos(a) * 44, y: e.y + Math.sin(a) * 44,
              vx: Math.cos(a) * 380, vy: Math.sin(a) * 380,
              radius: 7, damage: e.damage, fromPlayer: false, kind: 'enemy', color: '#ff5252', life: 2.2,
            }));
          }
          Audio.enemyShoot(true);
          e.bossTimer = hpRatio < 0.5 ? 1.55 : 2.1;
        } else if (e.bossPhase === 1) {
          // 迫击轰炸 + 召唤小队
          const strikes = hpRatio < 0.5 ? 4 : 2;
          for (let i = 0; i < strikes; i++) {
            const ox = (Math.random() - 0.5) * 200;
            const oy = (Math.random() - 0.5) * 200;
            this.mortars.push(E.createMortar(e.x, e.y, p.x + ox, p.y + oy, 90, e.damage * 1.35, false, '#ff4f5e', 1.25));
          }
          if (this.enemies.length < 18) {
            this.spawnEnemy('beetle', e.x + 80, e.y + 40, this.threatLevel);
            this.spawnEnemy('drone', e.x - 80, e.y - 40, this.threatLevel);
          }
          e.bossTimer = 2.4;
        } else {
          // 激光扫射预警
          e.sweepWindup = 0.85;
          e.sweepAngle = toPlayer - 0.72;
          e.sweepDir = 1;
          Audio.bossAlert();
        }
      }
    }

    updateProjectiles(dt, activeChunks) {
      const p = this.player;
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        pr.life -= dt;
        if (pr.life <= 0) {
          if (pr.kind === 'missile') this.triggerExplosion(pr.x, pr.y, pr.splash, pr.damage, true, '#ff9642', false);
          this.projectiles.splice(i, 1);
          continue;
        }

        // 飞弹追踪
        if (pr.homing > 0 && pr.fromPlayer) {
          let tgt = null;
          if (pr.targetId) {
            tgt = this.enemies.find((e) => e.id === pr.targetId) || null;
          }
          if (!tgt && this.enemies.length > 0) {
            let bestD = 420;
            for (const e of this.enemies) {
              const d = U.dist(pr.x, pr.y, e.x, e.y);
              if (d < bestD) { bestD = d; tgt = e; }
            }
            if (tgt) pr.targetId = tgt.id;
          }
          if (tgt) {
            const cur = Math.atan2(pr.vy, pr.vx);
            const spd = Math.min(640, Math.hypot(pr.vx, pr.vy) + 180 * dt);
            const want = Math.atan2(tgt.y - pr.y, tgt.x - pr.x);
            const next = U.lerpAngle(cur, want, Math.min(1, pr.homing * dt));
            pr.vx = Math.cos(next) * spd;
            pr.vy = Math.sin(next) * spd;
            pr.angle = next;
          }
          if (Math.random() < 0.7) {
            this.particles.push(E.createParticle({
              x: pr.x, y: pr.y, vx: 0, vy: 0,
              size: 4, endSize: 10, color: '#cbd5dc', alpha: 0.45, life: 0.32,
            }));
          }
        }

        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;

        // 检测岩石阻挡
        let hitWall = false;
        for (const ch of activeChunks) {
          for (const r of ch.rocks) {
            if (U.distSq(pr.x, pr.y, r.x, r.y) <= (r.r + pr.radius) * (r.r + pr.radius)) {
              hitWall = true;
              break;
            }
          }
          if (hitWall) break;
        }
        if (hitWall) {
          if (pr.splash > 0) {
            this.triggerExplosion(pr.x, pr.y, pr.splash, pr.damage * 0.55, pr.fromPlayer, pr.color, false);
          } else {
            this.spawnSparks(pr.x, pr.y, pr.color, 4);
          }
          this.projectiles.splice(i, 1);
          continue;
        }

        // 检测可摧毁道具
        let hitProp = false;
        for (const ch of activeChunks) {
          for (const prop of ch.props.slice()) {
            if (U.distSq(pr.x, pr.y, prop.x, prop.y) <= (prop.r + pr.radius) * (prop.r + pr.radius)) {
              this.damageProp(ch, prop, pr.damage, pr.fromPlayer);
              hitProp = true;
              break;
            }
          }
          if (hitProp) break;
        }
        if (hitProp) {
          if (pr.splash > 0) {
            this.triggerExplosion(pr.x, pr.y, pr.splash, pr.damage * 0.5, pr.fromPlayer, pr.color, false);
          }
          this.projectiles.splice(i, 1);
          continue;
        }

        // 命中判定
        if (pr.fromPlayer) {
          let consumed = false;
          for (const e of this.enemies.slice()) {
            if (pr.hitIds && pr.hitIds.has(e.id)) continue;
            if (U.distSq(pr.x, pr.y, e.x, e.y) <= (e.radius + pr.radius) * (e.radius + pr.radius)) {
              if (pr.splash > 0 && pr.kind === 'missile') {
                this.triggerExplosion(pr.x, pr.y, pr.splash, pr.damage, true, pr.color, false);
                consumed = true;
                break;
              }
              this.damageEnemy(e, pr.damage, pr.isCrit, pr.isThermal ? '#ff9f43' : '#fff');
              if (pr.splash > 0) {
                this.triggerExplosion(pr.x, pr.y, pr.splash, pr.damage * 0.45, true, pr.color, false, e.id);
              }
              // 连锁电弧触发
              if (p.stats.arcLevel > 0 && Math.random() < 0.35) {
                this.triggerArc(e, pr.damage * (0.45 + p.stats.arcLevel * 0.12), p.stats.arcLevel);
              }
              if (pr.pierce > 0) {
                pr.pierce--;
                if (!pr.hitIds) pr.hitIds = new Set();
                pr.hitIds.add(e.id);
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
            this.spawnSparks(pr.x, pr.y, pr.color, 5);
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
          this.triggerExplosion(m.tx, m.ty, m.radius, m.damage, m.fromPlayer, m.color, true);
          this.mortars.splice(i, 1);
        }
      }
    }

    triggerArc(originEnemy, dmg, jumps) {
      let current = originEnemy;
      const visited = new Set([originEnemy.id]);
      for (let j = 0; j < jumps; j++) {
        let next = null;
        let bestD = 185;
        for (const e of this.enemies) {
          if (visited.has(e.id)) continue;
          const d = U.dist(current.x, current.y, e.x, e.y);
          if (d < bestD) { bestD = d; next = e; }
        }
        if (!next) break;
        visited.add(next.id);
        this.beams.push(E.createBeam(current.x, current.y, next.x, next.y, '#7bf6ff', 4.5, 0.14));
        this.damageEnemy(next, dmg, false, '#7bf6ff');
        current = next;
      }
    }

    triggerExplosion(x, y, radius, damage, fromPlayer, color = '#ff8833', big = false, excludeId = null) {
      const p = this.player;
      const dToPlayer = U.dist(x, y, p.x, p.y);
      const distFactor = U.clamp(1 - dToPlayer / 1100, 0.1, 1);
      Audio.explosion(big ? 1.45 : radius / 60, distFactor);
      this.camera.shake = Math.max(this.camera.shake, (big ? 8 : 3.5) * distFactor);
      this.world.stampScorch(x, y, radius * 0.62, big ? 0.55 : 0.34);
      this.rings.push(E.createRing(x, y, radius, color, big ? 0.42 : 0.28, big ? 5 : 3));

      const count = big ? 20 : 9;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = U.randRange(60, radius * 3.4);
        this.particles.push(E.createParticle({
          x, y,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
          size: U.randRange(5, big ? 13 : 8),
          endSize: 1,
          color: i % 3 === 0 ? '#fff5c0' : color,
          glow: i % 2 === 0,
          life: U.randRange(0.24, big ? 0.58 : 0.38),
          drag: 0.9,
        }));
      }

      // 伤害敌军
      if (damage > 0) {
        for (const e of this.enemies.slice()) {
          if (e.id === excludeId) continue;
          if (U.dist(x, y, e.x, e.y) <= radius + e.radius) {
            if (fromPlayer || big) {
              this.damageEnemy(e, fromPlayer ? damage : damage * 0.9, false, '#ffbb66');
            }
          }
        }

        // 连锁引爆周围燃油桶 / 破坏掩体
        const activeChunks = this.world.getActiveChunks(x, y, 1, null);
        for (const ch of activeChunks) {
          for (const prop of ch.props.slice()) {
            if (U.dist(x, y, prop.x, prop.y) <= radius + prop.r) {
              this.damageProp(ch, prop, damage * 0.75, fromPlayer);
            }
          }
        }

        // 敌方爆炸伤害玩家
        if (!fromPlayer && dToPlayer <= radius + p.radius) {
          this.damagePlayer(damage, true);
        }
      }
    }

    damageProp(chunk, prop, dmg, fromPlayer) {
      prop.hp -= dmg;
      prop.hitFlash = 0.08;
      this.spawnSparks(prop.x, prop.y, '#ffd166', 3);
      if (prop.hp > 0) return;

      this.world.destroyProp(chunk, prop);
      this.world.stampRubble(prop.x, prop.y, prop.r * 1.4, prop.kind === 'crate' ? '#4e5459' : '#2e2926');

      if (prop.kind === 'barrel') {
        this.triggerExplosion(prop.x, prop.y, 128, 72, true, '#ff6b35', true);
      } else if (prop.kind === 'cryo') {
        Audio.cryo();
        this.rings.push(E.createRing(prop.x, prop.y, 165, '#6bf0ff', 0.45, 5));
        for (const e of this.enemies) {
          if (U.dist(prop.x, prop.y, e.x, e.y) <= 165 + e.radius) {
            e.slowTimer = 4.2;
            e.stunTimer = Math.max(e.stunTimer, 0.9);
            this.damageEnemy(e, 26, false, '#81ecec');
          }
        }
        UI.showToast('低温罐破裂：周围敌军冻结减速！', 1.4);
      } else if (prop.kind === 'supply_pod') {
        const st = this.world.getState(chunk.cx, chunk.cy);
        st.poiDone = true;
        if (chunk.poi) chunk.poi.done = true;
        Audio.relayCapture();
        this.pickups.push(E.createPickup('repair', prop.x - 14, prop.y, 45));
        this.pickups.push(E.createPickup('scrap', prop.x + 14, prop.y - 10, 28));
        this.pickups.push(E.createPickup('scrap', prop.x + 8, prop.y + 14, 28));
        UI.showToast('补给仓已开启：修复纳米包与合金已弹出', 2.0);
      } else if (prop.kind === 'wreck') {
        const st = this.world.getState(chunk.cx, chunk.cy);
        st.poiDone = true;
        if (chunk.poi) chunk.poi.done = true;
        Audio.levelUp();
        this.pickups.push(E.createPickup('core', prop.x, prop.y, 95));
        this.score += 180;
        UI.showToast('已回收机甲残骸核心！+180 积分', 2.2);
      } else if (fromPlayer) {
        if (Math.random() < 0.35) {
          this.pickups.push(E.createPickup('scrap', prop.x, prop.y, 8));
        }
        Audio.explosion(0.65, 0.6);
      }

      // 飞溅碎片
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * Math.PI * 2;
        this.particles.push(E.createParticle({
          x: prop.x, y: prop.y,
          vx: Math.cos(a) * U.randRange(60, 180),
          vy: Math.sin(a) * U.randRange(60, 180),
          size: U.randRange(4, 8), endSize: 2,
          color: prop.kind === 'cryo' ? '#81ecec' : prop.tint || '#707780',
          life: 0.55, drag: 0.9, kind: 'debris',
          angle: Math.random() * Math.PI, spin: U.randRange(-10, 10),
        }));
      }
    }

    damageEnemy(e, rawDmg, isCrit = false, color = '#ffffff') {
      if (e.hp <= 0) return;
      e.aggro = true;
      const dmg = Math.max(1, Math.round(rawDmg));
      e.hp -= dmg;
      e.hitFlash = 0.09;
      Audio.hitArmor();
      this.spawnSparks(e.x + U.randRange(-8, 8), e.y + U.randRange(-8, 8), color, isCrit ? 6 : 3);
      if (this.texts.length < 48) {
        this.texts.push(E.createText(
          e.x + U.randRange(-12, 12),
          e.y - e.radius - 6,
          isCrit ? `${dmg}!` : String(dmg),
          isCrit ? '#ffd166' : color,
          isCrit ? 18 : 13
        ));
      }

      if (e.hp <= 0) {
        this.onEnemyKilled(e);
      }
    }

    onEnemyKilled(e) {
      const idx = this.enemies.indexOf(e);
      if (idx !== -1) this.enemies.splice(idx, 1);

      this.kills++;
      this.score += e.score;
      if (this.player.stats.vampiric > 0) {
        this.player.hull = Math.min(this.player.maxHull, this.player.hull + this.player.stats.vampiric);
      }

      const isBoss = e.type === 'boss';
      this.triggerExplosion(e.x, e.y, isBoss ? 190 : e.radius * 2.1, 0, true, isBoss ? '#ffd166' : '#ff8c42', isBoss || e.type === 'goliath');
      if (isBoss) {
        this.hitstop = 0.09;
        this.bossesKilled++;
        this.activeBoss = null;
        if (e.bossChunkKey) {
          const [cx, cy] = e.bossChunkKey.split(',').map(Number);
          const st = this.world.getState(cx, cy);
          st.bossDead = true;
          st.poiDone = true;
        }
        Audio.relayCapture();
        UI.showBossBanner(`目标摧毁：${e.name} 已击破！+${e.score} 积分`, 3.8);
        for (let k = 0; k < 6; k++) {
          this.pickups.push(E.createPickup(k < 2 ? 'core' : 'scrap', e.x, e.y, k < 2 ? 90 : 35));
        }
        this.pickups.push(E.createPickup('repair', e.x, e.y, 65));
      } else {
        const dropCount = e.type === 'goliath' ? 4 : e.type === 'lancer' || e.type === 'turret' ? 2 : 1;
        for (let k = 0; k < dropCount; k++) {
          this.pickups.push(E.createPickup('scrap', e.x, e.y, Math.ceil(e.scrap / dropCount)));
        }
        if (Math.random() < (e.type === 'goliath' ? 0.65 : 0.08)) {
          this.pickups.push(E.createPickup('repair', e.x, e.y, 24));
        }
      }
    }

    damagePlayer(rawDmg, useInvuln = true) {
      const p = this.player;
      if (this.mode !== 'playing') return;
      if (useInvuln && p.invuln > 0) return;

      if (p.aegisTimer > 0) {
        Audio.hitShield();
        this.rings.push(E.createRing(p.x, p.y, p.radius + 32, '#ffd166', 0.22, 3));
        return;
      }

      let dmg = rawDmg;
      p.shieldDelay = 0;
      p.hitFlash = 0.08;
      if (p.shield > 0) {
        const absorbed = Math.min(p.shield, dmg);
        p.shield -= absorbed;
        dmg -= absorbed;
        Audio.playerHurt(true);
      }
      if (dmg > 0) {
        p.hull -= dmg;
        this.hurtVignette = Math.min(1, this.hurtVignette + 0.55);
        this.camera.shake = Math.max(this.camera.shake, 6.5);
        Audio.playerHurt(false);
      }

      if (p.hull <= 0) {
        p.hull = 0;
        this.triggerExplosion(p.x, p.y, 180, 0, true, '#ff6b35', true);
        this.mode = 'gameover';
        this.input.mouseLeft = false;
        this.input.mouseRight = false;
        UI.showGameOver();
        if (MG.Touch) MG.Touch.updateVisibility();
      }
    }

    updatePickups(dt) {
      const p = this.player;
      for (let i = this.pickups.length - 1; i >= 0; i--) {
        const pk = this.pickups[i];
        pk.life -= dt;
        if (pk.life <= 0) { this.pickups.splice(i, 1); continue; }
        pk.vx *= Math.pow(0.08, dt);
        pk.vy *= Math.pow(0.08, dt);
        const d = U.dist(pk.x, pk.y, p.x, p.y);
        if (d < p.stats.magnetRange) {
          const pull = (1 - d / p.stats.magnetRange) * 680 + 180;
          pk.vx = ((p.x - pk.x) / (d || 1)) * pull;
          pk.vy = ((p.y - pk.y) / (d || 1)) * pull;
        }
        pk.x += pk.vx * dt;
        pk.y += pk.vy * dt;

        if (d < p.radius + 16) {
          Audio.pickup();
          p.squash = 1.12;
          if (pk.kind === 'repair') {
            p.hull = Math.min(p.maxHull, p.hull + pk.value);
            this.texts.push(E.createText(p.x, p.y - 26, `+${pk.value} 装甲`, '#58d68d', 14));
          } else {
            this.addXp(pk.value);
            if (pk.kind === 'core') {
              this.score += 120;
              this.texts.push(E.createText(p.x, p.y - 30, `核心 +${pk.value}`, '#ffd166', 16));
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
        pt.angle += pt.spin * dt;
      }
      // 粒子上限防止大规模混战降帧
      if (this.particles.length > 260) {
        this.particles.splice(0, this.particles.length - 260);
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
        const spd = U.randRange(90, 240);
        this.particles.push(E.createParticle({
          x, y,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
          size: 3, endSize: 0.8,
          color, glow: true, life: U.randRange(0.14, 0.28), kind: 'spark', drag: 0.88,
        }));
      }
    }

    spawnDust(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        this.particles.push(E.createParticle({
          x, y,
          vx: Math.cos(a) * U.randRange(18, 46),
          vy: Math.sin(a) * U.randRange(18, 46),
          size: 5, endSize: 12,
          color, alpha: 0.45, life: 0.4, drag: 0.92,
        }));
      }
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    MG.game = new Game();
  });
})(window.MG);
