window.MG = window.MG || {};

(function (MG) {
  'use strict';

  const { U, C } = MG;

  const R = {
    render(ctx, w, h, game) {
      const cam = game.camera;
      const world = game.world;
      const time = game.visualTime;

      ctx.save();
      ctx.fillStyle = world.biome ? world.biome.bgOuter : '#1a1816';
      ctx.fillRect(0, 0, w, h);

      // 镜头严格以 cam.x, cam.y 为画面几何正中心
      const shakeX = (Math.random() - 0.5) * 2 * cam.shake;
      const shakeY = (Math.random() - 0.5) * 2 * cam.shake;
      ctx.translate(w * 0.5 + shakeX, h * 0.5 + shakeY);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      // 1. 有限边界竞技场底图
      ctx.drawImage(world.canvas, world.originX, world.originY);

      // 2. 地面毒液池等持续危害区 (acid_bug / 母舰毒迫击)
      if (game.hazards) {
        for (const hz of game.hazards) {
          this.drawHazard(ctx, hz, time);
        }
      }

      // 3. 战中动态争夺目标：【超载信标圈】
      if (game.beacon) {
        this.drawBeacon(ctx, game.beacon, time);
      }

      // 4. 红色 × 刷怪预警标记
      for (const sq of game.spawnQueue) {
        const prog = U.clamp(sq.t / sq.delay, 0, 1);
        const isBig = sq.type === 'elite' || sq.type === 'boss' || sq.type === 'goliath';
        const s = (1 - prog * 0.25) * (isBig ? 28 : 16);
        ctx.save();
        ctx.translate(sq.x, sq.y);
        ctx.globalAlpha = 0.55 + Math.sin(time * 22) * 0.35;
        ctx.strokeStyle = sq.cursed ? '#b97aff' : '#ff3b4e';
        ctx.lineWidth = isBig ? 5.5 : 4.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-s, -s); ctx.lineTo(s, s);
        ctx.moveTo(s, -s); ctx.lineTo(-s, s);
        ctx.stroke();
        if (isBig) {
          ctx.strokeStyle = '#ffd166';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, s * 1.25, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 5. 迫击炮与天基轰炸落点预警圈
      for (const m of game.mortars) {
        const prog = U.clamp(m.t / m.duration, 0, 1);
        ctx.save();
        ctx.translate(m.tx, m.ty);
        ctx.strokeStyle = m.fromPlayer ? 'rgba(75, 184, 245, 0.85)' : 'rgba(255, 72, 72, 0.92)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = m.fromPlayer
          ? `rgba(75, 184, 245, ${0.06 + prog * 0.14})`
          : `rgba(255, 64, 52, ${0.08 + prog * 0.24})`;
        ctx.beginPath();
        ctx.arc(0, 0, m.radius * prog, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (game.orbitalStrikes) {
        for (const os of game.orbitalStrikes) {
          ctx.save();
          ctx.translate(os.x, os.y);
          ctx.strokeStyle = 'rgba(255, 209, 102, 0.85)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, os.radius * 0.65, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 6. 地面拾取物（含超时快闪提示 + 高价值大晶石分级渲染）
      for (const p of game.pickups) {
        this.drawPickup(ctx, p, time);
      }

      // 7. 接地投影层
      for (const r of world.rocks) this.drawRockShadow(ctx, r);
      for (const pr of world.props) this.drawPropShadow(ctx, pr);
      for (const tr of game.turrets) {
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.beginPath();
        ctx.ellipse(tr.x + 5, tr.y + 7, tr.heavy ? 21 : 17, tr.heavy ? 15 : 12, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const e of game.enemies) {
        ctx.fillStyle = 'rgba(0,0,0,0.36)';
        ctx.beginPath();
        ctx.ellipse(e.x + 6, e.y + 9, e.radius * 1.08, e.radius * 0.78, 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
      if (game.player) {
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.beginPath();
        ctx.ellipse(game.player.x + 7, game.player.y + 10, game.player.radius * 1.24, game.player.radius * 0.9, 0.15, 0, Math.PI * 2);
        ctx.fill();
      }

      // 8. 战场互动物与立体岩柱
      for (const pr of world.props) this.drawProp(ctx, pr, time);
      for (const r of world.rocks) this.drawRock(ctx, r, world.biome);

      // 9. 友方工程哨戒机炮塔（普通 & ★重型双联要塞炮）
      for (const tr of game.turrets) {
        this.drawFriendlyTurret(ctx, tr, game.player && game.player.turretOverclockTimer > 0, time);
      }

      // 10. 冲刺残影（极限闪避狂热期呈璀璨金色残影）
      if (game.player && game.player.afterimages.length > 0) {
        for (const ai of game.player.afterimages) {
          ctx.save();
          ctx.translate(ai.x, ai.y);
          ctx.rotate(ai.angle);
          ctx.globalAlpha = ai.alpha * 0.4;
          ctx.fillStyle = ai.gold ? '#ffd166' : game.player.chassis.glow;
          ctx.beginPath();
          ctx.arc(0, 0, game.player.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 11. 敌人地面冲锋走廊、治疗连线、旋转激光与本体
      for (const e of game.enemies) {
        this.drawEnemyTelegraph(ctx, e, game, time);
      }
      for (const e of game.enemies) {
        this.drawEnemy(ctx, e, time);
      }

      // 12. 玩家机甲 + 6 槽浮游武器阵列
      if (game.player && game.mode !== 'gameover') {
        this.drawPlayer(ctx, game.player, time);
      }

      // 13. 近战斩击弧光（支持 360° 神话剑刃风暴）
      for (const sl of game.slashes) {
        const prog = U.clamp(sl.t / sl.duration, 0, 1);
        ctx.save();
        ctx.translate(sl.x, sl.y);
        ctx.rotate(sl.angle);
        ctx.strokeStyle = sl.color;
        ctx.globalAlpha = 1 - prog;
        ctx.lineWidth = (sl.fullCircle ? 13 : 10) * (1 - prog * 0.55);
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (sl.fullCircle) {
          ctx.arc(0, 0, sl.radius * (0.72 + prog * 0.28), 0, Math.PI * 2);
        } else {
          ctx.arc(0, 0, sl.radius * (0.75 + prog * 0.25), -0.88, 0.88);
        }
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.5 * (1 - prog);
        ctx.stroke();
        ctx.restore();
      }

      // 14. 飞行迫击炮弹
      for (const m of game.mortars) {
        const prog = U.clamp(m.t / m.duration, 0, 1);
        const arcH = Math.sin(prog * Math.PI) * 105;
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath(); ctx.ellipse(m.x, m.y, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = m.color;
        ctx.strokeStyle = '#111418';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(m.x, m.y - arcH, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }

      // 15. 投射物
      for (const p of game.projectiles) this.drawProjectile(ctx, p, time);

      // 16. 光束与闪电链
      for (const b of game.beams) {
        const a = 1 - U.clamp(b.t / b.duration, 0, 1);
        ctx.save();
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = a * 0.88;
        ctx.lineWidth = b.width * (0.45 + 0.55 * a);
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = a;
        ctx.lineWidth = Math.max(1.5, b.width * 0.35 * a);
        ctx.stroke();
        ctx.restore();
      }

      // 17. 爆炸环与粒子
      for (const rg of game.rings) {
        const prog = U.clamp(rg.t / rg.duration, 0, 1);
        const rad = U.lerp(8, rg.maxR, 1 - Math.pow(1 - prog, 2.2));
        ctx.save();
        ctx.strokeStyle = rg.color;
        ctx.globalAlpha = 1 - prog;
        ctx.lineWidth = Math.max(1.2, rg.lineWidth * (1 - prog * 0.7));
        ctx.beginPath(); ctx.arc(rg.x, rg.y, rad, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }

      for (const pt of game.particles) {
        const a = (pt.life / pt.maxLife) * pt.alpha;
        const sz = U.lerp(pt.endSize, pt.size, pt.life / pt.maxLife);
        ctx.save();
        ctx.globalAlpha = Math.max(0, a);
        if (pt.kind === 'debris') {
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.angle);
          ctx.fillStyle = pt.color;
          ctx.fillRect(-sz, -sz * 0.6, sz * 2, sz * 1.2);
        } else if (pt.kind === 'spark') {
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = Math.max(1.4, sz * 0.6);
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
          ctx.lineTo(pt.x - pt.vx * 0.038, pt.y - pt.vy * 0.038);
          ctx.stroke();
        } else {
          ctx.fillStyle = pt.color;
          ctx.beginPath(); ctx.arc(pt.x, pt.y, Math.max(0.6, sz), 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }

      // 18. 粗描边浮动伤害与状态文字
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const ft of game.texts) {
        const prog = U.clamp(ft.t / ft.duration, 0, 1);
        ctx.save();
        ctx.globalAlpha = 1 - prog * prog;
        ctx.font = `900 ${ft.size}px "Microsoft YaHei UI", "Consolas", sans-serif`;
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#111318';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      ctx.restore();

      // 19. 屏幕边缘方位指引箭头（当超载信标、赏金盗宝机或军械宝箱在视野外时引导走位）
      if (game.mode === 'playing') {
        this.drawOffscreenPointers(ctx, w, h, game, time);
      }
    },

    drawHazard(ctx, hz, time) {
      const rem = hz.duration - hz.t;
      const alpha = rem < 1.0 ? rem : 1;
      ctx.save();
      ctx.translate(hz.x, hz.y);
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = 'rgba(78, 214, 58, 0.28)';
      ctx.strokeStyle = '#7bed9f';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, hz.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      for (let i = 0; i < 3; i++) {
        const ba = time * 1.6 + i * 2.1;
        const br = (hz.radius * 0.55) * (0.4 + 0.5 * Math.sin(time * 2.3 + i));
        ctx.fillStyle = '#c8ff8c';
        ctx.beginPath();
        ctx.arc(Math.cos(ba) * br, Math.sin(ba) * br, 4 + (i % 2) * 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },

    drawBeacon(ctx, b, time) {
      const pct = U.clamp(b.progress / b.need, 0, 1);
      ctx.save();
      ctx.translate(b.x, b.y);

      // 区域底光
      ctx.fillStyle = b.inside ? 'rgba(76, 212, 240, 0.22)' : 'rgba(255, 209, 102, 0.11)';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.fill();

      // 外圈旋转虚线环
      ctx.save();
      ctx.rotate(time * 0.7);
      ctx.strokeStyle = b.inside ? '#4cd4f0' : '#ffd166';
      ctx.lineWidth = 3;
      ctx.setLineDash([16, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // 占领进度粗圆弧
      if (pct > 0.01) {
        ctx.strokeStyle = '#4ee46e';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, b.radius - 6, -Math.PI * 0.5, -Math.PI * 0.5 + pct * Math.PI * 2);
        ctx.stroke();
      }

      // 中心信标塔基
      ctx.fillStyle = '#232832';
      ctx.strokeStyle = '#111418';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = b.inside ? '#4cd4f0' : '#ffd166';
      ctx.beginPath();
      ctx.arc(0, 0, 7 + Math.sin(time * 9) * 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },

    drawOffscreenPointers(ctx, w, h, game, time) {
      const cam = game.camera;
      const targets = [];
      if (game.beacon) {
        targets.push({ x: game.beacon.x, y: game.beacon.y, color: '#4cd4f0', label: '⚡信标' });
      }
      for (const e of game.enemies) {
        if (e.type === 'loot_drone') {
          targets.push({ x: e.x, y: e.y, color: '#ffd166', label: '💰盗宝' });
        }
      }
      for (const pk of game.pickups) {
        if (pk.kind === 'crate') {
          targets.push({ x: pk.x, y: pk.y, color: '#ffd166', label: '📦宝箱' });
        }
      }

      for (const t of targets) {
        const sx = (t.x - cam.x) * cam.zoom + w * 0.5;
        const sy = (t.y - cam.y) * cam.zoom + h * 0.5;
        if (sx >= 36 && sx <= w - 36 && sy >= 36 && sy <= h - 36) continue;

        const dx = sx - w * 0.5;
        const dy = sy - h * 0.5;
        const ang = Math.atan2(dy, dx);
        const padX = w * 0.5 - 52;
        const padY = h * 0.5 - 42;
        const scale = Math.min(
          Math.abs(dx) > 1 ? padX / Math.abs(dx) : 99,
          Math.abs(dy) > 1 ? padY / Math.abs(dy) : 99
        );
        const px = w * 0.5 + dx * scale;
        const py = h * 0.5 + dy * scale;

        ctx.save();
        ctx.translate(px, py);
        const pulse = 1 + Math.sin(time * 10) * 0.08;
        ctx.scale(pulse, pulse);

        ctx.fillStyle = 'rgba(20, 22, 28, 0.9)';
        ctx.strokeStyle = t.color;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(-28, -13, 56, 26, 7);
        ctx.fill();
        ctx.stroke();

        ctx.font = '900 11px "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = t.color;
        ctx.fillText(t.label, 0, 0);

        ctx.rotate(ang);
        ctx.fillStyle = t.color;
        ctx.beginPath();
        ctx.moveTo(38, 0);
        ctx.lineTo(30, -6);
        ctx.lineTo(30, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    },

    drawRockShadow(ctx, r) {
      ctx.save();
      ctx.translate(r.x + 9, r.y + 11);
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      r.verts.forEach((v, i) => (i === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    },

    drawRock(ctx, r, biome) {
      ctx.save();
      ctx.translate(r.x, r.y);
      const topScale = 0.72;
      const ox = -3.5;
      const oy = -4.5;
      const n = r.verts.length;

      for (let i = 0; i < n; i++) {
        const v1 = r.verts[i];
        const v2 = r.verts[(i + 1) % n];
        const ex = v2.x - v1.x;
        const ey = v2.y - v1.y;
        const elen = Math.hypot(ex, ey) || 1;
        const ndl = (ey / elen) * -0.7 + (-ex / elen) * -0.7;
        ctx.fillStyle = ndl > 0.2 ? biome.rockMid : biome.rockBase;
        ctx.beginPath();
        ctx.moveTo(v1.x, v1.y);
        ctx.lineTo(v2.x, v2.y);
        ctx.lineTo(v2.x * topScale + ox, v2.y * topScale + oy);
        ctx.lineTo(v1.x * topScale + ox, v1.y * topScale + oy);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = biome.rockTop;
      ctx.beginPath();
      r.verts.forEach((v, i) => {
        const tx = v.x * topScale + ox;
        const ty = v.y * topScale + oy;
        if (i === 0) ctx.moveTo(tx, ty); else ctx.lineTo(tx, ty);
      });
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = biome.rockRim;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.strokeStyle = '#111418';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      r.verts.forEach((v, i) => (i === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    },

    drawPropShadow(ctx, pr) {
      ctx.save();
      ctx.translate(pr.x + 5, pr.y + 7);
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      if (pr.kind === 'supply_crate') {
        ctx.fillRect(-18, -14, 36, 28);
      } else {
        ctx.beginPath(); ctx.arc(0, 0, pr.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    },

    drawProp(ctx, pr) {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.strokeStyle = '#111418';
      ctx.lineWidth = 2.6;
      if (pr.kind === 'barrel') {
        ctx.fillStyle = pr.hitFlash > 0 ? '#fff' : '#d93829';
        ctx.beginPath(); ctx.arc(0, 0, pr.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(0, 0, pr.r - 4, 0, Math.PI * 2); ctx.stroke();
      } else if (pr.kind === 'cryo') {
        ctx.fillStyle = pr.hitFlash > 0 ? '#fff' : '#3298cc';
        ctx.beginPath(); ctx.arc(0, 0, pr.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#e0fbff';
        ctx.fillRect(-5, -1.6, 10, 3.2);
        ctx.fillRect(-1.6, -5, 3.2, 10);
      } else {
        ctx.fillStyle = pr.hitFlash > 0 ? '#fff' : '#8c6239';
        ctx.beginPath(); ctx.roundRect(-17, -13, 34, 26, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#c69c6d';
        ctx.fillRect(-13, -9, 26, 5);
        ctx.fillStyle = '#5ce085';
        ctx.fillRect(-4, -1, 8, 8);
      }
      ctx.restore();
    },

    drawFriendlyTurret(ctx, tr, overclock, time) {
      ctx.save();
      ctx.translate(tr.x, tr.y);
      if (overclock || tr.heavy) {
        ctx.strokeStyle = overclock ? '#ffd166' : 'rgba(255, 209, 102, 0.45)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, (tr.heavy ? 26 : 22) + Math.sin(time * 14) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = tr.heavy ? '#443822' : '#36404a';
      ctx.strokeStyle = '#111418';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, tr.heavy ? 17 : 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.rotate(tr.angle);
      ctx.translate(-(tr.recoil || 0), 0);
      ctx.fillStyle = '#47535e';
      const bLen = tr.heavy ? 22 : 17;
      ctx.fillRect(2, -6.5, bLen, 4.5);
      ctx.strokeRect(2, -6.5, bLen, 4.5);
      ctx.fillRect(2, 2, bLen, 4.5);
      ctx.strokeRect(2, 2, bLen, 4.5);

      ctx.fillStyle = tr.heavy ? '#d4a348' : '#6ab04c';
      ctx.beginPath();
      ctx.roundRect(-10, -10, tr.heavy ? 20 : 17, 20, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = tr.heavy ? '#fff3b0' : '#d9ffb3';
      ctx.beginPath(); ctx.arc(2, 0, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    },

    drawPickup(ctx, p, time) {
      // 超时前 3 秒急速闪烁提示玩家赶紧抢捡！
      let alpha = 1;
      if (p.life !== undefined && p.life <= C.COIN_BLINK_TIME) {
        const freq = p.life < 1.2 ? 38 : 20;
        if (Math.sin(time * freq) < -0.1) alpha = 0.2;
      }

      const bob = Math.sin(time * 5 + p.bob) * 2.2;
      ctx.save();
      ctx.translate(p.x, p.y + bob);
      ctx.globalAlpha = alpha;

      if (p.kind === 'coin') {
        const isBig = p.value >= 6;
        const isMid = p.value >= 3 && p.value < 6;
        const sc = isBig ? 1.38 : isMid ? 1.18 : 1.0;
        ctx.scale(sc, sc);

        ctx.fillStyle = isBig ? 'rgba(255, 215, 80, 0.34)' : isMid ? 'rgba(45, 212, 191, 0.28)' : 'rgba(78, 238, 120, 0.24)';
        ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = isBig ? '#ffd166' : isMid ? '#2dd4bf' : '#43e87a';
        ctx.strokeStyle = '#111418';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, 6.8, 8.3, 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (isBig) {
          ctx.fillStyle = '#43e87a';
          ctx.beginPath(); ctx.ellipse(0, 0, 3.6, 4.6, 0.25, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#eafff0';
        ctx.beginPath(); ctx.arc(-2, -2.5, 2.1, 0, Math.PI * 2); ctx.fill();
      } else if (p.kind === 'repair') {
        ctx.fillStyle = '#ff6b6b';
        ctx.strokeStyle = '#111418';
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.roundRect(-9, -9, 18, 18, 5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-5, -1.8, 10, 3.6);
        ctx.fillRect(-1.8, -5, 3.6, 10);
      } else if (p.kind === 'crate') {
        ctx.fillStyle = 'rgba(255, 209, 102, 0.32)';
        ctx.beginPath(); ctx.arc(0, 0, 18 + Math.sin(time * 8) * 2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd166';
        ctx.strokeStyle = '#111418';
        ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.roundRect(-12, -10, 24, 20, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#8c5818';
        ctx.fillRect(-12, -2, 24, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-3, -4, 6, 8);
      }
      ctx.restore();
    },

    // ================= 武器与道具图标绘制 =================
    drawWeaponShape(ctx, weaponId, tierCol) {
      ctx.strokeStyle = '#111418';
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';

      switch (weaponId) {
        case 'nuke': {
          ctx.fillStyle = '#6c7582';
          ctx.beginPath();
          ctx.moveTo(-13, -5); ctx.lineTo(6, -8); ctx.lineTo(12, -5);
          ctx.lineTo(12, 5); ctx.lineTo(6, 8); ctx.lineTo(-13, 5);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ff5277';
          ctx.beginPath(); ctx.arc(11, 0, 5.5, -Math.PI * 0.5, Math.PI * 0.5); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffd166';
          ctx.fillRect(-5, -3, 6, 6);
          break;
        }
        case 'harvester': {
          ctx.fillStyle = '#68707d';
          ctx.beginPath(); ctx.roundRect(-12, -6.5, 25, 13, 3); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#a3f56c';
          ctx.beginPath(); ctx.arc(-4, -5, 3.5, 0, Math.PI * 2); ctx.arc(1, -5, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#23272e';
          ctx.fillRect(8, -4, 5, 8);
          break;
        }
        case 'saw': {
          ctx.fillStyle = '#b9f056';
          ctx.beginPath();
          for (let t = 0; t < 8; t++) {
            const a = (t / 8) * Math.PI * 2;
            ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
            ctx.lineTo(Math.cos(a + 0.38) * 7, Math.sin(a + 0.38) * 7);
          }
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#333942';
          ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          break;
        }
        case 'blade': {
          ctx.fillStyle = '#374151';
          ctx.fillRect(-13, -3, 8, 6); ctx.strokeRect(-13, -3, 8, 6);
          ctx.fillStyle = '#67e8f9';
          ctx.beginPath();
          ctx.moveTo(-5, -4.5); ctx.lineTo(14, -2); ctx.lineTo(18, 0); ctx.lineTo(14, 4); ctx.lineTo(-5, 4.5);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          break;
        }
        case 'wrench': {
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(-11, -3, 18, 6); ctx.strokeRect(-11, -3, 18, 6);
          ctx.beginPath();
          ctx.arc(9, 0, 6.5, 0.55, Math.PI * 2 - 0.55);
          ctx.lineTo(5, 0); ctx.closePath();
          ctx.fill(); ctx.stroke();
          break;
        }
        case 'missile': {
          ctx.fillStyle = '#47525e';
          ctx.beginPath(); ctx.roundRect(-10, -7, 19, 14, 3); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ff6b42';
          ctx.beginPath(); ctx.arc(5, -3.2, 2.6, 0, Math.PI * 2); ctx.arc(5, 3.2, 2.6, 0, Math.PI * 2); ctx.fill();
          break;
        }
        case 'mortar': {
          ctx.fillStyle = '#4e5864';
          ctx.beginPath(); ctx.roundRect(-10, -7, 19, 14, 3); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ff9248';
          ctx.fillRect(7, -5.5, 6, 11); ctx.strokeRect(7, -5.5, 6, 11);
          break;
        }
        case 'tesla': {
          ctx.fillStyle = '#4c3b78';
          ctx.beginPath(); ctx.arc(-2, 0, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#c4b5fd';
          ctx.beginPath(); ctx.arc(7, 0, 4.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          break;
        }
        case 'flamer': {
          ctx.fillStyle = '#574740';
          ctx.beginPath(); ctx.roundRect(-11, -5.5, 20, 11, 3); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ff7830';
          ctx.fillRect(8, -4, 6, 8); ctx.strokeRect(8, -4, 6, 8);
          break;
        }
        case 'railgun': {
          ctx.fillStyle = '#334254';
          ctx.fillRect(-10, -4, 26, 8); ctx.strokeRect(-10, -4, 26, 8);
          ctx.fillStyle = '#7bf6ff';
          ctx.fillRect(-2, -1.5, 17, 3);
          break;
        }
        case 'flak': {
          ctx.fillStyle = '#4d4642';
          ctx.beginPath(); ctx.roundRect(-10, -6.5, 20, 13, 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffae52';
          ctx.fillRect(8, -5.5, 6, 11); ctx.strokeRect(8, -5.5, 6, 11);
          break;
        }
        case 'pulse': {
          ctx.fillStyle = '#364b61';
          ctx.beginPath(); ctx.roundRect(-9, -5, 21, 10, 3); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#6bf0ff';
          ctx.fillRect(6, -2.5, 8, 5);
          break;
        }
        default: {
          ctx.fillStyle = '#4b5563';
          ctx.fillRect(-10, -4.5, 22, 9); ctx.strokeRect(-10, -4.5, 22, 9);
          ctx.fillStyle = tierCol || '#cbd5e1';
          ctx.fillRect(-4, -2, 7, 4);
          break;
        }
      }
    },

    renderIconCanvas(canvas, kind, id, tier = 0, cursed = false) {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      ctx.fillStyle = C.TIER_BG[tier] || C.TIER_BG[0];
      ctx.fillRect(0, 0, w, h);

      if (tier >= 4) {
        ctx.fillStyle = 'rgba(255, 209, 102, 0.28)';
        ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, w * 0.42, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 3;
        ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
      } else if (cursed) {
        ctx.fillStyle = 'rgba(176, 82, 255, 0.32)';
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.54, w * 0.38, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 3;
        ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
      }

      ctx.save();
      ctx.translate(w * 0.5, h * 0.52);
      if (kind === 'weapon') {
        ctx.rotate(-0.45);
        const s = (w / 48) * 1.18;
        ctx.scale(s, s);
        this.drawWeaponShape(ctx, id, C.TIER_COLORS[tier]);
      } else {
        const s = (w / 48) * 1.15;
        ctx.scale(s, s);
        this.drawItemShape(ctx, id);
      }
      ctx.restore();
    },

    drawItemShape(ctx, iconId) {
      ctx.strokeStyle = '#111418';
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      switch (iconId) {
        case 'sauce': {
          ctx.fillStyle = '#e03e2d';
          ctx.beginPath(); ctx.roundRect(-7, -4, 14, 17, 3); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#dfe6e9';
          ctx.fillRect(-4, -12, 8, 8); ctx.strokeRect(-4, -12, 8, 8);
          ctx.fillStyle = '#ffeaa7';
          ctx.fillRect(-5, 1, 10, 7);
          break;
        }
        case 'scope': {
          ctx.rotate(-0.4);
          ctx.fillStyle = '#d4a348';
          ctx.beginPath(); ctx.roundRect(-12, -5, 24, 10, 3); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#7bf6ff';
          ctx.beginPath(); ctx.arc(-10, 0, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          break;
        }
        case 'dumbbell': {
          ctx.fillStyle = '#374151';
          ctx.fillRect(-8, -2.5, 16, 5); ctx.strokeRect(-8, -2.5, 16, 5);
          ctx.fillRect(-13, -8, 6, 16); ctx.strokeRect(-13, -8, 6, 16);
          ctx.fillRect(7, -8, 6, 16); ctx.strokeRect(7, -8, 6, 16);
          break;
        }
        case 'turret': {
          ctx.fillStyle = '#6ab04c';
          ctx.beginPath(); ctx.roundRect(-9, -6, 18, 13, 3); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#4b5563';
          ctx.fillRect(5, -3, 9, 6); ctx.strokeRect(5, -3, 9, 6);
          break;
        }
        case 'heart': {
          ctx.fillStyle = '#ff4d6d';
          ctx.beginPath();
          ctx.moveTo(0, 11);
          ctx.bezierCurveTo(-15, 1, -13, -12, 0, -5);
          ctx.bezierCurveTo(13, -12, 15, 1, 0, 11);
          ctx.fill(); ctx.stroke();
          break;
        }
        case 'battery':
        case 'coil': {
          ctx.fillStyle = iconId === 'coil' ? '#a855f7' : '#38bdf8';
          ctx.beginPath(); ctx.roundRect(-8, -10, 16, 20, 3); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.moveTo(2, -6); ctx.lineTo(-4, 1); ctx.lineTo(1, 1); ctx.lineTo(-2, 7); ctx.lineTo(5, -1); ctx.lineTo(0, -1);
          ctx.closePath(); ctx.fill();
          break;
        }
        case 'shield':
        case 'thorn': {
          ctx.fillStyle = iconId === 'thorn' ? '#c2410c' : '#64748b';
          ctx.beginPath();
          ctx.moveTo(0, -12); ctx.lineTo(11, -7); ctx.lineTo(9, 6); ctx.lineTo(0, 13); ctx.lineTo(-9, 6); ctx.lineTo(-11, -7);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          break;
        }
        case 'dice': {
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath(); ctx.roundRect(-10, -10, 20, 20, 4); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#111418';
          ctx.beginPath(); ctx.arc(-4, -4, 2, 0, Math.PI * 2); ctx.arc(4, 4, 2, 0, Math.PI * 2); ctx.arc(0, 0, 2, 0, Math.PI * 2); ctx.fill();
          break;
        }
        case 'cpu': {
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath(); ctx.roundRect(-10, -10, 20, 20, 3); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#fef3c7';
          ctx.fillRect(-5, -5, 10, 10);
          break;
        }
        case 'curse':
        case 'skull': {
          ctx.fillStyle = iconId === 'curse' ? '#a855f7' : '#e2e8f0';
          ctx.beginPath(); ctx.arc(0, -2, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillRect(-5, 5, 10, 6); ctx.strokeRect(-5, 5, 10, 6);
          ctx.fillStyle = '#111418';
          ctx.beginPath(); ctx.arc(-3.5, -2, 2.2, 0, Math.PI * 2); ctx.arc(3.5, -2, 2.2, 0, Math.PI * 2); ctx.fill();
          break;
        }
        default: {
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#fff';
          ctx.beginPath(); ctx.arc(-3, -3, 3, 0, Math.PI * 2); ctx.fill();
          break;
        }
      }
    },

    drawOrbitWeapons(ctx, weapons, orbitR, time, isPreview = false) {
      if (!weapons || weapons.length === 0) return;
      const count = weapons.length;
      for (let i = 0; i < count; i++) {
        const w = weapons[i];
        const slotAng = -Math.PI * 0.5 + (i / count) * Math.PI * 2 + (isPreview ? time * 0.65 : Math.sin(time * 1.3 + i) * 0.06);
        const wx = Math.cos(slotAng) * orbitR;
        const wy = Math.sin(slotAng) * orbitR;
        const tierCol = C.TIER_COLORS[w.tier] || C.TIER_COLORS[0];

        ctx.save();
        ctx.translate(wx, wy);
        if (w.tier >= 4) {
          ctx.fillStyle = 'rgba(255, 209, 102, 0.35)';
          ctx.beginPath(); ctx.arc(0, 0, 17 + Math.sin(time * 9 + i) * 1.5, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#ffd166';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        } else if (w.cursed) {
          ctx.fillStyle = 'rgba(185, 122, 255, 0.32)';
          ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
        } else if (w.tier > 0) {
          ctx.fillStyle = tierCol;
          ctx.globalAlpha = 0.24;
          ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
        }

        ctx.rotate(w.id === 'saw' ? time * 14 + i : w.angle);
        ctx.translate(-(w.recoil || 0), 0);
        const sc = 0.92 + w.tier * 0.06;
        ctx.scale(sc, sc);
        this.drawWeaponShape(ctx, w.id, tierCol);
        ctx.restore();
      }
    },

    drawMechaModel(ctx, ch, opts) {
      const r = opts.radius || 21;
      const legAngle = opts.legAngle || 0;
      const torsoAngle = opts.torsoAngle || 0;
      const walkPhase = opts.walkPhase || 0;
      const hitFlash = !!opts.hitFlash;
      const thrusterLen = opts.thrusterLen || 0;

      ctx.save();
      ctx.rotate(legAngle);
      const stride = Math.sin(walkPhase) * 8;
      ctx.fillStyle = '#2d333b';
      ctx.strokeStyle = '#111418';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.roundRect(-10 + stride, -r * 0.9, 20, 10, 3); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(-10 - stride, r * 0.9 - 10, 20, 10, 3); ctx.fill(); ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.rotate(torsoAngle);
      if (thrusterLen > 0) {
        ctx.fillStyle = opts.overdrive ? '#ffaa44' : ch.glow;
        ctx.beginPath();
        ctx.moveTo(-16, -9); ctx.lineTo(-16 - thrusterLen, -5); ctx.lineTo(-16, -1);
        ctx.moveTo(-16, 1); ctx.lineTo(-16 - thrusterLen, 5); ctx.lineTo(-16, 9);
        ctx.fill();
      }

      ctx.fillStyle = hitFlash ? '#ffffff' : ch.color;
      ctx.strokeStyle = '#111418';
      ctx.lineWidth = 3;
      if (ch.id === 'bastion') {
        ctx.beginPath(); ctx.roundRect(-21, -21, 42, 42, 8); ctx.fill(); ctx.stroke();
        ctx.fillStyle = ch.colorDark;
        ctx.fillRect(-14, -20, 18, 6);
        ctx.fillRect(-14, 14, 18, 6);
      } else if (ch.id === 'strider') {
        ctx.beginPath();
        ctx.moveTo(23, 0); ctx.lineTo(6, -17); ctx.lineTo(-19, -14); ctx.lineTo(-13, 0); ctx.lineTo(-19, 14); ctx.lineTo(6, 17);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (ch.id === 'engineer') {
        ctx.beginPath(); ctx.roundRect(-19, -18, 38, 36, 9); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-15, -14, 10, 28);
        ctx.strokeRect(-15, -14, 10, 28);
      } else {
        ctx.beginPath();
        ctx.moveTo(20, -9); ctx.lineTo(20, 9); ctx.lineTo(8, 19); ctx.lineTo(-17, 17); ctx.lineTo(-20, -17); ctx.lineTo(8, -19);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }

      ctx.fillStyle = ch.glow;
      ctx.strokeStyle = '#111418';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(4, -7, 13, 14, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(8, -4.5, 5, 3.5);
      ctx.restore();
    },

    drawHangarPreview(canvas, ch, time, selected) {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const tw = Math.round(rect.width * dpr);
      const th = Math.round(rect.height * dpr);
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }
      const ctx = canvas.getContext('2d');
      const w = rect.width;
      const h = rect.height;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.fillStyle = selected ? '#27241d' : '#1b1e24';
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(w * 0.5, h * 0.52);
      const minDim = Math.min(w, h);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(4, 8, minDim * 0.3, minDim * 0.22, 0, 0, Math.PI * 2); ctx.fill();

      const scale = (minDim / 88) * 1.04;
      ctx.scale(scale, scale);
      const rot = -0.25 + Math.sin(time * 1.1) * 0.32;
      this.drawMechaModel(ctx, ch, {
        radius: ch.radius || 21,
        legAngle: rot * 0.5,
        torsoAngle: rot,
        walkPhase: Math.sin(time * 2.5) * 0.25,
        thrusterLen: selected ? 12 : 0,
      });
      if (ch.startWeapons) {
        const pws = ch.startWeapons.map((id) => ({ id, tier: 0, angle: rot }));
        this.drawOrbitWeapons(ctx, pws, 40, time, true);
      }
      ctx.restore();
    },

    drawPlayer(ctx, p, time) {
      const moving = Math.hypot(p.vx, p.vy) > 25;
      const thrusterLen = p.dashTimer > 0 ? 32 : (p.overdriveTimer > 0 || p.perfectBuffTimer > 0) ? 22 : moving ? 10 : 0;

      ctx.save();
      ctx.translate(p.x, p.y);

      if (p.perfectBuffTimer > 0) {
        ctx.strokeStyle = 'rgba(255, 209, 102, 0.7)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 11 + Math.sin(time * 18) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }

      const sq = p.squash || 1;
      ctx.scale(sq, 2 - sq);
      this.drawMechaModel(ctx, p.chassis, {
        radius: p.radius,
        legAngle: p.legAngle,
        torsoAngle: p.torsoAngle,
        walkPhase: p.walkPhase,
        hitFlash: p.hitFlash > 0,
        thrusterLen,
        overdrive: p.overdriveTimer > 0 || p.perfectBuffTimer > 0,
      });
      ctx.scale(1 / sq, 1 / (2 - sq));

      this.drawOrbitWeapons(ctx, p.weapons, p.radius + 27, time, false);

      if (p.aegisTimer > 0) {
        ctx.strokeStyle = '#ffd166';
        ctx.fillStyle = 'rgba(255, 209, 102, 0.16)';
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(0, 0, p.radius + 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    },

    // 敌军预警线、冲锋走廊、维修绿线与十字旋转激光渲染
    drawEnemyTelegraph(ctx, e, game, time) {
      // 1. 狂暴冲撞兽 / 裂地暴君 红色直线冲锋跑道预警
      if (e.chargeWindup > 0) {
        const len = e.type === 'elite' || e.type === 'boss' ? 350 : 280;
        const hw = e.radius * 0.95;
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(e.aimAngle);
        ctx.fillStyle = 'rgba(255, 64, 88, 0.22)';
        ctx.strokeStyle = 'rgba(255, 72, 92, 0.85)';
        ctx.lineWidth = 2.2;
        ctx.fillRect(0, -hw, len, hw * 2);
        ctx.strokeRect(0, -hw, len, hw * 2);
        ctx.restore();
      }

      // 2. 磁轨狙击车激光瞄准线
      if (e.type === 'lancer' && e.aimTimer > 0) {
        const len = e.aimDist || 600;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 64, 88, 0.85)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.aimAngle) * len, e.y + Math.sin(e.aimAngle) * len);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // 3. 战地维修机绿色治疗加速连线
      if (e.type === 'healer' && e.healTargetId) {
        const ally = game.enemies.find((a) => a.id === e.healTargetId);
        if (ally) {
          ctx.save();
          ctx.strokeStyle = 'rgba(46, 204, 113, 0.82)';
          ctx.lineWidth = 3 + Math.sin(time * 14) * 0.8;
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(ally.x, ally.y);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 4. 十字激光塔 4 道实时旋转红光刃
      if (e.type === 'spinner' && e.stunTimer <= 0) {
        ctx.save();
        ctx.translate(e.x, e.y);
        for (let b = 0; b < 4; b++) {
          const ba = e.laserRot + b * Math.PI * 0.5;
          const x2 = Math.cos(ba) * 172;
          const y2 = Math.sin(ba) * 172;
          ctx.strokeStyle = 'rgba(255, 59, 78, 0.85)';
          ctx.lineWidth = 6.5;
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(x2, y2); ctx.stroke();
          ctx.strokeStyle = '#fff0f0';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 5. 精英 / 终极领主扫射激光预警线
      if ((e.type === 'boss' || e.type === 'elite') && e.sweepWindup > 0) {
        const style = e.eliteStyle || 'leviathan';
        const cnt = style === 'valkyrie' ? 4 : ((style === 'hive' || e.enraged) ? 2 : 1);
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 64, 88, 0.82)';
        ctx.lineWidth = 3.4;
        ctx.setLineDash([14, 8]);
        for (let b = 0; b < cnt; b++) {
          const ba = e.sweepAngle + (b / cnt) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(e.x + Math.cos(ba) * 700, e.y + Math.sin(ba) * 700);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.restore();
      }
    },

    drawEnemy(ctx, e, time) {
      ctx.save();
      ctx.translate(e.x, e.y);

      if (e.cursed) {
        ctx.fillStyle = 'rgba(176, 82, 255, 0.28)';
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 7 + Math.sin(time * 10) * 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.enraged) {
        ctx.fillStyle = 'rgba(255, 59, 78, 0.28)';
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 11 + Math.sin(time * 14) * 3, 0, Math.PI * 2);
        ctx.fill();
      }

      const col = e.hitFlash > 0 ? '#ffffff' : e.stunTimer > 0 ? '#74b9ff' : e.slowTimer > 0 ? '#81ecec' : e.color;
      ctx.strokeStyle = '#111418';
      ctx.lineWidth = 2.8;

      if (e.type === 'swarmer' || e.type === 'beetle') {
        ctx.rotate(e.angle);
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(0, 0, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = e.accent;
        ctx.beginPath();
        if (e.type === 'beetle') {
          ctx.arc(-2, 0, 5.5 + Math.sin(time * 18) * 1.2, 0, Math.PI * 2);
        } else {
          ctx.arc(4, -4, 3.2, 0, Math.PI * 2); ctx.arc(4, 4, 3.2, 0, Math.PI * 2);
        }
        ctx.fill();
      } else if (e.type === 'acid_bug') {
        ctx.rotate(e.angle);
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.ellipse(-2, 0, e.radius * 1.12, e.radius * 0.9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#c8ff8c';
        ctx.beginPath(); ctx.arc(-4, -5, 4, 0, Math.PI * 2); ctx.arc(-4, 5, 4, 0, Math.PI * 2); ctx.arc(5, 0, 3.5, 0, Math.PI * 2); ctx.fill();
      } else if (e.type === 'drone') {
        ctx.rotate(e.angle);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(16, 0); ctx.lineTo(-10, -13); ctx.lineTo(-5, 0); ctx.lineTo(-10, 13);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = e.accent;
        ctx.beginPath(); ctx.arc(3, 0, 3.6, 0, Math.PI * 2); ctx.fill();
      } else if (e.type === 'shielder') {
        ctx.rotate(e.angle);
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.roundRect(-15, -15, 30, 30, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = e.accent;
        ctx.fillRect(3, -5, 7, 10);
        // 正面高光能量防暴盾弧
        if (e.stunTimer <= 0) {
          ctx.strokeStyle = '#67e8f9';
          ctx.lineWidth = 5.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, e.radius + 4, -1.08, 1.08);
          ctx.stroke();
        }
      } else if (e.type === 'charger') {
        ctx.rotate(e.angle);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(25, 0); ctx.lineTo(-14, -19); ctx.lineTo(-18, 0); ctx.lineTo(-14, 19);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(4, -9, 11, 4); ctx.fillRect(4, 5, 11, 4);
      } else if (e.type === 'lancer') {
        ctx.rotate(e.angle);
        ctx.fillStyle = '#262930';
        ctx.fillRect(-22, -20, 44, 8); ctx.strokeRect(-22, -20, 44, 8);
        ctx.fillRect(-22, 12, 44, 8); ctx.strokeRect(-22, 12, 44, 8);
        ctx.fillStyle = col;
        ctx.fillRect(-17, -13, 34, 26); ctx.strokeRect(-17, -13, 34, 26);
        ctx.fillStyle = '#20242a';
        ctx.fillRect(2, -4, 32, 8); ctx.strokeRect(2, -4, 32, 8);
      } else if (e.type === 'spawner') {
        ctx.rotate(e.angle);
        ctx.fillStyle = col;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          const vx = Math.cos(a) * e.radius;
          const vy = Math.sin(a) * e.radius;
          if (k === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffeaa7';
        ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (e.type === 'healer') {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(0, 0, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-8, -2.5, 16, 5);
        ctx.fillRect(-2.5, -8, 5, 16);
      } else if (e.type === 'mortar_bug') {
        ctx.rotate(e.angle);
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.roundRect(-18, -16, 36, 32, 9); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#1f242b';
        ctx.beginPath(); ctx.arc(-2, 0, 9.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ff9f43';
        ctx.beginPath(); ctx.arc(-2, 0, 4.5, 0, Math.PI * 2); ctx.fill();
      } else if (e.type === 'splitter' || e.type === 'mini_shard') {
        ctx.rotate(e.angle + time * 1.8);
        ctx.fillStyle = col;
        const sides = e.type === 'splitter' ? 5 : 3;
        ctx.beginPath();
        for (let k = 0; k < sides; k++) {
          const a = (k / sides) * Math.PI * 2;
          const r = e.radius * (k % 2 === 0 ? 1.08 : 0.88);
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = e.accent;
        ctx.beginPath(); ctx.arc(0, 0, e.radius * 0.34, 0, Math.PI * 2); ctx.fill();
      } else if (e.type === 'spinner') {
        ctx.rotate(e.laserRot);
        ctx.fillStyle = '#2d3436';
        ctx.beginPath(); ctx.arc(0, 0, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = col;
        ctx.fillRect(-7, -e.radius - 3, 14, e.radius * 2 + 6);
        ctx.fillRect(-e.radius - 3, -7, e.radius * 2 + 6, 14);
        ctx.fillStyle = '#ff7979';
        ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (e.type === 'loot_drone') {
        ctx.rotate(e.angle);
        ctx.fillStyle = 'rgba(255, 209, 102, 0.35)';
        ctx.beginPath(); ctx.arc(0, 0, e.radius + 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.roundRect(-16, -13, 32, 26, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff9db';
        ctx.beginPath(); ctx.arc(2, 0, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (e.type === 'goliath') {
        ctx.rotate(e.angle);
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.roundRect(-25, -24, 50, 48, 10); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#262930';
        ctx.fillRect(12, -16, 18, 8); ctx.strokeRect(12, -16, 18, 8);
        ctx.fillRect(12, 8, 18, 8); ctx.strokeRect(12, 8, 18, 8);
        ctx.fillStyle = e.accent;
        ctx.fillRect(2, -8, 12, 16);
      } else if (e.type === 'boss' || e.type === 'elite') {
        const sc = e.type === 'boss' ? 1 : 0.76;
        ctx.scale(sc, sc);
        for (let i = 0; i < 6; i++) {
          const ba = (i / 6) * Math.PI * 2 + Math.sin(time * 3 + i) * 0.1;
          ctx.strokeStyle = '#14161a';
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(Math.cos(ba) * 26, Math.sin(ba) * 26);
          ctx.lineTo(Math.cos(ba) * 64, Math.sin(ba) * 64);
          ctx.stroke();
        }
        ctx.rotate(e.angle);
        ctx.fillStyle = col;
        ctx.strokeStyle = '#111418';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.roundRect(-42, -38, 86, 76, 14);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = e.eliteStyle === 'valkyrie' ? '#4cd4f0' : e.eliteStyle === 'hive' ? '#b97aff' : '#ff4757';
        ctx.beginPath(); ctx.arc(8, 0, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffeaa7';
        ctx.beginPath(); ctx.arc(10, 0, 6.5, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.rotate(e.angle);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(-e.radius * 0.85, -e.radius * 0.85, e.radius * 1.7, e.radius * 1.7, 6);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = e.accent;
        ctx.fillRect(4, -5, 9, 10);
      }
      ctx.restore();

      if (e.type !== 'boss' && e.type !== 'elite' && (e.hp < e.maxHp || e.type === 'loot_drone')) {
        const bw = Math.max(28, e.radius * 1.85);
        const ratio = Math.max(0, e.hp / e.maxHp);
        ctx.fillStyle = '#111418';
        ctx.fillRect(e.x - bw * 0.5 - 1, e.y - e.radius - 12, bw + 2, 6);
        ctx.fillStyle = e.type === 'loot_drone' ? '#ffd166' : '#ff4d4f';
        ctx.fillRect(e.x - bw * 0.5, e.y - e.radius - 11, bw * ratio, 4);
      }
    },

    drawProjectile(ctx, p, time) {
      ctx.save();
      if (p.kind === 'missile' || p.kind === 'nuke') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        const big = p.kind === 'nuke' ? 1.5 : 1.05;
        ctx.scale(big, big);
        ctx.fillStyle = p.kind === 'nuke' ? p.color : '#f1f5f9';
        ctx.strokeStyle = '#111418';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(-7, -3.5, 15, 7, 3); ctx.fill(); ctx.stroke();
      } else if (p.kind === 'wave_blade') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.strokeStyle = '#7bf6ff';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-6, 0, 18, -0.85, 0.85);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      } else if (p.kind === 'chakram') {
        ctx.translate(p.x, p.y);
        ctx.rotate(time * 22);
        ctx.fillStyle = '#ffd166';
        ctx.strokeStyle = '#111418';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, p.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#181a20';
        ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, Math.PI * 2); ctx.fill();
      } else if (p.kind === 'enemy') {
        ctx.fillStyle = p.color || '#ff4757';
        ctx.strokeStyle = '#111418';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius + 1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff0f0';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius * 0.42, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.strokeStyle = '#111418';
        ctx.lineWidth = p.radius * 2 + 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x - p.vx * 0.018, p.y - p.vy * 0.018);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        ctx.strokeStyle = p.isCrit ? '#ffd166' : p.color;
        ctx.lineWidth = p.radius * 1.65;
        ctx.beginPath();
        ctx.moveTo(p.x - p.vx * 0.018, p.y - p.vy * 0.018);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
      ctx.restore();
    },
  };

  MG.R = R;
})(window.MG);
