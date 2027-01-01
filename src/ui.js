window.MG = window.MG || {};

(function (MG) {
  'use strict';

  const { U, C } = MG;
  const BEST_KEY = 'iron_horizon_best_v1';

  const UI = {
    els: {},
    toastTimer: 0,
    bannerTimer: 0,
    currentChoices: [],

    init(game) {
      this.game = game;
      const ids = [
        'hud', 'title-screen', 'levelup-screen', 'pause-screen', 'map-screen', 'gameover-screen',
        'chassis-grid', 'seed-input', 'btn-rand-seed', 'btn-deploy', 'best-record',
        'hull-text', 'hull-fill', 'hull-ghost', 'shield-text', 'shield-fill',
        'heat-label', 'heat-text', 'heat-fill', 'lvl-text', 'scrap-text', 'xp-fill',
        'biome-name', 'coord-text', 'dist-text', 'threat-badge', 'time-text', 'kills-text', 'score-text',
        'boss-hud', 'boss-name', 'boss-hp-text', 'boss-hp-fill',
        'capture-hud', 'capture-label', 'capture-pct', 'capture-fill',
        'radar-canvas', 'seed-hud', 'btn-map', 'btn-audio', 'btn-pause',
        'upgrades-strip', 'name-lmb', 'name-rmb', 'name-skill',
        'cd-rmb', 'cdt-rmb', 'cd-dash', 'cdt-dash', 'cd-skill', 'cdt-skill',
        'slot-rmb', 'slot-dash', 'slot-skill',
        'damage-vignette', 'heat-vignette', 'emp-flash',
        'toast', 'boss-banner',
        'levelup-title', 'upgrade-cards',
        'pause-stats', 'btn-resume', 'btn-restart-pause', 'btn-menu-pause',
        'map-seed-label', 'sector-map-canvas', 'btn-close-map',
        'gameover-stats', 'gameover-new-best', 'btn-redeploy', 'btn-redeploy-new', 'btn-menu-over',
      ];
      ids.forEach((id) => (this.els[id] = document.getElementById(id)));

      this.buildChassisCards();
      this.refreshBestRecord();
      this.bindEvents();
    },

    buildChassisCards() {
      const grid = this.els['chassis-grid'];
      grid.innerHTML = '';
      this.previewCanvases = [];
      C.CHASSIS.forEach((ch) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'chassis-card' + (ch.id === this.game.selectedChassis ? ' selected' : '');
        card.dataset.id = ch.id;
        card.innerHTML = `
          <div class="chassis-preview-wrap">
            <canvas class="chassis-preview" width="240" height="128"></canvas>
            <span class="chassis-code-badge">${ch.code}</span>
          </div>
          <div class="chassis-head">
            <span class="chassis-name">${ch.name}</span>
          </div>
          <div class="chassis-role">${ch.role}</div>
          <div class="chassis-stats">
            <div class="mini-stat"><span>装甲</span><div class="mini-bar"><i style="width:${ch.statBars.hp}%;background:#58d68d"></i></div></div>
            <div class="mini-stat"><span>机动</span><div class="mini-bar"><i style="width:${ch.statBars.spd}%;background:#4cd4f0"></i></div></div>
            <div class="mini-stat"><span>火力</span><div class="mini-bar"><i style="width:${ch.statBars.fire}%;background:#f5a623"></i></div></div>
          </div>
          <div class="chassis-weapons">
            <div>主：${ch.primaryName} · 副：${ch.secondaryName}</div>
            <div>技：${ch.skillName}</div>
          </div>
        `;
        const pCanvas = card.querySelector('.chassis-preview');
        this.previewCanvases.push({ canvas: pCanvas, chassis: ch });
        card.addEventListener('click', () => {
          MG.Audio.click();
          this.game.selectChassis(ch.id);
          Array.from(grid.children).forEach((el) => el.classList.toggle('selected', el.dataset.id === ch.id));
        });
        grid.appendChild(card);
      });
    },

    updateChassisPreviews(time) {
      if (!this.previewCanvases || this.game.mode !== 'title') return;
      for (const item of this.previewCanvases) {
        MG.R.drawHangarPreview(
          item.canvas,
          item.chassis,
          time,
          item.chassis.id === this.game.selectedChassis
        );
      }
    },

    bindEvents() {
      this.els['btn-rand-seed'].addEventListener('click', () => {
        MG.Audio.click();
        const code = Math.floor(100000 + Math.random() * 899999).toString();
        this.els['seed-input'].value = code;
        this.game.previewNewSeed(code);
      });

      this.els['btn-deploy'].addEventListener('click', () => {
        MG.Audio.click();
        this.game.startNewRun(this.els['seed-input'].value.trim() || null);
      });

      this.els['btn-audio'].addEventListener('click', () => {
        MG.Audio.init();
        const muted = MG.Audio.toggleMute();
        this.els['btn-audio'].textContent = muted ? '静音' : '音效';
        this.els['btn-audio'].classList.toggle('active-off', muted);
      });

      this.els['btn-pause'].addEventListener('click', () => {
        MG.Audio.click();
        this.game.togglePause();
      });

      this.els['btn-map'].addEventListener('click', () => {
        MG.Audio.click();
        this.game.toggleMap();
      });

      this.els['btn-close-map'].addEventListener('click', () => {
        MG.Audio.click();
        this.game.toggleMap(false);
      });

      this.els['btn-resume'].addEventListener('click', () => {
        MG.Audio.click();
        this.game.togglePause(false);
      });

      this.els['btn-restart-pause'].addEventListener('click', () => {
        MG.Audio.click();
        this.game.startNewRun(String(this.game.world.seed));
      });

      this.els['btn-menu-pause'].addEventListener('click', () => {
        MG.Audio.click();
        this.game.returnToTitle();
      });

      this.els['btn-redeploy'].addEventListener('click', () => {
        MG.Audio.click();
        this.game.startNewRun(String(this.game.world.seed));
      });

      this.els['btn-redeploy-new'].addEventListener('click', () => {
        MG.Audio.click();
        this.els['seed-input'].value = '';
        this.game.startNewRun(null);
      });

      this.els['btn-menu-over'].addEventListener('click', () => {
        MG.Audio.click();
        this.game.returnToTitle();
      });

      // 点击战术全图设置/清除自定义航点
      this.els['sector-map-canvas'].addEventListener('click', (ev) => {
        const c = this.els['sector-map-canvas'];
        const v = c._mapView;
        if (!v || !this.game.world) return;
        const rect = c.getBoundingClientRect();
        const mx = ((ev.clientX - rect.left) / rect.width) * v.w;
        const my = ((ev.clientY - rect.top) / rect.height) * v.h;
        const wx = v.cx + (mx - v.w * 0.5) / v.scale;
        const wy = v.cy + (my - v.h * 0.5) / v.scale;
        if (this.game.world.waypoint && U.dist(wx, wy, this.game.world.waypoint.x, this.game.world.waypoint.y) < 180) {
          this.game.world.waypoint = null;
          this.showToast('已清除战术航点');
        } else {
          this.game.world.waypoint = { x: wx, y: wy };
          this.showToast(`航点已设定 (${Math.round(wx / C.PX_PER_METER)}, ${Math.round(wy / C.PX_PER_METER)})`);
        }
        MG.Audio.click();
        MG.R.renderSectorMap(c, this.game);
      });
    },

    loadBest() {
      try {
        const raw = localStorage.getItem(BEST_KEY);
        return raw ? JSON.parse(raw) : { score: 0, dist: 0, kills: 0, bosses: 0 };
      } catch (e) {
        return { score: 0, dist: 0, kills: 0, bosses: 0 };
      }
    },

    saveBest(stats) {
      const prev = this.loadBest();
      let isNew = false;
      const next = { ...prev };
      if (stats.score > prev.score) { next.score = stats.score; isNew = true; }
      if (stats.dist > prev.dist) next.dist = stats.dist;
      if (stats.kills > prev.kills) next.kills = stats.kills;
      if (stats.bosses > prev.bosses) next.bosses = stats.bosses;
      try {
        localStorage.setItem(BEST_KEY, JSON.stringify(next));
      } catch (e) {}
      this.refreshBestRecord();
      return isNew;
    },

    refreshBestRecord() {
      const b = this.loadBest();
      this.els['best-record'].textContent = b.score > 0
        ? `最高战绩：${b.score} 分 · 最远 ${b.dist}m · 击毁 ${b.kills} · 领主 ${b.bosses}`
        : '首次远征：暂无历史战绩';
    },

    setMode(mode) {
      this.els['title-screen'].classList.toggle('hidden', mode !== 'title');
      this.els['hud'].classList.toggle('hidden', mode === 'title');
      this.els['levelup-screen'].classList.toggle('hidden', mode !== 'levelup');
      this.els['pause-screen'].classList.toggle('hidden', mode !== 'pause');
      this.els['map-screen'].classList.toggle('hidden', mode !== 'map');
      this.els['gameover-screen'].classList.toggle('hidden', mode !== 'gameover');

      if (mode === 'playing' && this.game.player) {
        const ch = this.game.player.chassis;
        this.els['name-lmb'].textContent = ch.primaryName;
        this.els['name-rmb'].textContent = ch.secondaryName;
        this.els['name-skill'].textContent = ch.skillName;
        this.els['seed-hud'].textContent = `#${this.game.world.seed}`;
        const tsec = document.getElementById('tname-sec');
        const tskill = document.getElementById('tname-skill');
        if (tsec) tsec.textContent = ch.secondaryName.slice(0, 2);
        if (tskill) tskill.textContent = ch.skillName.slice(0, 2);
        this.refreshUpgradesStrip();
        this.refreshWeaponDock();
      } else if (mode === 'pause') {
        this.fillSummary(this.els['pause-stats']);
      } else if (mode === 'map') {
        this.els['map-seed-label'].textContent = `种子 #${this.game.world.seed}`;
        MG.R.renderSectorMap(this.els['sector-map-canvas'], this.game);
      }
    },

    showLevelUp(choices) {
      this.currentChoices = choices;
      this.els['levelup-title'].textContent = `等级提升 LV ${this.game.player.level}`;
      const wrap = this.els['upgrade-cards'];
      wrap.innerHTML = '';
      choices.forEach((upg, idx) => {
        const rar = C.RARITY[upg.rarity];
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `upgrade-card ${upg.rarity}`;
        if (upg.isWeapon) {
          card.innerHTML = `
            <div class="upg-top">
              <span class="upg-hotkey">${idx + 1}</span>
              <span class="upg-rarity">${rar.label} · 武装</span>
            </div>
            <div class="upg-icon">${upg.icon}</div>
            <div class="upg-name">${upg.name}</div>
            <div class="upg-desc">${upg.desc}</div>
            <div class="upg-stack">${upg.badge}</div>
          `;
        } else {
          const stack = this.game.player.upgrades[upg.id] || 0;
          card.innerHTML = `
            <div class="upg-top">
              <span class="upg-hotkey">${idx + 1}</span>
              <span class="upg-rarity">${rar.label}</span>
            </div>
            <div class="upg-icon">${upg.icon}</div>
            <div class="upg-name">${upg.name}</div>
            <div class="upg-desc">${upg.desc}</div>
            <div class="upg-stack">当前层数：${stack} / ${upg.max}</div>
          `;
        }
        card.addEventListener('click', () => {
          MG.Audio.click();
          this.game.pickUpgrade(idx);
        });
        wrap.appendChild(card);
      });
      this.setMode('levelup');
    },

    refreshWeaponDock() {
      const dock = document.getElementById('weapon-dock');
      if (!dock || !this.game.player) return;
      dock.innerHTML = '';
      for (let i = 0; i < C.MAX_WEAPONS; i++) {
        const w = this.game.player.weapons[i];
        const slot = document.createElement('div');
        if (w) {
          const def = C.WEAPONS[w.id];
          const col = C.TIER_COLORS[w.tier] || '#c4d0dc';
          slot.className = 'wd-slot filled';
          slot.style.borderColor = col;
          slot.innerHTML = `<span style="color:${col}">${def.short}</span><small style="color:${col}">${C.TIER_LABELS[w.tier]}</small>`;
        } else {
          slot.className = 'wd-slot empty';
          slot.innerHTML = `<span>+</span>`;
        }
        dock.appendChild(slot);
      }
    },

    refreshUpgradesStrip() {
      const strip = this.els['upgrades-strip'];
      strip.innerHTML = '';
      if (!this.game.player) return;
      const entries = Object.entries(this.game.player.upgrades);
      entries.forEach(([id, count]) => {
        const def = C.UPGRADES.find((u) => u.id === id);
        if (!def) return;
        const chip = document.createElement('div');
        chip.className = `upg-chip ${def.rarity}`;
        chip.textContent = `${def.icon} ${def.name} ×${count}`;
        strip.appendChild(chip);
      });
    },

    showGameOver() {
      const stats = this.getSummaryData();
      const isNew = this.saveBest(stats);
      this.fillSummary(this.els['gameover-stats']);
      this.els['gameover-new-best'].classList.toggle('hidden', !isNew);
      this.setMode('gameover');
    },

    getSummaryData() {
      const g = this.game;
      return {
        score: g.score,
        dist: Math.round(g.maxDistMeters),
        kills: g.kills,
        bosses: g.bossesKilled,
        relays: g.relaysCaptured,
        level: g.player ? g.player.level : 1,
        time: g.elapsed,
      };
    },

    fillSummary(container) {
      const s = this.getSummaryData();
      container.innerHTML = `
        <div class="summary-item"><label>最终积分</label><b class="gold">${s.score}</b></div>
        <div class="summary-item"><label>最远探索距离</label><b>${s.dist}m</b></div>
        <div class="summary-item"><label>击毁敌军</label><b>${s.kills}</b></div>
        <div class="summary-item"><label>击败领主</label><b>${s.bosses}</b></div>
        <div class="summary-item"><label>同步中继塔</label><b>${s.relays}</b></div>
        <div class="summary-item"><label>机体等级 / 用时</label><b>LV${s.level} · ${U.formatTime(s.time)}</b></div>
      `;
    },

    showToast(msg, dur = 2.4) {
      this.els['toast'].textContent = msg;
      this.els['toast'].classList.remove('hidden');
      this.toastTimer = dur;
    },

    showBossBanner(msg, dur = 3.2) {
      this.els['boss-banner'].textContent = msg;
      this.els['boss-banner'].classList.remove('hidden');
      this.bannerTimer = dur;
    },

    triggerEmpFlash() {
      const el = this.els['emp-flash'];
      el.classList.remove('hidden');
      el.style.opacity = '0.8';
      setTimeout(() => {
        el.style.opacity = '0';
        setTimeout(() => el.classList.add('hidden'), 200);
      }, 60);
    },

    updateHud(dt) {
      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) this.els['toast'].classList.add('hidden');
      }
      if (this.bannerTimer > 0) {
        this.bannerTimer -= dt;
        if (this.bannerTimer <= 0) this.els['boss-banner'].classList.add('hidden');
      }

      const g = this.game;
      const p = g.player;
      if (!p) return;

      const hullPct = U.clamp((p.hull / p.maxHull) * 100, 0, 100);
      const ghostPct = U.clamp((p.hullGhost / p.maxHull) * 100, 0, 100);
      const shieldPct = U.clamp((p.shield / p.maxShield) * 100, 0, 100);
      const heatPct = U.clamp((p.heat / p.heatCap) * 100, 0, 100);
      const xpPct = U.clamp((p.xp / p.xpNext) * 100, 0, 100);

      this.els['hull-text'].textContent = `${Math.ceil(p.hull)} / ${Math.round(p.maxHull)}`;
      this.els['hull-fill'].style.width = `${hullPct}%`;
      this.els['hull-ghost'].style.width = `${ghostPct}%`;
      this.els['shield-text'].textContent = `${Math.ceil(p.shield)} / ${Math.round(p.maxShield)}`;
      this.els['shield-fill'].style.width = `${shieldPct}%`;
      this.els['heat-text'].textContent = p.overheated ? '过热!' : `${Math.round(heatPct)}%`;
      this.els['heat-label'].textContent = p.overheated ? '过热冷却 OVERHEAT' : heatPct >= 70 && heatPct < 96 ? '高温增伤 THERMAL+' : '热量 HEAT';
      this.els['heat-label'].classList.toggle('heat-overheat', p.overheated);
      this.els['heat-fill'].style.width = `${heatPct}%`;

      this.els['lvl-text'].textContent = p.level;
      this.els['scrap-text'].textContent = `合金 ${p.scrap}`;
      this.els['xp-fill'].style.width = `${xpPct}%`;

      const mx = Math.round(p.x / C.PX_PER_METER);
      const my = Math.round(p.y / C.PX_PER_METER);
      const dm = Math.round(Math.hypot(p.x, p.y) / C.PX_PER_METER);
      this.els['biome-name'].textContent = g.currentBiome ? g.currentBiome.name : '铁锈荒原';
      this.els['biome-name'].style.borderColor = g.currentBiome ? g.currentBiome.accent : '#f5a623';
      this.els['coord-text'].textContent = `${mx}, ${my}`;
      this.els['dist-text'].textContent = `距基地 ${dm}m`;
      this.els['threat-badge'].textContent = `威胁 ${U.roman(g.threatLevel)}`;
      this.els['time-text'].textContent = U.formatTime(g.elapsed);
      this.els['kills-text'].textContent = `击毁 ${g.kills}`;
      this.els['score-text'].textContent = g.score;

      // 冷却遮罩
      const setCd = (barEl, txtEl, slotEl, rem, max) => {
        const cooling = rem > 0.05;
        const pct = max > 0 ? U.clamp((rem / max) * 100, 0, 100) : 0;
        barEl.style.height = `${pct}%`;
        txtEl.textContent = cooling ? rem.toFixed(1) : '';
        slotEl.classList.toggle('ready', !cooling);
        slotEl.classList.toggle('cooling', cooling);
      };
      setCd(this.els['cd-rmb'], this.els['cdt-rmb'], this.els['slot-rmb'], p.secondaryTimer, p.secondaryCd);
      setCd(this.els['cd-dash'], this.els['cdt-dash'], this.els['slot-dash'], p.dashCharges > 0 ? 0 : p.dashRecharge, p.dashCd);
      setCd(this.els['cd-skill'], this.els['cdt-skill'], this.els['slot-skill'], p.skillTimer, p.skillCd);

      // 暗角警告
      const dmgAlpha = hullPct < 35 ? (1 - hullPct / 35) * 0.7 : 0;
      const dmgV = this.els['damage-vignette'];
      dmgV.classList.toggle('hidden', dmgAlpha <= 0.02 && g.hurtVignette <= 0.02);
      dmgV.style.opacity = Math.min(1, Math.max(dmgAlpha, g.hurtVignette)).toFixed(2);

      const heatAlpha = p.overheated ? 0.65 : heatPct > 78 ? (heatPct - 78) / 35 : 0;
      const heatV = this.els['heat-vignette'];
      heatV.classList.toggle('hidden', heatAlpha <= 0.02);
      heatV.style.opacity = heatAlpha.toFixed(2);

      // 领主血条
      if (g.activeBoss) {
        this.els['boss-hud'].classList.remove('hidden');
        this.els['boss-name'].textContent = g.activeBoss.name;
        this.els['boss-hp-text'].textContent = `${Math.max(0, Math.ceil(g.activeBoss.hp))} / ${g.activeBoss.maxHp}`;
        this.els['boss-hp-fill'].style.width = `${Math.max(0, (g.activeBoss.hp / g.activeBoss.maxHp) * 100)}%`;
      } else {
        this.els['boss-hud'].classList.add('hidden');
      }

      // 中继占领条
      if (g.capturingPoi) {
        this.els['capture-hud'].classList.remove('hidden');
        const pct = Math.round(g.capturingPoi.progress * 100);
        this.els['capture-pct'].textContent = `${pct}%`;
        this.els['capture-fill'].style.width = `${pct}%`;
      } else {
        this.els['capture-hud'].classList.add('hidden');
      }

      // 雷达刷新
      MG.R.renderRadar(this.els['radar-canvas'], g);
      if (MG.Touch) MG.Touch.updateHud();
    },
  };

  MG.UI = UI;
})(window.MG);
