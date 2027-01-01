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

      // 1. 绘制有限边界竞技场底图
      ctx.drawImage(world.canvas, world.originX, world.originY);

      // 2. 红色 × 刷怪预警标记（《土豆兄弟》核心公平提示）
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

      // 3. 迫击炮落点预警圈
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

      // 4. 地面拾取物（荧光绿合金、回血晶石、补给箱）
      for (const p of game.pickups) {
        this.drawPickup(ctx, p, time);
      }

      // 5. 接地投影层
      for (const r of world.rocks) this.drawRockShadow(ctx, r);
      for (const pr of world.props) this.drawPropShadow(ctx, pr);
      for (const tr of game.turrets) {
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.beginPath();
        ctx.ellipse(tr.x + 5, tr.y + 7, 17, 12, 0, 0, Math.PI * 2);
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

      // 6. 战场互动物与立体岩柱
      for (const pr of world.props) this.drawProp(ctx, pr, time);
      for (const r of world.rocks) this.drawRock(ctx, r, world.biome);

      // 7. 友方工程哨戒机炮塔
      for (const tr of game.turrets) {
        this.drawFriendlyTurret(ctx, tr, game.player && game.player.turretOverclockTimer > 0, time);
      }

      // 8. 冲刺残影
      if (game.player && game.player.afterimages.length > 0) {
        for (const ai of game.player.afterimages) {
          ctx.save();
          ctx.translate(ai.x, ai.y);
          ctx.rotate(ai.angle);
          ctx.globalAlpha = ai.alpha * 0.36;
          ctx.fillStyle = game.player.chassis.glow;
          ctx.beginPath();
          ctx.arc(0, 0, game.player.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 9. 敌人与激光预警线
      for (const e of game.enemies) {
        this.drawEnemyTelegraph(ctx, e);
        this.drawEnemy(ctx, e, time);
      }

      // 10. 玩家机甲 + 6 槽浮游武器阵列
      if (game.player && game.mode !== 'gameover') {
        this.drawPlayer(ctx, game.player, time);
      }

      // 11. 近战斩击弧光
      for (const sl of game.slashes) {
        const prog = U.clamp(sl.t / sl.duration, 0, 1);
        ctx.save();
        ctx.translate(sl.x, sl.y);
        ctx.rotate(sl.angle);
        ctx.strokeStyle = sl.color;
        ctx.globalAlpha = 1 - prog;
        ctx.lineWidth = 10 * (1 - prog * 0.6);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, sl.radius * (0.75 + prog * 0.25), -0.85, 0.85);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.5 * (1 - prog);
        ctx.stroke();
        ctx.restore();
      }

      // 12. 飞行迫击炮弹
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

      // 13. 投射物
      for (const p of game.projectiles) this.drawProjectile(ctx, p);

      // 14. 光束与闪电链
      for (const b of game.beams) {
        const a = 1 - U.clamp(b.t / b.duration, 0, 1);
        ctx.save();
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = a * 0.85;
        ctx.lineWidth = b.width * (0.45 + 0.55 * a);
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = a;
        ctx.lineWidth = Math.max(1.5, b.width * 0.35 * a);
        ctx.stroke();
        ctx.restore();
      }

      // 15. 爆炸环与粒子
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

      // 16. 粗描边浮动伤害数字（清晰醒目！）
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
        // 补给木箱/军械箱（打碎出回血包或合金）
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
      if (overclock) {
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 22 + Math.sin(time * 14) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }
      // 三脚底座
      ctx.fillStyle = '#36404a';
      ctx.strokeStyle = '#111418';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 旋转机炮头
      ctx.rotate(tr.angle);
      ctx.translate(-(tr.recoil || 0), 0);
      ctx.fillStyle = '#47535e';
      ctx.fillRect(2, -5.5, 17, 4);
      ctx.strokeRect(2, -5.5, 17, 4);
      ctx.fillRect(2, 1.5, 17, 4);
      ctx.strokeRect(2, 1.5, 17, 4);
      ctx.fillStyle = '#6ab04c';
      ctx.beginPath();
      ctx.roundRect(-9, -9, 17, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d9ffb3';
      ctx.beginPath(); ctx.arc(1, 0, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    },

    drawPickup(ctx, p, time) {
      const bob = Math.sin(time * 5 + p.bob) * 2.2;
      ctx.save();
      ctx.translate(p.x, p.y + bob);
      if (p.kind === 'coin') {
        // 《土豆兄弟》标志性荧光绿合金块（带粗黑描边，储蓄袋双倍款带金边）
        ctx.fillStyle = p.fromBag ? 'rgba(255, 215, 80, 0.3)' : 'rgba(78, 238, 120, 0.25)';
        ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = p.fromBag ? '#8cf565' : '#43e87a';
        ctx.strokeStyle = '#111418';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, 6.8, 8.2, 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#d8ffe4';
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
        ctx.fillStyle = '#ffd166';
        ctx.strokeStyle = '#111418';
        ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.roundRect(-11, -9, 22, 18, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#8c5818';
        ctx.fillRect(-11, -2, 22, 4);
      }
      ctx.restore();
    },

    // =========================================================================
    // 武器矢量绘制器（同时供战场浮游武器 + 商店/背包正方形手绘图标卡复用！）
    // =========================================================================
    drawWeaponShape(ctx, weaponId, tierCol) {
      ctx.strokeStyle = '#111418';
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';

      switch (weaponId) {
        case 'nuke': {
          // 核弹发射器（还原用户图1粗犷筒身+弹头）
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
          // 合金发射器（还原用户图2装满金币晶石的方管发射器！）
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

    // 绘制商店/物品栏正方形图标画布（武器与道具统一粗描边手绘质感 + 紫焰诅咒特效）
    renderIconCanvas(canvas, kind, id, tier = 0, cursed = false) {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // 品阶底色块
      ctx.fillStyle = C.TIER_BG[tier] || C.TIER_BG[0];
      ctx.fillRect(0, 0, w, h);

      // 诅咒紫焰光效（致敬截图1与3的紫色妖火！）
      if (cursed) {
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
          // 辣酱瓶（还原截图3红色玻璃瓶！）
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
        if (w.cursed) {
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

      // 双足
      ctx.save();
      ctx.rotate(legAngle);
      const stride = Math.sin(walkPhase) * 8;
      ctx.fillStyle = '#2d333b';
      ctx.strokeStyle = '#111418';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.roundRect(-10 + stride, -r * 0.9, 20, 10, 3); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(-10 - stride, r * 0.9 - 10, 20, 10, 3); ctx.fill(); ctx.stroke();
      ctx.restore();

      // 躯干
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

      // 护目镜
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
      const thrusterLen = p.dashTimer > 0 ? 32 : p.overdriveTimer > 0 ? 20 : moving ? 10 : 0;

      ctx.save();
      ctx.translate(p.x, p.y);
      const sq = p.squash || 1;
      ctx.scale(sq, 2 - sq);
      this.drawMechaModel(ctx, p.chassis, {
        radius: p.radius,
        legAngle: p.legAngle,
        torsoAngle: p.torsoAngle,
        walkPhase: p.walkPhase,
        hitFlash: p.hitFlash > 0,
        thrusterLen,
        overdrive: p.overdriveTimer > 0,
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

    drawEnemyTelegraph(ctx, e) {
      if (e.type === 'lancer' && e.aimTimer > 0) {
        const len = e.aimDist || 560;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 64, 88, 0.8)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.aimAngle) * len, e.y + Math.sin(e.aimAngle) * len);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      if ((e.type === 'boss' || e.type === 'elite') && e.sweepWindup > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 64, 88, 0.78)';
        ctx.lineWidth = 3.4;
        ctx.setLineDash([14, 8]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.sweepAngle) * 680, e.y + Math.sin(e.sweepAngle) * 680);
        ctx.stroke();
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
      }

      const col = e.hitFlash > 0 ? '#ffffff' : e.stunTimer > 0 ? '#74b9ff' : e.slowTimer > 0 ? '#81ecec' : e.color;
      ctx.strokeStyle = '#111418';
      ctx.lineWidth = 2.8;

      if (e.type === 'swarmer' || e.type === 'beetle') {
        ctx.rotate(e.angle);
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(0, 0, e.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = e.accent;
        ctx.beginPath(); ctx.arc(4, -4, 3.2, 0, Math.PI * 2); ctx.arc(4, 4, 3.2, 0, Math.PI * 2); ctx.fill();
      } else if (e.type === 'drone') {
        ctx.rotate(e.angle);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(16, 0); ctx.lineTo(-10, -13); ctx.lineTo(-5, 0); ctx.lineTo(-10, 13);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = e.accent;
        ctx.beginPath(); ctx.arc(3, 0, 3.6, 0, Math.PI * 2); ctx.fill();
      } else if (e.type === 'charger') {
        ctx.rotate(e.angle);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(24, 0); ctx.lineTo(-14, -19); ctx.lineTo(-18, 0); ctx.lineTo(-14, 19);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(4, -9, 10, 4); ctx.fillRect(4, 5, 10, 4);
      } else if (e.type === 'lancer') {
        ctx.rotate(e.angle);
        ctx.fillStyle = '#262930';
        ctx.fillRect(-22, -20, 44, 8); ctx.strokeRect(-22, -20, 44, 8);
        ctx.fillRect(-22, 12, 44, 8); ctx.strokeRect(-22, 12, 44, 8);
        ctx.fillStyle = col;
        ctx.fillRect(-17, -13, 34, 26); ctx.strokeRect(-17, -13, 34, 26);
        ctx.fillStyle = '#20242a';
        ctx.fillRect(2, -4, 32, 8); ctx.strokeRect(2, -4, 32, 8);
      } else if (e.type === 'boss' || e.type === 'elite') {
        const sc = e.type === 'boss' ? 1 : 0.74;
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
        ctx.fillStyle = '#ff4757';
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

      if (e.type !== 'boss' && e.type !== 'elite' && e.hp < e.maxHp) {
        const bw = Math.max(26, e.radius * 1.8);
        const ratio = Math.max(0, e.hp / e.maxHp);
        ctx.fillStyle = '#111418';
        ctx.fillRect(e.x - bw * 0.5 - 1, e.y - e.radius - 12, bw + 2, 6);
        ctx.fillStyle = '#ff4d4f';
        ctx.fillRect(e.x - bw * 0.5, e.y - e.radius - 11, bw * ratio, 4);
      }
    },

    drawProjectile(ctx, p) {
      ctx.save();
      if (p.kind === 'missile' || p.kind === 'nuke') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        const big = p.kind === 'nuke' ? 1.45 : 1;
        ctx.scale(big, big);
        ctx.fillStyle = p.kind === 'nuke' ? '#ff5277' : '#f1f5f9';
        ctx.strokeStyle = '#111418';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(-7, -3.5, 15, 7, 3); ctx.fill(); ctx.stroke();
      } else if (p.kind === 'enemy') {
        ctx.fillStyle = '#ff4757';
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
