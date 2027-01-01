window.MG = window.MG || {};

(function (MG) {
  'use strict';

  const { U, C, E, R } = MG;
  const BEST_KEY = 'iron_horizon_v33_best';

  const UI = {
    els: {},
    statsTab: 'primary',
    toastTimer: 0,
    previewCanvases: [],

    init(game) {
      this.game = game;
      const ids = [
        'hud', 'title-screen', 'crate-screen', 'levelup-screen', 'shop-screen', 'inspect-modal', 'pause-screen', 'gameover-screen',
        'damage-vignette', 'emp-flash', 'toast',
        'hp-ghost', 'hp-fill', 'hp-text', 'xp-fill', 'lvl-text', 'coin-text', 'crate-badge', 'buff-badge',
        'danger-badge', 'wave-label', 'timer-text', 'boss-hud', 'boss-name', 'boss-hp-fill',
        'event-hud', 'event-label', 'event-bar-fill',
        'btn-pause', 'pc-dash-cd', 'pc-skill-name', 'pc-skill-cd', 'pc-ult-name', 'pc-ult-cd',
        'danger-pills', 'danger-desc', 'chassis-grid', 'best-record', 'btn-deploy',
        'crate-title', 'crate-coins', 'crate-card-wrap', 'btn-crate-take', 'btn-crate-sell',
        'levelup-title', 'lvl-coins', 'btn-lvl-reroll', 'lvl-reroll-cost', 'levelup-cards',
        'shop-title', 'harvest-note', 'shop-coins', 'btn-shop-reroll', 'shop-reroll-cost',
        'shop-offers', 'weapon-count-txt', 'shop-weapons-grid', 'item-count-txt', 'shop-items-grid',
        'tab-primary', 'tab-secondary', 'stats-list', 'elite-forecast', 'btn-next-wave',
        'inspect-content',
        'btn-audio', 'btn-touch-toggle', 'pause-stats', 'btn-resume', 'btn-restart-pause', 'btn-menu-pause',
        'gameover-title', 'gameover-sub', 'gameover-stats', 'btn-endless', 'btn-redeploy', 'btn-menu-over',
      ];
      ids.forEach((id) => { this.els[id] = document.getElementById(id); });

      this.buildDangerPills();
      this.buildChassisCards();
      this.refreshBest();
      this.bindEvents();
    },

    buildDangerPills() {
      const wrap = this.els['danger-pills'];
      if (!wrap) return;
      wrap.innerHTML = '';
      C.DANGERS.forEach((d) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'danger-pill' + (d.lv === this.game.selectedDanger ? ' active' : '');
        btn.dataset.lv = d.lv;
        btn.textContent = d.name;
        btn.addEventListener('click', () => {
          MG.Audio.click();
          this.game.selectDanger(d.lv);
          Array.from(wrap.children).forEach((el) => el.classList.toggle('active', Number(el.dataset.lv) === d.lv));
          this.updateDangerDesc(d.lv);
        });
        wrap.appendChild(btn);
      });
      this.updateDangerDesc(this.game.selectedDanger);
    },

    updateDangerDesc(lv) {
      const d = C.DANGERS.find((x) => x.lv === lv) || C.DANGERS[0];
      if (this.els['danger-desc']) {
        this.els['danger-desc'].textContent = `${d.sub}：${d.desc}`;
      }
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
        const traitsHtml = ch.traits
          .map((t) => `<div class="${t.pos ? 'pos-txt' : 'neg-txt'}">${t.text}</div>`)
          .join('');
        card.innerHTML = `
          <canvas class="chassis-preview" width="220" height="96"></canvas>
          <div class="chassis-title-row">
            <span class="chassis-name">${ch.name}</span>
            <span class="chassis-sub">${ch.sub}</span>
          </div>
          <div class="trait-list">${traitsHtml}</div>
          <div class="chassis-skill-line">技能：<b>${ch.skill.name}</b>（${ch.skill.desc}）</div>
        `;
        this.previewCanvases.push({ canvas: card.querySelector('.chassis-preview'), chassis: ch });
        card.addEventListener('click', () => {
          MG.Audio.click();
          this.game.selectChassis(ch.id);
          Array.from(grid.children).forEach((el) => el.classList.toggle('selected', el.dataset.id === ch.id));
        });
        grid.appendChild(card);
      });
    },

    updateChassisPreviews(time) {
      if (this.game.mode !== 'title') return;
      for (const item of this.previewCanvases) {
        R.drawHangarPreview(item.canvas, item.chassis, time, item.chassis.id === this.game.selectedChassis);
      }
    },

    bindEvents() {
      this.els['btn-deploy'].addEventListener('click', () => {
        MG.Audio.click();
        this.game.startNewRun();
      });

      this.els['btn-pause'].addEventListener('click', () => {
        MG.Audio.click();
        this.game.togglePause();
      });

      this.els['btn-resume'].addEventListener('click', () => {
        MG.Audio.click();
        this.game.togglePause(false);
      });

      this.els['btn-restart-pause'].addEventListener('click', () => {
        MG.Audio.click();
        this.game.startNewRun();
      });

      this.els['btn-menu-pause'].addEventListener('click', () => {
        MG.Audio.click();
        this.game.returnToTitle();
      });

      this.els['btn-audio'].addEventListener('click', () => {
        MG.Audio.init();
        const muted = MG.Audio.toggleMute();
        this.els['btn-audio'].textContent = muted ? '音效：关' : '音效：开';
      });

      this.els['btn-touch-toggle'].addEventListener('click', () => {
        MG.Audio.click();
        if (MG.Touch) {
          const on = MG.Touch.toggleManual();
          this.els['btn-touch-toggle'].textContent = on ? '触控：开' : '触控：关';
        }
      });

      this.els['btn-crate-take'].addEventListener('click', () => {
        this.game.resolveCrate(true);
      });

      this.els['btn-crate-sell'].addEventListener('click', () => {
        this.game.resolveCrate(false);
      });

      this.els['btn-lvl-reroll'].addEventListener('click', () => {
        this.game.rerollLevelUp();
      });

      this.els['btn-shop-reroll'].addEventListener('click', () => {
        this.game.rerollShop();
      });

      this.els['btn-next-wave'].addEventListener('click', () => {
        MG.Audio.click();
        this.game.startNextWave();
      });

      this.els['tab-primary'].addEventListener('click', () => {
        MG.Audio.click();
        this.statsTab = 'primary';
        this.els['tab-primary'].classList.add('active');
        this.els['tab-secondary'].classList.remove('active');
        this.renderStatsPanel();
      });

      this.els['tab-secondary'].addEventListener('click', () => {
        MG.Audio.click();
        this.statsTab = 'secondary';
        this.els['tab-secondary'].classList.add('active');
        this.els['tab-primary'].classList.remove('active');
        this.renderStatsPanel();
      });

      this.els['inspect-modal'].addEventListener('click', (e) => {
        if (e.target === this.els['inspect-modal']) {
          MG.Audio.click();
          this.closeInspect();
        }
      });

      this.els['btn-endless'].addEventListener('click', () => {
        MG.Audio.click();
        this.game.continueEndless();
      });

      this.els['btn-redeploy'].addEventListener('click', () => {
        MG.Audio.click();
        this.game.startNewRun();
      });

      this.els['btn-menu-over'].addEventListener('click', () => {
        MG.Audio.click();
        this.game.returnToTitle();
      });
    },

    setMode(mode) {
      this.els['title-screen'].classList.toggle('hidden', mode !== 'title');
      this.els['hud'].classList.toggle('hidden', mode !== 'playing');
      this.els['crate-screen'].classList.toggle('hidden', mode !== 'crate');
      this.els['levelup-screen'].classList.toggle('hidden', mode !== 'levelup');
      this.els['shop-screen'].classList.toggle('hidden', mode !== 'shop');
      this.els['pause-screen'].classList.toggle('hidden', mode !== 'pause');
      this.els['gameover-screen'].classList.toggle('hidden', mode !== 'gameover');
      if (mode !== 'shop') this.closeInspect();

      if (mode === 'playing' && this.game.player) {
        const ch = this.game.player.chassis;
        const skName = ch.skill.name;
        this.els['pc-skill-name'].textContent = skName;
        this.els['pc-ult-name'].textContent = ch.ult ? ch.ult.name : '必杀';
        this.els['danger-badge'].textContent = `危险 ${this.game.danger.lv}`;
        const tsk = document.getElementById('tname-skill');
        if (tsk) tsk.textContent = skName.slice(0, 2);
      } else if (mode === 'pause') {
        this.renderPauseStats();
      } else if (mode === 'shop') {
        this.renderShop();
      }
    },

    // ================= 战利品军械宝箱开启 =================
    renderCrate(crate) {
      const p = this.game.player;
      const def = crate.def;
      const rem = p.pendingCrates;
      this.els['crate-title'].textContent = rem > 0 ? `开启战利品军械箱（剩余 ${rem + 1} 个）` : '开启战利品军械箱！';
      this.els['crate-coins'].textContent = p.coins;
      this.els['btn-crate-sell'].textContent = `折算合金 (+${crate.sellVal})`;

      const mult = 1 + (crate.cursed ? 0.35 : 0);
      let lines = '';
      if (def.stats) {
        Object.entries(def.stats).forEach(([k, v]) => {
          const val = v > 0 ? Math.round(v * mult) : v;
          lines += this.formatStatMod(k, val);
        });
      }
      const eff = this.formatItemEffect(def, p);
      const wrap = this.els['crate-card-wrap'];
      wrap.style.borderColor = crate.cursed ? '#c084fc' : C.TIER_BORDER[def.tier];
      wrap.innerHTML = `
        <div class="inspect-head">
          <canvas class="inspect-icon" width="56" height="56"></canvas>
          <div>
            <div class="inspect-name" style="color:${C.TIER_COLORS[def.tier]}">${def.name}</div>
            <div class="inspect-tags">${C.TIER_NAMES[def.tier]}道具${crate.cursed ? ' · 紫焰侵蚀' : ''}</div>
          </div>
        </div>
        <div class="inspect-lines">
          ${lines}
          ${eff ? `<div style="margin-top:3px">${eff}</div>` : ''}
          ${crate.cursed ? `<div class="curse-line">+${crate.curseVal} 诅咒（正面属性 +35%）</div>` : ''}
        </div>
      `;
      R.renderIconCanvas(wrap.querySelector('.inspect-icon'), 'item', def.icon, def.tier, crate.cursed);
    },

    // ================= 升级 4 选 1 =================
    renderLevelUp(choices, rerollCost) {
      const p = this.game.player;
      this.els['levelup-title'].textContent = `升级（LV.${p.level}）— 选择一项属性强化`;
      this.els['lvl-coins'].textContent = p.coins;
      this.els['lvl-reroll-cost'].textContent = rerollCost;
      this.els['btn-lvl-reroll'].classList.toggle('poor', p.coins < rerollCost);

      const grid = this.els['levelup-cards'];
      grid.innerHTML = '';
      choices.forEach((ch, idx) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'lvl-card';
        card.style.borderColor = C.TIER_BORDER[ch.tier];
        const unit = ch.meta.pct ? '%' : '';
        card.innerHTML = `
          <div class="lvl-card-head">
            <div class="lvl-icon" style="color:${ch.meta.color}">${ch.meta.icon}</div>
            <div>
              <div class="lvl-name">${ch.name}</div>
              <div class="lvl-tier" style="color:${C.TIER_COLORS[ch.tier]}">${C.TIER_NAMES[ch.tier]}</div>
            </div>
          </div>
          <div class="lvl-gain">+${ch.val}${unit} ${ch.meta.label.replace(/^%/, '')}</div>
        `;
        card.addEventListener('click', () => {
          MG.Audio.click();
          this.game.pickLevelChoice(idx);
        });
        grid.appendChild(card);
      });
    },

    // ================= 军械商店 =================
    renderShop() {
      const g = this.game;
      const p = g.player;
      if (!p) return;

      this.els['shop-title'].textContent = `军械商店（第 ${g.wave} 波完成）`;
      this.els['harvest-note'].textContent = g.lastHarvestGain > 0 ? `收获 +${g.lastHarvestGain} 合金` : '';
      this.els['shop-coins'].textContent = p.coins;
      this.els['shop-reroll-cost'].textContent = g.shopRerollCost;
      this.els['btn-shop-reroll'].classList.toggle('poor', p.coins < g.shopRerollCost);
      this.els['btn-next-wave'].textContent = `出发（第 ${g.wave + 1} 波）`;

      this.renderShopOffers();
      this.renderInventoryDecks();
      this.renderStatsPanel();
      this.renderEliteForecast();
    },

    formatStatMod(key, val) {
      const meta = C.STAT_MAP[key];
      if (!meta || !val) return '';
      const sign = val > 0 ? '+' : '';
      const unit = meta.pct ? '%' : '';
      const cls = val > 0 ? 'pos-txt' : 'neg-txt';
      return `<div class="${cls}">${sign}${val}${unit} ${meta.label.replace(/^%/, '')}</div>`;
    },

    renderShopOffers() {
      const g = this.game;
      const p = g.player;
      const wrap = this.els['shop-offers'];
      wrap.innerHTML = '';

      g.shopOffers.forEach((of, idx) => {
        const card = document.createElement('div');
        card.className = 'shop-card' + (of.cursed ? ' cursed' : '') + (of.sold ? ' sold' : '');
        card.style.borderColor = C.TIER_BORDER[of.tier] || '#525663';

        if (of.kind === 'weapon') {
          const tempInst = E.makeWeaponInstance(of.itemId, of.tier, of.cursed);
          tempInst.curseBoost = of.curseBoost;
          tempInst.curseVal = of.curseVal;
          const ws = E.computeWeaponStats(p, tempInst);
          const tagNames = ws.def.sets.map((s) => C.SETS[s].name).join(', ');
          const mergeMode = E.canEquipOrMergeWeapon(p, of.itemId, of.tier);
          const mergeHint = mergeMode === 'merge'
            ? '<div class="pos-txt">★ 可直接合成升阶</div>'
            : (!mergeMode ? '<div class="neg-txt">武器栏已满（可先合成或回收）</div>' : '');

          card.innerHTML = `
            <div class="shop-card-top">
              <canvas class="icon-tile" width="52" height="52"></canvas>
              <div class="shop-card-titles">
                <div class="shop-item-name" style="color:${C.TIER_COLORS[of.tier]}">${ws.displayName}</div>
                <div class="shop-item-tags">${tagNames}</div>
              </div>
            </div>
            <div class="shop-card-body">
              <div>伤害：<b class="pos-txt">${ws.finalDmg}${ws.pellets > 1 ? '×' + ws.pellets : ''}</b> <span style="color:#9ca3af">(${ws.scaleFormula})</span></div>
              <div>暴击：<b>×${ws.critMult}</b> (${Math.round(ws.critChance * 100)}%) · <b>${ws.cd.toFixed(2)}s</b></div>
              <div>范围：<b>${ws.range}</b> (${ws.def.rangeType})${ws.splash ? ' · 爆炸' : ''}</div>
              <div style="color:#cbd5e1">${ws.note}</div>
              ${of.cursed ? `<div class="curse-line">+${of.curseVal} 诅咒（+${Math.round(of.curseBoost * 100)}%威力）</div>` : ''}
              ${mergeHint}
            </div>
            <div class="shop-card-actions">
              <button type="button" class="lock-btn ${of.locked ? 'locked' : ''}">${of.locked ? '已锁定' : '锁定'}</button>
              <button type="button" class="buy-btn ${p.coins < of.price || !mergeMode ? 'poor' : ''}">${of.price} <i class="coin-inline"></i></button>
            </div>
          `;
          R.renderIconCanvas(card.querySelector('.icon-tile'), 'weapon', of.itemId, of.tier, of.cursed);
          const openTip = () => { MG.Audio.click(); this.inspectShopWeapon(of, tempInst); };
          card.querySelector('.shop-card-top').addEventListener('click', openTip);
          card.querySelector('.shop-card-body').addEventListener('click', openTip);
        } else {
          const def = C.ITEMS.find((i) => i.id === of.itemId);
          const owned = p.itemMap[def.id] ? p.itemMap[def.id].count : 0;
          const mult = 1 + (of.cursed ? 0.35 : 0);
          let lines = '';
          if (def.stats) {
            Object.entries(def.stats).forEach(([k, v]) => {
              const val = v > 0 ? Math.round(v * mult) : v;
              lines += this.formatStatMod(k, val);
            });
          }
          const eff = this.formatItemEffect(def, p);
          const limTxt = def.limit > 0 ? `道具 · 限制 (${owned}/${def.limit})` : '道具';

          card.innerHTML = `
            <div class="shop-card-top">
              <canvas class="icon-tile" width="52" height="52"></canvas>
              <div class="shop-card-titles">
                <div class="shop-item-name" style="color:${C.TIER_COLORS[of.tier]}">${def.name}</div>
                <div class="shop-item-tags">${limTxt}</div>
              </div>
            </div>
            <div class="shop-card-body">
              ${lines}
              ${eff ? `<div style="color:#e5e7eb;margin-top:2px">${eff}</div>` : ''}
              ${of.cursed ? `<div class="curse-line">+${of.curseVal} 诅咒（正面词条 +35%）</div>` : ''}
            </div>
            <div class="shop-card-actions">
              <button type="button" class="lock-btn ${of.locked ? 'locked' : ''}">${of.locked ? '已锁定' : '锁定'}</button>
              <button type="button" class="buy-btn ${p.coins < of.price ? 'poor' : ''}">${of.price} <i class="coin-inline"></i></button>
            </div>
          `;
          R.renderIconCanvas(card.querySelector('.icon-tile'), 'item', def.icon, of.tier, of.cursed);
        }

        card.querySelector('.lock-btn').addEventListener('click', () => {
          MG.Audio.click();
          of.locked = !of.locked;
          this.renderShopOffers();
        });
        card.querySelector('.buy-btn').addEventListener('click', () => {
          this.game.buyShopOffer(idx);
        });

        wrap.appendChild(card);
      });
    },

    formatItemEffect(def, p) {
      if (!def.effectText) return '';
      let val = 0;
      if (def.id === 'hot_sauce') val = Math.round((28 + p.maxHp * 1.8) * Math.max(0.2, 1 + (p.stats.dmgPct || 0) / 100));
      else if (def.id === 'tesla_cap') val = Math.round((15 + (p.stats.elemDmg || 0) * 1.2) * Math.max(0.2, 1 + (p.stats.dmgPct || 0) / 100));
      else if (def.id === 'thorns_hull') val = Math.round((24 + Math.max(0, p.stats.armor || 0) * 3.5) * Math.max(0.2, 1 + (p.stats.dmgPct || 0) / 100));
      return def.effectText.replace('{val}', `<b class="pos-txt">${val}</b>`);
    },

    renderInventoryDecks() {
      const p = this.game.player;
      this.els['weapon-count-txt'].textContent = `${p.weapons.length}/${C.MAX_WEAPONS}`;
      const wGrid = this.els['shop-weapons-grid'];
      wGrid.innerHTML = '';

      for (let i = 0; i < C.MAX_WEAPONS; i++) {
        const w = p.weapons[i];
        const tile = document.createElement('div');
        if (w) {
          const canMerge = E.findCombinePartnerIndex(p, i) !== -1;
          const awaken = E.getAwakenInfo(p, w);
          const canAwaken = awaken && awaken.ready;
          tile.className = 'inv-tile' + (w.tier >= 4 ? ' mythic' : '');
          tile.style.borderColor = w.tier >= 4 ? '#ffd166' : (w.cursed ? '#c084fc' : C.TIER_BORDER[w.tier]);
          const dotHtml = canAwaken
            ? '<i class="tile-awaken-dot" title="可神话觉醒！"></i>'
            : (canMerge ? '<i class="tile-merge-dot" title="可合成升阶"></i>' : '');
          tile.innerHTML = `<canvas width="48" height="48"></canvas>${dotHtml}<span class="tile-stack" style="color:${w.tier >= 4 ? '#ffd166' : '#fff'}">${C.TIER_LABELS[w.tier]}</span>`;
          R.renderIconCanvas(tile.querySelector('canvas'), 'weapon', w.id, w.tier, w.cursed);
          tile.addEventListener('click', () => {
            MG.Audio.click();
            this.inspectEquippedWeapon(i);
          });
        } else {
          tile.className = 'inv-tile empty';
        }
        wGrid.appendChild(tile);
      }

      let totalItems = 0;
      p.items.forEach((it) => { totalItems += it.count; });
      this.els['item-count-txt'].textContent = totalItems;
      const iGrid = this.els['shop-items-grid'];
      iGrid.innerHTML = '';
      p.items.forEach((entry) => {
        const def = C.ITEMS.find((d) => d.id === entry.id);
        if (!def) return;
        const tile = document.createElement('div');
        tile.className = 'inv-tile';
        tile.style.borderColor = entry.cursedCount > 0 ? '#c084fc' : C.TIER_BORDER[def.tier];
        tile.innerHTML = `<canvas width="48" height="48"></canvas>${entry.count > 1 ? `<span class="tile-stack">x${entry.count}</span>` : ''}`;
        R.renderIconCanvas(tile.querySelector('canvas'), 'item', def.icon, def.tier, entry.cursedCount > 0);
        tile.addEventListener('click', () => {
          MG.Audio.click();
          this.inspectOwnedItem(entry, def);
        });
        iGrid.appendChild(tile);
      });
    },

    renderStatsPanel() {
      const p = this.game.player;
      if (!p) return;
      const list = this.els['stats-list'];
      list.innerHTML = '';

      if (this.statsTab === 'primary') {
        const lvlRow = document.createElement('div');
        lvlRow.className = 'stat-row';
        lvlRow.innerHTML = `<span class="stat-lbl"><span>⭐</span>目前等级</span><span class="stat-val">${p.level}</span>`;
        list.appendChild(lvlRow);
      }

      C.STATS_META.filter((m) => m.tab === this.statsTab).forEach((m) => {
        const val = m.key === 'maxHp' ? p.maxHp : Math.round(p.stats[m.key] || 0);
        const unit = m.pct ? '%' : '';
        let valColor = '#f3f4f6';
        if (m.key !== 'maxHp') {
          if (val > 0) valColor = '#4ee46e';
          else if (val < 0) valColor = '#ff5c5c';
        }
        let extra = '';
        if (m.key === 'armor' && val !== 0) {
          const red = val >= 0 ? Math.round((val / (val + 15)) * 100) : Math.round(val * 4);
          extra = ` (${red}%)`;
        } else if (m.cap && val > m.cap) {
          extra = ` (上限${m.cap}%)`;
        }
        const row = document.createElement('div');
        row.className = 'stat-row';
        row.innerHTML = `
          <span class="stat-lbl"><span style="color:${m.color}">${m.icon}</span><span style="color:${valColor}">${m.label}</span></span>
          <span class="stat-val" style="color:${valColor}">${val}${unit}${extra}</span>
        `;
        list.appendChild(row);
      });
    },

    renderEliteForecast() {
      const nextWave = this.game.wave + 1;
      const nextElite = C.ELITE_WAVES.find((w) => w >= nextWave);
      const box = this.els['elite-forecast'];
      const cfg = nextElite ? C.ELITE_CONFIGS[nextElite] : null;
      const title = nextElite
        ? `${cfg ? cfg.name : '精英领主'} 将在第 ${nextElite} 波降临`
        : `无尽模式：每 5 波降临狂暴领主`;
      const badges = C.ELITE_WAVES.map((w) => {
        const cls = w < nextWave ? 'done' : w === nextElite ? 'next' : '';
        return `<span class="skull-badge ${cls}">💀 ${w}</span>`;
      }).join('');
      box.innerHTML = `<div class="elite-title">${title}</div><div class="skull-row">${badges}</div>`;
    },

    // ================= 武器 & 道具检视详情弹窗（含 ★神话觉醒） =================
    buildWeaponInspectHtml(p, w, isEquipped, slotIdx = -1) {
      const ws = E.computeWeaponStats(p, w);
      const tagNames = ws.def.sets.map((s) => C.SETS[s].name).join(', ');
      const canCombine = isEquipped && E.findCombinePartnerIndex(p, slotIdx) !== -1;
      const awaken = isEquipped ? E.getAwakenInfo(p, w) : null;

      const setsHtml = ws.def.sets.map((tag) => {
        const setDef = C.SETS[tag];
        const cnt = p.activeSets[tag] || 0;
        const rows = [2, 3, 4, 5, 6].map((n) => {
          const active = cnt >= n;
          const exact = cnt === n || (cnt > 6 && n === 6);
          const style = exact ? 'color:#4ee46e;font-weight:900' : active ? 'color:#a7f3d0' : 'color:#9ca3af';
          return `<div style="${style}">(${n}) +${setDef.bonuses[n]} ${setDef.unit}</div>`;
        }).join('');
        return `<div class="synergy-box"><div class="synergy-title">${setDef.name}</div>${rows}</div>`;
      }).join('');

      const dmgBox = isEquipped
        ? `<div class="dmg-report-box">这个武器在上一波敌袭中造成了<br><b class="pos-txt">${w.lastWaveDmg.toLocaleString()}</b> 伤害<br><span style="color:#9ca3af">累计总伤害：${w.totalDmg.toLocaleString()}</span></div>`
        : '';

      let awakenBtnHtml = '';
      if (awaken) {
        if (awaken.hasSynergy) {
          awakenBtnHtml = `<button id="btn-ins-awaken" type="button" class="go-btn awaken-btn" ${p.coins < awaken.cost ? 'style="opacity:0.55"' : ''}>★ 神话觉醒 → ${awaken.mythicName} (-${awaken.cost})</button>`;
        } else {
          awakenBtnHtml = `<button type="button" class="act-btn" disabled style="opacity:0.55;cursor:not-allowed">★ 凑齐(3)件同系羁绊可神话觉醒</button>`;
        }
      }

      return `
        <div class="inspect-card ${w.cursed ? 'cursed' : ''}" style="border-color:${C.TIER_BORDER[w.tier]}">
          <div class="inspect-head">
            <canvas class="inspect-icon" width="60" height="60"></canvas>
            <div>
              <div class="inspect-name" style="color:${C.TIER_COLORS[w.tier]}">${ws.displayName}</div>
              <div class="inspect-tags">${tagNames}</div>
            </div>
          </div>
          <div class="inspect-lines">
            <div>伤害：<b class="pos-txt">${ws.finalDmg}${ws.pellets > 1 ? '×' + ws.pellets : ''}</b> | ${ws.rawBase} (${ws.scaleFormula})</div>
            <div>暴击：<b class="pos-txt">×${ws.critMult}</b> (<b class="pos-txt">${Math.round(ws.critChance * 100)}%</b>概率)</div>
            <div>冷却：<b class="pos-txt">${ws.cd.toFixed(2)}s</b> · 击退：<b class="pos-txt">${ws.knockback}</b></div>
            <div>范围：<b class="pos-txt">${ws.range}</b> (${ws.def.rangeType})</div>
            ${ws.bounce > 0 ? `<div>反弹：<b class="pos-txt">${ws.bounce}</b> (-35%伤害)</div>` : ''}
            ${ws.pierce > 0 && ws.pierce < 90 ? `<div>贯通：<b class="pos-txt">${ws.pierce}</b> (-15%伤害)</div>` : ''}
            ${ws.lifeStealPct > 0 ? `<div>生命窃取：<b class="pos-txt">${ws.lifeStealPct}%</b></div>` : ''}
            <div style="color:${ws.isMythic ? '#ffd166' : '#e5e7eb'};font-weight:${ws.isMythic ? '800' : '400'};margin-top:3px">${ws.note}</div>
            ${w.tier === 3 ? `<div class="gold-txt" style="margin-top:2px">觉醒预览：${ws.def.mythicNote}</div>` : ''}
            ${w.cursed ? `<div class="curse-line">+${w.curseVal} 诅咒</div>` : ''}
          </div>
          <div class="inspect-btns">
            ${awakenBtnHtml}
            ${canCombine ? `<button id="btn-ins-combine" type="button" class="go-btn">合成升阶 → ${C.TIER_LABELS[w.tier + 1]}</button>` : ''}
            ${isEquipped && p.weapons.length > 1 ? `<button id="btn-ins-recycle" type="button" class="act-btn">回收 (+${ws.recycleVal})</button>` : ''}
            <button id="btn-ins-close" type="button" class="act-btn">取消</button>
          </div>
        </div>
        <div class="inspect-side">
          ${setsHtml}
          ${dmgBox}
        </div>
      `;
    },

    inspectEquippedWeapon(slotIdx) {
      const p = this.game.player;
      const w = p.weapons[slotIdx];
      if (!w) return;
      const box = this.els['inspect-content'];
      box.innerHTML = this.buildWeaponInspectHtml(p, w, true, slotIdx);
      R.renderIconCanvas(box.querySelector('.inspect-icon'), 'weapon', w.id, w.tier, w.cursed);

      const btnAwaken = document.getElementById('btn-ins-awaken');
      if (btnAwaken) {
        btnAwaken.addEventListener('click', () => {
          const info = E.getAwakenInfo(p, w);
          if (!info || !info.ready) return;
          MG.Audio.levelUp();
          p.coins -= info.cost;
          w.tier = 4;
          w.paidCost = (w.paidCost || 40) + info.cost;
          E.recalcStats(p);
          this.closeInspect();
          this.renderShop();
        });
      }

      const btnComb = document.getElementById('btn-ins-combine');
      if (btnComb) {
        btnComb.addEventListener('click', () => {
          MG.Audio.levelUp();
          E.combineWeapons(p, slotIdx);
          this.closeInspect();
          this.renderShop();
        });
      }
      const btnRec = document.getElementById('btn-ins-recycle');
      if (btnRec) {
        btnRec.addEventListener('click', () => {
          MG.Audio.pickup();
          const ws = E.computeWeaponStats(p, w);
          p.coins += ws.recycleVal;
          p.weapons.splice(slotIdx, 1);
          E.recalcStats(p);
          this.closeInspect();
          this.renderShop();
        });
      }
      document.getElementById('btn-ins-close').addEventListener('click', () => {
        MG.Audio.click();
        this.closeInspect();
      });
      this.els['inspect-modal'].classList.remove('hidden');
    },

    inspectShopWeapon(offer, tempInst) {
      const p = this.game.player;
      const box = this.els['inspect-content'];
      box.innerHTML = this.buildWeaponInspectHtml(p, tempInst, false);
      R.renderIconCanvas(box.querySelector('.inspect-icon'), 'weapon', offer.itemId, offer.tier, offer.cursed);
      document.getElementById('btn-ins-close').addEventListener('click', () => {
        MG.Audio.click();
        this.closeInspect();
      });
      this.els['inspect-modal'].classList.remove('hidden');
    },

    inspectOwnedItem(entry, def) {
      const p = this.game.player;
      const box = this.els['inspect-content'];
      let statsHtml = '';
      if (def.stats) {
        Object.entries(def.stats).forEach(([k, v]) => {
          const total = Math.round(v * (entry.count + entry.cursedCount * 0.35));
          statsHtml += this.formatStatMod(k, total);
        });
      }
      const eff = this.formatItemEffect(def, p);
      const lim = def.limit > 0 ? `限制 (${entry.count}/${def.limit})` : `已拥有 ×${entry.count}`;
      box.innerHTML = `
        <div class="inspect-card ${entry.cursedCount > 0 ? 'cursed' : ''}" style="border-color:${C.TIER_BORDER[def.tier]}">
          <div class="inspect-head">
            <canvas class="inspect-icon" width="60" height="60"></canvas>
            <div>
              <div class="inspect-name" style="color:${C.TIER_COLORS[def.tier]}">${def.name}</div>
              <div class="inspect-tags">${lim}</div>
            </div>
          </div>
          <div class="inspect-lines">
            ${statsHtml}
            ${eff ? `<div style="margin-top:4px">${eff}</div>` : ''}
            ${entry.curseVal > 0 ? `<div class="curse-line">+${entry.curseVal} 诅咒</div>` : ''}
            ${def.trackLabel ? `<div style="margin-top:6px;color:#d1d5db">${def.trackLabel}：<b class="pos-txt">${Math.round(entry.trackedVal).toLocaleString()}</b></div>` : ''}
          </div>
          <div class="inspect-btns">
            <button id="btn-ins-close" type="button" class="act-btn">关闭</button>
          </div>
        </div>
      `;
      R.renderIconCanvas(box.querySelector('.inspect-icon'), 'item', def.icon, def.tier, entry.cursedCount > 0);
      document.getElementById('btn-ins-close').addEventListener('click', () => {
        MG.Audio.click();
        this.closeInspect();
      });
      this.els['inspect-modal'].classList.remove('hidden');
    },

    closeInspect() {
      this.els['inspect-modal'].classList.add('hidden');
    },

    // ================= 暂停与战绩结算 =================
    renderPauseStats() {
      const p = this.game.player;
      if (!p) return;
      const grid = this.els['pause-stats'];
      grid.innerHTML = '';
      C.STATS_META.forEach((m) => {
        const val = m.key === 'maxHp' ? p.maxHp : Math.round(p.stats[m.key] || 0);
        const unit = m.pct ? '%' : '';
        const col = m.key !== 'maxHp' && val > 0 ? '#4ee46e' : val < 0 ? '#ff5c5c' : '#f3f4f6';
        const d = document.createElement('div');
        d.className = 'stat-row';
        d.innerHTML = `<span>${m.icon} ${m.label}</span><b style="color:${col}">${val}${unit}</b>`;
        grid.appendChild(d);
      });
    },

    loadBest() {
      try {
        const raw = localStorage.getItem(BEST_KEY);
        return raw ? JSON.parse(raw) : { wave: 0, kills: 0, danger: 1 };
      } catch (e) {
        return { wave: 0, kills: 0, danger: 1 };
      }
    },

    saveBest(wave, kills, danger) {
      const prev = this.loadBest();
      const next = {
        wave: Math.max(prev.wave, wave),
        kills: Math.max(prev.kills, kills),
        danger: Math.max(prev.danger || 1, danger || 1),
      };
      try { localStorage.setItem(BEST_KEY, JSON.stringify(next)); } catch (e) {}
      this.refreshBest();
    },

    refreshBest() {
      const b = this.loadBest();
      this.els['best-record'].textContent = b.wave > 0 ? `最高记录：危险${b.danger || 1} · 第 ${b.wave} 波 · 击毁 ${b.kills}` : '';
    },

    showGameOver(victory) {
      const g = this.game;
      const p = g.player;
      this.saveBest(g.wave, g.kills, g.danger.lv);
      this.els['gameover-title'].textContent = victory ? `危险 ${g.danger.lv} · 第 20 波突围成功！` : '机体损毁';
      this.els['gameover-title'].style.color = victory ? '#4ee46e' : '#ff5c5c';
      this.els['gameover-sub'].textContent = victory
        ? '你已摧毁终极领主铁幕利维坦！可继续进入超高强度的无尽深渊波次。'
        : `危险 ${g.danger.lv} · 倒在了第 ${g.wave} 波（${g.world.biome.name}）`;
      this.els['btn-endless'].classList.toggle('hidden', !victory);

      this.els['gameover-stats'].innerHTML = `
        <div class="summary-item"><label>危险 / 波次</label><b>D${g.danger.lv} · 第${g.wave}波</b></div>
        <div class="summary-item"><label>总击毁敌军</label><b>${g.kills}</b></div>
        <div class="summary-item"><label>机体等级</label><b>LV.${p.level}</b></div>
        <div class="summary-item"><label>累计伤害</label><b>${Math.round(g.totalDamage).toLocaleString()}</b></div>
        <div class="summary-item"><label>极限闪避</label><b style="color:#ffd166">${g.perfectCount || 0} 次</b></div>
        <div class="summary-item"><label>神话武器</label><b style="color:#ffd166">${p.weapons.filter((w) => w.tier >= 4).length} 把</b></div>
      `;
      this.setMode('gameover');
    },

    showToast(msg, dur = 2.0) {
      this.els['toast'].textContent = msg;
      this.els['toast'].classList.remove('hidden');
      this.toastTimer = dur;
    },

    triggerEmpFlash() {
      const el = this.els['emp-flash'];
      el.classList.remove('hidden');
      setTimeout(() => el.classList.add('hidden'), 140);
    },

    updateHud(dt) {
      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) this.els['toast'].classList.add('hidden');
      }

      const g = this.game;
      const p = g.player;
      if (!p) return;

      const hpPct = U.clamp((p.hp / p.maxHp) * 100, 0, 100);
      const ghostPct = U.clamp((p.hpGhost / p.maxHp) * 100, 0, 100);
      const xpPct = U.clamp((p.xp / p.xpNext) * 100, 0, 100);

      this.els['hp-fill'].style.width = `${hpPct}%`;
      this.els['hp-ghost'].style.width = `${ghostPct}%`;
      this.els['hp-text'].textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
      this.els['xp-fill'].style.width = `${xpPct}%`;
      this.els['lvl-text'].textContent = `LV.${p.level}${p.pendingLevelUps > 0 ? ' (+' + p.pendingLevelUps + ')' : ''}`;
      this.els['coin-text'].textContent = p.coins;

      this.els['crate-badge'].classList.toggle('hidden', p.pendingCrates <= 0);
      if (p.pendingCrates > 0) this.els['crate-badge'].textContent = `宝箱 ×${p.pendingCrates}`;

      this.els['buff-badge'].classList.toggle('hidden', p.perfectBuffTimer <= 0);
      if (p.perfectBuffTimer > 0) this.els['buff-badge'].textContent = `⚡狂热 ${p.perfectBuffTimer.toFixed(1)}s`;

      this.els['wave-label'].textContent = `第 ${g.wave} 波`;
      const sec = Math.max(0, Math.ceil(g.waveTimer));
      this.els['timer-text'].textContent = sec;
      this.els['timer-text'].classList.toggle('urgent', sec <= 5);

      this.els['pc-dash-cd'].textContent = p.dashRecharge > 0.05 ? `${p.dashRecharge.toFixed(1)}s` : '就绪';
      this.els['pc-skill-cd'].textContent = p.skillTimer > 0.05 ? `${p.skillTimer.toFixed(1)}s` : '就绪';
      const ultPct = U.clamp(Math.floor(p.ultCharge), 0, 100);
      this.els['pc-ult-cd'].textContent = ultPct >= 100 ? '★就绪' : `${ultPct}%`;

      const dmgAlpha = hpPct < 32 ? (1 - hpPct / 32) * 0.65 : 0;
      const vig = this.els['damage-vignette'];
      const vVal = Math.max(dmgAlpha, g.hurtVignette);
      vig.classList.toggle('hidden', vVal <= 0.02);
      vig.style.opacity = vVal.toFixed(2);

      if (g.activeBoss && g.activeBoss.hp > 0) {
        this.els['boss-hud'].classList.remove('hidden');
        this.els['boss-name'].textContent = g.activeBoss.name + (g.activeBoss.enraged ? ' [狂暴]' : '');
        this.els['boss-hp-fill'].style.width = `${U.clamp((g.activeBoss.hp / g.activeBoss.maxHp) * 100, 0, 100)}%`;
      } else {
        this.els['boss-hud'].classList.add('hidden');
      }

      // 战中动态事件 HUD（超载信标圈 或 赏金盗宝机）
      const lootDrone = g.enemies.find((e) => e.type === 'loot_drone');
      if (g.beacon) {
        const pct = U.clamp((g.beacon.progress / g.beacon.need) * 100, 0, 100);
        this.els['event-hud'].classList.remove('hidden');
        this.els['event-label'].textContent = g.beacon.inside
          ? `⚡ 超载信标充能中 ${Math.floor(pct)}%`
          : `⚡ 踏入超载信标圈夺取空投箱 (${Math.ceil(g.beacon.life)}s)`;
        this.els['event-bar-fill'].style.width = `${pct}%`;
        this.els['event-bar-fill'].style.background = '#4cd4f0';
      } else if (lootDrone) {
        const pct = U.clamp((lootDrone.fleeLife / 9.5) * 100, 0, 100);
        this.els['event-hud'].classList.remove('hidden');
        this.els['event-label'].textContent = `💰 击毁赏金盗宝机！逃离倒计时 ${lootDrone.fleeLife.toFixed(1)}s`;
        this.els['event-bar-fill'].style.width = `${pct}%`;
        this.els['event-bar-fill'].style.background = '#ffd166';
      } else {
        this.els['event-hud'].classList.add('hidden');
      }

      if (MG.Touch) MG.Touch.updateHud();
    },
  };

  MG.UI = UI;
})(window.MG);
