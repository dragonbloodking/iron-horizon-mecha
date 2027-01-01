window.MG = window.MG || {};

(function (MG) {
  'use strict';

  const { U, C } = MG;
  const CS = C.CHUNK_SIZE;

  const R = {
    weather: [],
    initWeather() {
      this.weather = [];
      for (let i = 0; i < 68; i++) {
        this.weather.push({
          x: Math.random(),
          y: Math.random(),
          speed: 0.04 + Math.random() * 0.14,
          size: 1.4 + Math.random() * 2.8,
          drift: (Math.random() - 0.5) * 0.08,
          alpha: 0.22 + Math.random() * 0.52,
        });
      }
    },

    render(ctx, w, h, game, dt) {
      if (this.weather.length === 0) this.initWeather();
      const cam = game.camera;
      const world = game.world;
      const time = game.visualTime;

      ctx.save();
      ctx.fillStyle = '#15171a';
      ctx.fillRect(0, 0, w, h);

      // 相机变换（包含屏幕震动）
      const shakeX = (Math.random() - 0.5) * 2 * cam.shake;
      const shakeY = (Math.random() - 0.5) * 2 * cam.shake;
      ctx.translate(w * 0.5 + shakeX, h * 0.5 + shakeY);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      const halfW = (w * 0.5) / cam.zoom + 140;
      const halfH = (h * 0.5) / cam.zoom + 140;
      const cx0 = Math.floor((cam.x - halfW) / CS);
      const cx1 = Math.floor((cam.x + halfW) / CS);
      const cy0 = Math.floor((cam.y - halfH) / CS);
      const cy1 = Math.floor((cam.y + halfH) / CS);

      const visibleChunks = [];
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const ch = world.getChunk(cx, cy, game.mode === 'playing' ? game : null);
          visibleChunks.push(ch);
          ctx.drawImage(ch.canvas, ch.ox, ch.oy);
        }
      }

      // 1. 完整降落基地停机坪（跨区块无接缝，重工钢板与呼吸导航灯）
      if (Math.abs(cam.x) < halfW + 200 && Math.abs(cam.y) < halfH + 200) {
        this.drawBasePad(ctx, time);
      }

      // 1b. 地面地标圈（中继捕获环、领主警戒环）
      for (const ch of visibleChunks) {
        if (ch.poi) this.drawPoiGround(ctx, ch.poi, time);
      }

      // 1c. 土豆兄弟式红色 × 刷怪预警标记（公平清晰，绝不背后偷袭）
      if (game.spawnQueue && game.spawnQueue.length > 0) {
        for (const sq of game.spawnQueue) {
          const prog = U.clamp(sq.t / sq.delay, 0, 1);
          const s = (1 - prog * 0.35) * (sq.type === 'goliath' ? 28 : 19);
          ctx.save();
          ctx.translate(sq.x, sq.y);
          ctx.globalAlpha = 0.55 + Math.sin(time * 24) * 0.35;
          ctx.strokeStyle = '#ff384c';
          ctx.lineWidth = 4.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-s, -s); ctx.lineTo(s, s);
          ctx.moveTo(s, -s); ctx.lineTo(-s, s);
          ctx.stroke();
          ctx.strokeStyle = '#ffd166';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, s * 1.15 * (1 - prog * 0.5), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 2. 迫击炮落点预警圈
      for (const m of game.mortars) {
        const prog = U.clamp(m.t / m.duration, 0, 1);
        ctx.save();
        ctx.translate(m.tx, m.ty);
        ctx.strokeStyle = m.fromPlayer ? 'rgba(76, 212, 240, 0.85)' : 'rgba(255, 86, 68, 0.92)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = m.fromPlayer
          ? `rgba(76, 212, 240, ${0.08 + prog * 0.16})`
          : `rgba(255, 64, 52, ${0.08 + prog * 0.28})`;
        ctx.beginPath();
        ctx.arc(0, 0, m.radius * prog, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 3. 轨道打击预警光柱
      for (const st of game.orbitalStrikes) {
        const prog = U.clamp(st.t / st.delay, 0, 1);
        ctx.save();
        ctx.translate(st.x, st.y);
        ctx.strokeStyle = `rgba(255, 224, 120, ${0.45 + prog * 0.55})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, st.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, st.radius * (1 - prog * 0.88), 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(255, 215, 100, ${0.14 + prog * 0.22})`;
        ctx.beginPath();
        ctx.arc(0, 0, st.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 4. 拾取物
      for (const p of game.pickups) {
        this.drawPickup(ctx, p, time);
      }

      // 5. 统一软投影层 + 环境光遮蔽（AO）
      for (const ch of visibleChunks) {
        for (const r of ch.rocks) this.drawRockShadow(ctx, r);
        for (const pr of ch.props) this.drawPropShadow(ctx, pr);
      }
      for (const e of game.enemies) {
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.beginPath();
        ctx.ellipse(e.x + 8, e.y + 11, e.radius * 1.12, e.radius * 0.84, 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
      if (game.player) {
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.beginPath();
        ctx.ellipse(game.player.x + 10, game.player.y + 13, game.player.radius * 1.32, game.player.radius * 0.96, 0.2, 0, Math.PI * 2);
        ctx.fill();
        // 脚下接地 AO
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.arc(game.player.x, game.player.y + 2, game.player.radius * 1.12, 0, Math.PI * 2);
        ctx.fill();
      }

      // 6. 可摧毁重工道具
      for (const ch of visibleChunks) {
        for (const pr of ch.props) {
          this.drawProp(ctx, pr, time);
        }
      }

      // 7. 分面受光立体岩山/台地
      for (const ch of visibleChunks) {
        for (const r of ch.rocks) {
          this.drawRock(ctx, r, ch.biome);
        }
      }

      // 8. 冲刺残影（机甲轮廓离子幽灵）
      if (game.player && game.player.afterimages.length > 0) {
        for (const ai of game.player.afterimages) {
          ctx.save();
          ctx.translate(ai.x, ai.y);
          ctx.rotate(ai.angle);
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = ai.alpha * 0.42;
          ctx.fillStyle = game.player.chassis.glow;
          ctx.beginPath();
          ctx.moveTo(22, -7); ctx.lineTo(22, 7);
          ctx.lineTo(8, 22); ctx.lineTo(-18, 18);
          ctx.lineTo(-22, -18); ctx.lineTo(8, -22);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      // 9. 敌方单位 + 激光预警
      for (const e of game.enemies) {
        if (Math.abs(e.x - cam.x) > halfW + 110 || Math.abs(e.y - cam.y) > halfH + 110) continue;
        this.drawEnemyTelegraph(ctx, e);
        this.drawEnemy(ctx, e, time);
      }

      // 10. 玩家高精重型机甲
      if (game.player && game.mode !== 'gameover') {
        this.drawPlayer(ctx, game.player, time);
      }

      // 11. 信号中继塔（高层立体结构）
      for (const ch of visibleChunks) {
        if (ch.poi && ch.poi.type === 'relay') {
          this.drawRelayTower(ctx, ch.poi, time);
        }
      }

      // 12. 飞行迫击炮弹（带抛物线阴影与尾迹）
      for (const m of game.mortars) {
        const prog = U.clamp(m.t / m.duration, 0, 1);
        const arcH = Math.sin(prog * Math.PI) * 120;
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.beginPath();
        ctx.ellipse(m.x, m.y, 6, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.arc(m.x, m.y - arcH, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#2e3238';
        ctx.beginPath();
        ctx.arc(m.x, m.y - arcH, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff5cc';
        ctx.beginPath();
        ctx.arc(m.x - 1, m.y - arcH - 1, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 13. 子弹与追踪飞弹
      for (const p of game.projectiles) {
        this.drawProjectile(ctx, p);
      }

      // 14. 激光束与闪电电弧
      for (const b of game.beams) {
        const a = 1 - U.clamp(b.t / b.duration, 0, 1);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = a * 0.45;
        ctx.lineWidth = b.width * 1.9 * (0.4 + 0.6 * a);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();

        ctx.globalAlpha = a * 0.85;
        ctx.lineWidth = b.width * (0.45 + 0.55 * a);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = a;
        ctx.lineWidth = Math.max(1.5, b.width * 0.34 * a);
        ctx.stroke();
        ctx.restore();
      }

      // 15. 冲击波环
      for (const rg of game.rings) {
        const prog = U.clamp(rg.t / rg.duration, 0, 1);
        const rad = U.lerp(8, rg.maxR, 1 - Math.pow(1 - prog, 2.2));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rg.color;
        ctx.globalAlpha = 1 - prog;
        ctx.lineWidth = Math.max(1, rg.lineWidth * (1 - prog * 0.7));
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 16. 粒子效果
      for (const pt of game.particles) {
        const a = (1 - U.clamp(1 - pt.life / pt.maxLife, 0, 1)) * pt.alpha;
        const sz = U.lerp(pt.endSize, pt.size, pt.life / pt.maxLife);
        ctx.save();
        ctx.globalAlpha = Math.max(0, a);
        if (pt.glow) ctx.globalCompositeOperation = 'lighter';
        if (pt.kind === 'casing') {
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.angle);
          ctx.fillStyle = pt.color;
          ctx.fillRect(-3, -1.2, 6, 2.4);
        } else if (pt.kind === 'debris') {
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.angle);
          ctx.fillStyle = pt.color;
          ctx.fillRect(-sz, -sz * 0.6, sz * 2, sz * 1.2);
          ctx.strokeStyle = 'rgba(0,0,0,0.4)';
          ctx.lineWidth = 0.8;
          ctx.strokeRect(-sz, -sz * 0.6, sz * 2, sz * 1.2);
        } else if (pt.kind === 'spark') {
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = Math.max(1.2, sz * 0.55);
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
          ctx.lineTo(pt.x - pt.vx * 0.04, pt.y - pt.vy * 0.04);
          ctx.stroke();
        } else {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, Math.max(0.6, sz), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 17. 浮动伤害数字
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const ft of game.texts) {
        const prog = U.clamp(ft.t / ft.duration, 0, 1);
        ctx.save();
        ctx.globalAlpha = 1 - prog * prog;
        ctx.font = `900 ${ft.size}px "Consolas", "Microsoft YaHei UI", sans-serif`;
        ctx.fillStyle = 'rgba(0,0,0,0.8)';
        ctx.fillText(ft.text, ft.x + 1.4, ft.y + 1.4);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      // 18. 飞弹自动锁定标框
      if (game.mode === 'playing' && game.lockTargets.length > 0) {
        for (const t of game.lockTargets) {
          ctx.save();
          ctx.translate(t.x, t.y);
          ctx.rotate(time * 2.4);
          ctx.strokeStyle = 'rgba(255, 198, 68, 0.92)';
          ctx.lineWidth = 2.2;
          const s = t.radius + 10 + Math.sin(time * 12) * 2;
          const k = 7;
          ctx.beginPath();
          // 四角战术框
          ctx.moveTo(-s, -s + k); ctx.lineTo(-s, -s); ctx.lineTo(-s + k, -s);
          ctx.moveTo(s - k, -s); ctx.lineTo(s, -s); ctx.lineTo(s, -s + k);
          ctx.moveTo(s, s - k); ctx.lineTo(s, s); ctx.lineTo(s - k, s);
          ctx.moveTo(-s + k, s); ctx.lineTo(-s, s); ctx.lineTo(-s, s - k);
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.restore();

      // 19. 柔和左上角太阳斜光束 + 天气微粒
      this.drawAtmosphereLight(ctx, w, h, game.currentBiome);
      this.drawWeather(ctx, w, h, game.currentBiome, dt, time);

      // 20. 屏幕边缘导引箭头与准星/触控激光瞄准线
      if (game.mode === 'playing' && game.player) {
        this.drawEdgeGuides(ctx, w, h, game);
        if (MG.Touch && MG.Touch.enabled) {
          this.drawTouchLaserSight(ctx, w, h, game);
        } else {
          this.drawReticle(ctx, game);
        }
      }

      // 21. 柔和电影暗角
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.36, w * 0.5, h * 0.5, Math.max(w, h) * 0.74);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(8,11,16,0.38)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    },

    drawAtmosphereLight(ctx, w, h, biome) {
      if (!biome) return;
      const g = ctx.createLinearGradient(0, 0, w * 0.75, h * 0.75);
      if (biome.id === 'frost') {
        g.addColorStop(0, 'rgba(220, 245, 255, 0.08)');
        g.addColorStop(1, 'rgba(20, 40, 65, 0.08)');
      } else if (biome.id === 'volcanic') {
        g.addColorStop(0, 'rgba(255, 130, 65, 0.08)');
        g.addColorStop(1, 'rgba(20, 10, 12, 0.14)');
      } else if (biome.id === 'obsidian') {
        g.addColorStop(0, 'rgba(130, 165, 255, 0.07)');
        g.addColorStop(1, 'rgba(8, 10, 16, 0.18)');
      } else if (biome.id === 'overgrown') {
        g.addColorStop(0, 'rgba(235, 255, 195, 0.09)');
        g.addColorStop(1, 'rgba(14, 28, 18, 0.1)');
      } else {
        g.addColorStop(0, 'rgba(255, 224, 165, 0.1)');
        g.addColorStop(1, 'rgba(32, 22, 14, 0.09)');
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },

    drawBasePad(ctx, time) {
      ctx.save();
      // 外围沙土压痕/AO 光晕
      const ao = ctx.createRadialGradient(0, 0, 108, 0, 0, 162);
      ao.addColorStop(0, 'rgba(0,0,0,0.42)');
      ao.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ao;
      ctx.beginPath();
      ctx.arc(0, 0, 162, 0, Math.PI * 2);
      ctx.fill();

      // 重工八角外沿钢甲底座
      ctx.fillStyle = '#484f57';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const x = Math.cos(a) * 140;
        const y = Math.sin(a) * 140;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#20242a';
      ctx.lineWidth = 4;
      ctx.stroke();

      // 混凝土圆形停机坪（渐变质感）
      const padG = ctx.createRadialGradient(-30, -30, 14, 0, 0, 128);
      padG.addColorStop(0, '#68717a');
      padG.addColorStop(0.7, '#4c535b');
      padG.addColorStop(1, '#363b42');
      ctx.fillStyle = padG;
      ctx.beginPath();
      ctx.arc(0, 0, 126, 0, Math.PI * 2);
      ctx.fill();

      // 钢板分缝十字线
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 82, Math.sin(a) * 82);
        ctx.lineTo(Math.cos(a) * 124, Math.sin(a) * 124);
        ctx.moveTo(-Math.cos(a) * 82, -Math.sin(a) * 82);
        ctx.lineTo(-Math.cos(a) * 124, -Math.sin(a) * 124);
        ctx.stroke();
      }

      // 警示虚线圈
      ctx.strokeStyle = '#e5a93c';
      ctx.lineWidth = 5;
      ctx.setLineDash([20, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, 111, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 内圈升降台钢板
      const inG = ctx.createRadialGradient(-18, -18, 6, 0, 0, 82);
      inG.addColorStop(0, '#444b54');
      inG.addColorStop(1, '#2b3036');
      ctx.fillStyle = inG;
      ctx.beginPath();
      ctx.arc(0, 0, 80, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 磨损 H 标识
      ctx.fillStyle = 'rgba(245, 174, 48, 0.88)';
      ctx.fillRect(-26, -34, 11, 68);
      ctx.fillRect(15, -34, 11, 68);
      ctx.fillRect(-19, -5.5, 38, 11);

      // 四个防爆挡板与绿色呼吸信标
      const blink = 0.52 + Math.sin(time * 4.2) * 0.48;
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 2 + Math.PI / 4);
        ctx.fillStyle = '#252a30';
        ctx.fillRect(121, -14, 12, 28);
        ctx.fillStyle = '#e5a93c';
        ctx.fillRect(88, -3, 18, 6);
        // 发光绿灯
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const lg = ctx.createRadialGradient(125, 0, 1, 125, 0, 16);
        lg.addColorStop(0, `rgba(110, 255, 175, ${blink})`);
        lg.addColorStop(1, 'rgba(88, 214, 141, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(125, 0, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#b9ffd6';
        ctx.beginPath();
        ctx.arc(125, 0, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    },

    drawPoiGround(ctx, poi, time) {
      if (poi.type === 'relay') {
        ctx.save();
        ctx.translate(poi.x, poi.y);
        const col = poi.done ? '88, 214, 141' : '76, 212, 240';
        ctx.strokeStyle = `rgba(${col}, 0.78)`;
        ctx.lineWidth = 3;
        ctx.setLineDash([16, 10]);
        ctx.beginPath();
        ctx.arc(0, 0, poi.radius, time * 0.3, time * 0.3 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = `rgba(${col}, ${poi.done ? 0.08 : 0.06 + Math.sin(time * 3) * 0.025})`;
        ctx.beginPath();
        ctx.arc(0, 0, poi.radius, 0, Math.PI * 2);
        ctx.fill();
        if (!poi.done && poi.progress > 0) {
          ctx.strokeStyle = '#58d68d';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(0, 0, poi.radius - 6, -Math.PI / 2, -Math.PI / 2 + poi.progress * Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      } else if (poi.type === 'boss' && !poi.done) {
        ctx.save();
        ctx.translate(poi.x, poi.y);
        ctx.strokeStyle = `rgba(242, 95, 92, ${0.46 + Math.sin(time * 3.5) * 0.22})`;
        ctx.lineWidth = 4;
        ctx.setLineDash([24, 14]);
        ctx.beginPath();
        ctx.arc(0, 0, 225, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    },

    drawRelayTower(ctx, poi, time) {
      ctx.save();
      ctx.translate(poi.x, poi.y);
      // 投影
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(11, 13, 38, 34, 0.2, 0, Math.PI * 2);
      ctx.fill();
      // 八角钢筋基座
      ctx.fillStyle = '#333b44';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const x = Math.cos(a) * 32;
        const y = Math.sin(a) * 32;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#1b2026';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      // 四条斜向支撑钢臂
      ctx.strokeStyle = '#6c7987';
      ctx.lineWidth = 4;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
        ctx.lineTo(Math.cos(a) * 30, Math.sin(a) * 30);
        ctx.stroke();
      }
      // 中环霓虹状态圈
      ctx.strokeStyle = poi.done ? '#58d68d' : '#4cd4f0';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.stroke();
      // 双抛物面雷达旋转臂
      ctx.save();
      ctx.rotate(time * (poi.done ? 2.6 : 0.95));
      ctx.fillStyle = '#cfd8e3';
      ctx.fillRect(-38, -4, 76, 8);
      ctx.fillStyle = '#53606e';
      ctx.fillRect(-38, -4, 14, 8);
      ctx.fillRect(24, -4, 14, 8);
      // 两端弧形雷达盘
      ctx.strokeStyle = poi.done ? '#58d68d' : '#4cd4f0';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(33, 0, 10, -1.1, 1.1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-33, 0, 10, Math.PI - 1.1, Math.PI + 1.1);
      ctx.stroke();
      ctx.restore();
      // 发光能源核心
      const pulse = 0.72 + Math.sin(time * 5.2) * 0.28;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const cg = ctx.createRadialGradient(0, 0, 2, 0, 0, 24 * pulse);
      cg.addColorStop(0, poi.done ? 'rgba(130,255,180,0.95)' : 'rgba(120,235,255,0.95)');
      cg.addColorStop(1, 'rgba(76,212,240,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, 24 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },

    drawRockShadow(ctx, r) {
      ctx.save();
      // 接地深色 AO
      ctx.translate(r.x + 2, r.y + 3);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      r.verts.forEach((v, i) => (i === 0 ? ctx.moveTo(v.x * 1.09, v.y * 1.09) : ctx.lineTo(v.x * 1.09, v.y * 1.09)));
      ctx.closePath();
      ctx.fill();
      // 斜向太阳投影
      ctx.translate(12, 14);
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      r.verts.forEach((v, i) => (i === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    },

    // 分面定向受光台地岩石（左上阳光面亮，右下背阴面深暗，告别扁平多边形！）
    drawRock(ctx, r, biome) {
      ctx.save();
      ctx.translate(r.x, r.y);
      const topScale = 0.72;
      const ox = -4.5;
      const oy = -5.5;
      const sunX = -0.7;
      const sunY = -0.7;
      const n = r.verts.length;

      // 逐面绘制倾斜岩壁并按法线计算光照
      for (let i = 0; i < n; i++) {
        const v1 = r.verts[i];
        const v2 = r.verts[(i + 1) % n];
        const t1x = v1.x * topScale + ox;
        const t1y = v1.y * topScale + oy;
        const t2x = v2.x * topScale + ox;
        const t2y = v2.y * topScale + oy;

        const ex = v2.x - v1.x;
        const ey = v2.y - v1.y;
        const elen = Math.hypot(ex, ey) || 1;
        // 外法线
        const nx = ey / elen;
        const ny = -ex / elen;
        const ndl = nx * sunX + ny * sunY; // [-1, 1]

        ctx.fillStyle = ndl > 0.25 ? biome.rockMid || biome.rockTop : ndl > -0.2 ? biome.rockBase : '#252220';
        ctx.beginPath();
        ctx.moveTo(v1.x, v1.y);
        ctx.lineTo(v2.x, v2.y);
        ctx.lineTo(t2x, t2y);
        ctx.lineTo(t1x, t1y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.28)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // 顶部平台（左上受光线性渐变）
      const tg = ctx.createLinearGradient(-r.r, -r.r, r.r, r.r);
      tg.addColorStop(0, biome.rockRim);
      tg.addColorStop(0.45, biome.rockTop);
      tg.addColorStop(1, biome.rockBase);
      ctx.fillStyle = tg;
      ctx.beginPath();
      r.verts.forEach((v, i) => {
        const tx = v.x * topScale + ox;
        const ty = v.y * topScale + oy;
        if (i === 0) ctx.moveTo(tx, ty); else ctx.lineTo(tx, ty);
      });
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.26)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // 岩石顶面裂纹细节
      ctx.strokeStyle = 'rgba(0,0,0,0.3)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(ox - r.r * 0.24, oy - r.r * 0.12);
      ctx.lineTo(ox + r.r * 0.08, oy + r.r * 0.05);
      ctx.lineTo(ox + r.r * 0.3, oy - r.r * 0.08);
      ctx.stroke();

      // 外圈底边深描边（稳固接地感）
      ctx.strokeStyle = 'rgba(12, 10, 10, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      r.verts.forEach((v, i) => (i === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    },

    drawPropShadow(ctx, pr) {
      ctx.save();
      ctx.translate(pr.x + 6, pr.y + 8);
      ctx.rotate(pr.angle || 0);
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      if (pr.kind === 'crate' || pr.kind === 'barricade') {
        ctx.fillRect(-pr.w * 0.5, -pr.h * 0.5, pr.w, pr.h);
      } else if (pr.kind === 'wreck') {
        ctx.beginPath();
        ctx.roundRect(-24, -18, 48, 36, 7);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, pr.r * 1.05, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },

    drawProp(ctx, pr, time) {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(pr.angle || 0);

      if (pr.kind === 'barrel') {
        const bg = ctx.createRadialGradient(-4, -4, 2, 0, 0, pr.r);
        bg.addColorStop(0, pr.hitFlash > 0 ? '#fff' : '#e74c3c');
        bg.addColorStop(0.65, pr.hitFlash > 0 ? '#fff' : '#a93226');
        bg.addColorStop(1, '#581a14');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(0, 0, pr.r, 0, Math.PI * 2);
        ctx.fill();
        // 金属滚边环与危险黄条
        ctx.strokeStyle = '#ffcb57';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, pr.r - 2.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#1b1d20';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, pr.r, 0, Math.PI * 2);
        ctx.stroke();
        // 顶盖阀门与高光
        ctx.fillStyle = '#2d333b';
        ctx.beginPath(); ctx.arc(4, 2, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath(); ctx.arc(-4.5, -4.5, 3, 0, Math.PI * 2); ctx.fill();
      } else if (pr.kind === 'cryo') {
        const cg = ctx.createRadialGradient(-3, -3, 2, 0, 0, pr.r);
        cg.addColorStop(0, pr.hitFlash > 0 ? '#fff' : '#85ecff');
        cg.addColorStop(0.6, pr.hitFlash > 0 ? '#fff' : '#2684b5');
        cg.addColorStop(1, '#123e57');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, 0, pr.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#c8f8ff';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        // 冰晶十字标记
        ctx.fillStyle = '#e6fdff';
        ctx.fillRect(-5.5, -1.6, 11, 3.2);
        ctx.fillRect(-1.6, -5.5, 3.2, 11);
      } else if (pr.kind === 'crate') {
        // 军用瓦楞钢集装箱
        const g = ctx.createLinearGradient(-pr.w * 0.5, -pr.h * 0.5, pr.w * 0.5, pr.h * 0.5);
        g.addColorStop(0, pr.hitFlash > 0 ? '#fff' : '#7b93a8');
        g.addColorStop(0.4, pr.hitFlash > 0 ? '#fff' : pr.tint || '#4c6a80');
        g.addColorStop(1, '#263038');
        ctx.fillStyle = g;
        ctx.fillRect(-pr.w * 0.5, -pr.h * 0.5, pr.w, pr.h);
        // 瓦楞加强筋
        for (let x = -pr.w * 0.36; x <= pr.w * 0.36; x += 8) {
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          ctx.fillRect(x - 1, -pr.h * 0.44, 2, pr.h * 0.88);
          ctx.fillStyle = 'rgba(0,0,0,0.22)';
          ctx.fillRect(x + 1, -pr.h * 0.44, 2, pr.h * 0.88);
        }
        // 四角吊装铸铁角件
        ctx.fillStyle = '#2b3036';
        const cw = 6;
        ctx.fillRect(-pr.w * 0.5, -pr.h * 0.5, cw, cw);
        ctx.fillRect(pr.w * 0.5 - cw, -pr.h * 0.5, cw, cw);
        ctx.fillRect(-pr.w * 0.5, pr.h * 0.5 - cw, cw, cw);
        ctx.fillRect(pr.w * 0.5 - cw, pr.h * 0.5 - cw, cw, cw);
        // 工业橙条标识
        ctx.fillStyle = 'rgba(245, 166, 35, 0.8)';
        ctx.fillRect(-6, -pr.h * 0.5 + 2, 12, 3);
        ctx.strokeStyle = 'rgba(0,0,0,0.68)';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(-pr.w * 0.5, -pr.h * 0.5, pr.w, pr.h);
      } else if (pr.kind === 'barricade') {
        const g = ctx.createLinearGradient(0, -pr.h * 0.5, 0, pr.h * 0.5);
        g.addColorStop(0, pr.hitFlash > 0 ? '#fff' : '#858d94');
        g.addColorStop(0.5, pr.hitFlash > 0 ? '#fff' : '#585f66');
        g.addColorStop(1, '#32363b');
        ctx.fillStyle = g;
        ctx.fillRect(-pr.w * 0.5, -pr.h * 0.5, pr.w, pr.h);
        // 黄黑斜纹警示带
        ctx.fillStyle = '#f5a623';
        for (let x = -14; x <= 14; x += 14) {
          ctx.fillRect(x - 3.5, -pr.h * 0.5, 7, pr.h);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(-pr.w * 0.5, -pr.h * 0.5, pr.w, 3);
        ctx.strokeStyle = '#14171a';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(-pr.w * 0.5, -pr.h * 0.5, pr.w, pr.h);
      } else if (pr.kind === 'supply_pod') {
        const pulse = 0.65 + Math.sin(time * 5.2) * 0.35;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const sg = ctx.createRadialGradient(0, 0, 6, 0, 0, pr.r + 18);
        sg.addColorStop(0, `rgba(88, 214, 141, ${pulse * 0.5})`);
        sg.addColorStop(1, 'rgba(88, 214, 141, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.arc(0, 0, pr.r + 18, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        // 展开着陆瓣片
        ctx.fillStyle = '#2d3733';
        for (let i = 0; i < 4; i++) {
          ctx.save();
          ctx.rotate((i * Math.PI) / 2 + Math.PI / 4);
          ctx.fillRect(10, -5, 16, 10);
          ctx.restore();
        }
        ctx.fillStyle = pr.hitFlash > 0 ? '#fff' : '#3a4a44';
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const x = Math.cos(a) * pr.r;
          const y = Math.sin(a) * pr.r;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#58d68d';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.fillStyle = '#c8ffe0';
        ctx.fillRect(-8, -3, 16, 6);
        ctx.fillRect(-3, -8, 6, 16);
      } else if (pr.kind === 'wreck') {
        // 坠毁机甲残骸与断折炮管
        ctx.fillStyle = '#2a2e33';
        ctx.fillRect(14, -14, 18, 8);
        ctx.fillRect(-26, 8, 16, 8);
        const wg = ctx.createLinearGradient(-22, -16, 22, 16);
        wg.addColorStop(0, pr.hitFlash > 0 ? '#fff' : '#636b73');
        wg.addColorStop(1, '#26292e');
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.roundRect(-22, -17, 44, 34, 7);
        ctx.fill();
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2;
        ctx.stroke();
        // 裂纹与闪烁求救信标
        const blink = 0.45 + Math.sin(time * 7) * 0.55;
        ctx.fillStyle = `rgba(255, 209, 102, ${blink})`;
        ctx.beginPath(); ctx.arc(0, 0, 7.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff9d6';
        ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      if (pr.hp < pr.maxHp) {
        const ratio = Math.max(0, pr.hp / pr.maxHp);
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(pr.x - 16, pr.y - pr.r - 11, 32, 4);
        ctx.fillStyle = pr.kind === 'supply_pod' ? '#58d68d' : '#f5a623';
        ctx.fillRect(pr.x - 16, pr.y - pr.r - 11, 32 * ratio, 4);
      }
    },

    drawPickup(ctx, p, time) {
      const bob = Math.sin(time * 5 + p.bob) * 2.4;
      ctx.save();
      ctx.translate(p.x, p.y + bob);
      if (p.kind === 'scrap') {
        // 土豆兄弟式醒目荧光翠绿材料晶石（粗黑描边，极易辨认）
        ctx.fillStyle = 'rgba(72, 245, 130, 0.28)';
        ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
        ctx.rotate(Math.sin(time * 2.5 + p.bob) * 0.25);
        ctx.fillStyle = '#47f08a';
        ctx.strokeStyle = '#111618';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, -8.5); ctx.lineTo(7, -1.5); ctx.lineTo(4.5, 7.5); ctx.lineTo(-4.5, 7.5); ctx.lineTo(-7, -1.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#d9ffe6';
        ctx.beginPath(); ctx.arc(-2, -2.5, 2.2, 0, Math.PI * 2); ctx.fill();
      } else if (p.kind === 'repair') {
        ctx.fillStyle = 'rgba(88, 214, 141, 0.32)';
        ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#58e396';
        ctx.strokeStyle = '#111618';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.fillRect(-5.5, -2, 11, 4);
        ctx.fillRect(-2, -5.5, 4, 11);
      } else if (p.kind === 'core') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const cg = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
        cg.addColorStop(0, 'rgba(255, 224, 118, 0.95)');
        cg.addColorStop(1, 'rgba(255, 190, 50, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.rotate(time * 2.4);
        ctx.fillStyle = '#ffd166';
        ctx.strokeStyle = '#111618';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, -12); ctx.lineTo(11, 0); ctx.lineTo(0, 12); ctx.lineTo(-11, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    },

    // =========================================================================
    // 核心高精机甲模型（游戏本体与选甲机库预览共用，细节拉满！）
    // =========================================================================
    drawMechaModel(ctx, ch, opts) {
      const r = opts.radius || 21;
      const legAngle = opts.legAngle || 0;
      const torsoAngle = opts.torsoAngle || 0;
      const walkPhase = opts.walkPhase || 0;
      const recoilL = opts.recoilL || 0;
      const recoilR = opts.recoilR || 0;
      const heatRatio = opts.heatRatio || 0;
      const overheated = !!opts.overheated;
      const hitFlash = !!opts.hitFlash;
      const time = opts.time || 0;
      const thrusterLen = opts.thrusterLen || 0;
      const barrelSpin = opts.barrelSpin || 0;

      // 1. 腿部/底盘（液压关节 + 履爪防滑足）
      ctx.save();
      ctx.rotate(legAngle);
      const stride = Math.sin(walkPhase) * (ch.id === 'bastion' ? 8 : 10);
      const footL = ch.id === 'bastion' ? 24 : ch.id === 'strider' ? 20 : 20;
      const footW = ch.id === 'bastion' ? 14 : ch.id === 'strider' ? 10 : 11;

      const drawLeg = (side, off) => {
        const y = side * r * 0.88;
        ctx.save();
        ctx.translate(off, y);
        // 脚趾装甲抓地爪
        ctx.fillStyle = '#1e2329';
        ctx.fillRect(footL * 0.3, -footW * 0.45, 5, footW * 0.9);
        // 脚掌主体
        const fg = ctx.createLinearGradient(-footL * 0.5, -footW * 0.5, footL * 0.5, footW * 0.5);
        fg.addColorStop(0, '#4f5863');
        fg.addColorStop(1, '#23282e');
        ctx.fillStyle = fg;
        ctx.strokeStyle = '#101317';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-footL * 0.5, -footW * 0.5, footL, footW, 3);
        ctx.fill();
        ctx.stroke();
        // 踝关节高光条
        ctx.fillStyle = ch.colorDark;
        ctx.fillRect(-4, -footW * 0.35, 8, footW * 0.7);
        ctx.fillStyle = '#9aa8b8';
        ctx.fillRect(-1.5, -2, 3, 4);
        ctx.restore();
      };
      drawLeg(-1, stride);
      drawLeg(1, -stride);

      // 胯部液压横梁与连接杆
      ctx.fillStyle = '#252a30';
      ctx.fillRect(-8, -r * 0.78, 16, r * 1.56);
      ctx.fillStyle = ch.colorDark;
      ctx.fillRect(-5, -r * 0.58, 10, r * 1.16);
      ctx.restore();

      // 2. 上半身炮塔与武器挂载
      ctx.save();
      ctx.rotate(torsoAngle);

      // 双喷射推进尾焰
      if (thrusterLen > 0) {
        const fl = thrusterLen + Math.sin(time * 38) * 4;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const drawJet = (jy) => {
          const jg = ctx.createLinearGradient(-18, jy, -18 - fl, jy);
          jg.addColorStop(0, '#ffffff');
          jg.addColorStop(0.28, opts.overdrive ? '#ffaa44' : ch.glow);
          jg.addColorStop(1, 'rgba(76,212,240,0)');
          ctx.fillStyle = jg;
          ctx.beginPath();
          ctx.moveTo(-17, jy - 5.5);
          ctx.lineTo(-17 - fl, jy);
          ctx.lineTo(-17, jy + 5.5);
          ctx.closePath();
          ctx.fill();
        };
        drawJet(-8);
        drawJet(8);
        ctx.restore();
      }

      // 武器臂（依机体做出完全不同的武器轮廓！）
      const heatAlpha = heatRatio > 0.5 ? (heatRatio - 0.5) * 1.8 : 0;
      const drawArmWeapon = (side, rec) => {
        ctx.save();
        ctx.translate(-rec, side * (r * 0.96));
        const sgn = side;

        // 武器挂架护甲
        ctx.fillStyle = '#2b3138';
        ctx.strokeStyle = '#111418';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(-14, -7.5, 22, 15, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = ch.colorDark;
        ctx.fillRect(-10, -5, 13, 10);

        if (ch.id === 'vanguard') {
          if (sgn === -1) {
            // 左臂：4管转管加特林机炮
            ctx.fillStyle = '#3a424c';
            ctx.fillRect(6, -5.5, 27, 11);
            ctx.fillStyle = '#6c7785';
            const off = Math.sin(barrelSpin) * 1.5;
            ctx.fillRect(6, -4 + off * 0.4, 29, 2.2);
            ctx.fillRect(6, -1, 29, 2.2);
            ctx.fillRect(6, 2 - off * 0.4, 29, 2.2);
            // 散热箍圈
            ctx.fillStyle = '#1a1f24';
            ctx.fillRect(14, -6, 3.5, 12);
            ctx.fillRect(25, -6, 3.5, 12);
          } else {
            // 右臂：重型自动炮带穿孔隔热罩
            ctx.fillStyle = '#3b434d';
            ctx.fillRect(6, -4.5, 26, 9);
            ctx.fillStyle = '#1d2126';
            for (let x = 10; x < 24; x += 5) ctx.fillRect(x, -2.5, 3, 5);
            ctx.fillStyle = '#8d99a6';
            ctx.fillRect(28, -5.2, 6, 10.4);
          }
        } else if (ch.id === 'bastion') {
          // 双臂：重型攻城高爆炮 + 大型制退器
          ctx.fillStyle = '#323840';
          ctx.fillRect(5, -6.5, 26, 13);
          ctx.fillStyle = '#5c6670';
          ctx.fillRect(8, -5, 18, 4);
          ctx.fillStyle = '#1c2026';
          ctx.fillRect(26, -7.8, 8, 15.6);
          ctx.fillStyle = '#d98a3b';
          ctx.fillRect(22, -6.5, 3, 13);
        } else {
          // 游骑：前掠式磁轨脉冲光矛
          ctx.fillStyle = '#324154';
          ctx.fillRect(6, -3.5, 32, 7);
          ctx.fillStyle = '#6bf0ff';
          ctx.fillRect(12, -1.2, 24, 2.4);
          ctx.fillStyle = '#eef6ff';
          ctx.fillRect(18, -5.5, 12, 2);
          ctx.fillRect(18, 3.5, 12, 2);
        }

        if (heatAlpha > 0.05) {
          ctx.fillStyle = `rgba(255, 86, 30, ${heatAlpha})`;
          ctx.fillRect(8, -4.5, 22, 9);
        }
        ctx.restore();
      };
      drawArmWeapon(-1, recoilL);
      drawArmWeapon(1, recoilR);

      // 后背双推进喷口钟罩
      ctx.fillStyle = '#20242a';
      ctx.strokeStyle = '#0e1013';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-23, -12, 9, 8);
      ctx.strokeRect(-23, -12, 9, 8);
      ctx.fillRect(-23, 4, 9, 8);
      ctx.strokeRect(-23, 4, 9, 8);
      ctx.fillStyle = opts.overdrive ? '#ffaa44' : ch.glow;
      ctx.fillRect(-23.5, -10, 2.2, 4);
      ctx.fillRect(-23.5, 6, 2.2, 4);

      // 主躯干装甲壳（金属立体渐变 + 装甲缝隙 + 铆钉 + 编号条纹）
      const bodyGrad = ctx.createLinearGradient(-20, -20, 20, 20);
      if (hitFlash) {
        bodyGrad.addColorStop(0, '#ffffff');
        bodyGrad.addColorStop(1, '#e8eef5');
      } else if (ch.id === 'vanguard') {
        bodyGrad.addColorStop(0, '#f0c869');
        bodyGrad.addColorStop(0.5, ch.color);
        bodyGrad.addColorStop(1, ch.colorDark);
      } else if (ch.id === 'bastion') {
        bodyGrad.addColorStop(0, '#e8955c');
        bodyGrad.addColorStop(0.45, ch.color);
        bodyGrad.addColorStop(1, '#472515');
      } else {
        bodyGrad.addColorStop(0, '#9ac2ff');
        bodyGrad.addColorStop(0.45, ch.color);
        bodyGrad.addColorStop(1, '#1c2f4d');
      }

      ctx.strokeStyle = '#121519';
      ctx.lineWidth = 2.2;

      if (ch.id === 'bastion') {
        // 堡垒宽肩重甲 + 反应装甲块 (ERA)
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.moveTo(20, -14);
        ctx.lineTo(22, 0);
        ctx.lineTo(20, 14);
        ctx.lineTo(10, 23);
        ctx.lineTo(-18, 22);
        ctx.lineTo(-22, 10);
        ctx.lineTo(-22, -10);
        ctx.lineTo(-18, -22);
        ctx.lineTo(10, -23);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 肩部反应装甲砖与警示条
        ctx.fillStyle = '#3a414a';
        ctx.fillRect(-14, -22, 10, 8);
        ctx.fillRect(-2, -22, 10, 8);
        ctx.fillRect(-14, 14, 10, 8);
        ctx.fillRect(-2, 14, 10, 8);
        ctx.strokeStyle = 'rgba(0,0,0,0.55)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-14, -22, 10, 8);
        ctx.strokeRect(-2, -22, 10, 8);
        ctx.strokeRect(-14, 14, 10, 8);
        ctx.strokeRect(-2, 14, 10, 8);

        // 背部散热烟囱格栅
        ctx.fillStyle = '#1c2026';
        ctx.fillRect(-19, -9, 10, 18);
        ctx.fillStyle = '#ff9642';
        ctx.fillRect(-17, -6, 6, 3);
        ctx.fillRect(-17, 3, 6, 3);
      } else if (ch.id === 'strider') {
        // 游骑后掠翼高速侦察构型
        ctx.fillStyle = '#24344d';
        ctx.beginPath();
        ctx.moveTo(4, -14); ctx.lineTo(-20, -24); ctx.lineTo(-24, -16); ctx.lineTo(-10, -6);
        ctx.moveTo(4, 14); ctx.lineTo(-20, 24); ctx.lineTo(-24, 16); ctx.lineTo(-10, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.moveTo(26, 0);
        ctx.lineTo(10, -13);
        ctx.lineTo(-15, -14);
        ctx.lineTo(-20, -6);
        ctx.lineTo(-14, 0);
        ctx.lineTo(-20, 6);
        ctx.lineTo(-15, 14);
        ctx.lineTo(10, 13);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 机翼发光导流条
        ctx.strokeStyle = ch.glow;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -12); ctx.lineTo(-16, -20);
        ctx.moveTo(0, 12); ctx.lineTo(-16, 20);
        ctx.stroke();
      } else {
        // 先锋型均衡突击六边斜甲
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.moveTo(21, -9);
        ctx.lineTo(21, 9);
        ctx.lineTo(8, 20);
        ctx.lineTo(-14, 19);
        ctx.lineTo(-21, 10);
        ctx.lineTo(-21, -10);
        ctx.lineTo(-14, -19);
        ctx.lineTo(8, -20);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 肩部白色战术识别斜条
        ctx.fillStyle = 'rgba(240, 245, 250, 0.85)';
        ctx.fillRect(-3, -18, 6, 6);
        ctx.fillRect(-3, 12, 6, 6);

        // 左肩 6 管追踪飞弹发射巢（红弹头细节！）
        ctx.fillStyle = '#2c333b';
        ctx.strokeStyle = '#121518';
        ctx.lineWidth = 1.4;
        ctx.fillRect(-16, -18, 12, 11);
        ctx.strokeRect(-16, -18, 12, 11);
        ctx.fillStyle = '#ff5a45';
        for (let my = -16; my <= -10; my += 3) {
          ctx.beginPath();
          ctx.arc(-8, my, 1.3, 0, Math.PI * 2);
          ctx.arc(-12, my, 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 装甲分缝线与顶部金属高光条
      ctx.strokeStyle = 'rgba(0,0,0,0.42)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-12, -10); ctx.lineTo(6, -10);
      ctx.moveTo(-12, 10); ctx.lineTo(6, 10);
      ctx.stroke();

      // 铆钉点
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(-15, -13, 1.6, 1.6);
      ctx.fillRect(-15, 11.4, 1.6, 1.6);
      ctx.fillRect(12, -11, 1.6, 1.6);
      ctx.fillRect(12, 9.4, 1.6, 1.6);

      // 驾驶舱防弹护目镜（双层发光 + 玻璃斜向高光）
      ctx.fillStyle = '#171b20';
      ctx.beginPath();
      ctx.moveTo(15, -8); ctx.lineTo(20, 0); ctx.lineTo(15, 8); ctx.lineTo(4, 7); ctx.lineTo(4, -7);
      ctx.closePath();
      ctx.fill();

      const visorCol = overheated ? '#ff4d2e' : ch.glow;
      const vg = ctx.createLinearGradient(5, -6, 18, 6);
      vg.addColorStop(0, '#ffffff');
      vg.addColorStop(0.32, visorCol);
      vg.addColorStop(1, overheated ? '#8a1508' : '#12536b');
      ctx.fillStyle = vg;
      ctx.beginPath();
      ctx.moveTo(14.5, -6); ctx.lineTo(18.5, 0); ctx.lineTo(14.5, 6); ctx.lineTo(6.5, 5); ctx.lineTo(6.5, -5);
      ctx.closePath();
      ctx.fill();
      // 玻璃反光条
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.moveTo(9, -4); ctx.lineTo(13, -4); ctx.lineTo(10, 1); ctx.lineTo(7, 1);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    },

    // 选甲页面实时全息旋转机库预览（自适应容器比例，零拉伸且高清锐利）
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
      const cx = w * 0.5;
      const cy = h * 0.52;
      const minDim = Math.min(w, h);

      ctx.clearRect(0, 0, w, h);

      // 机库背景聚光灯
      const bg = ctx.createRadialGradient(cx, cy, 6, cx, cy, Math.max(w, h) * 0.65);
      bg.addColorStop(0, selected ? 'rgba(245, 166, 35, 0.25)' : 'rgba(76, 212, 240, 0.14)');
      bg.addColorStop(0.55, 'rgba(18, 24, 32, 0.94)');
      bg.addColorStop(1, 'rgba(10, 13, 18, 1)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 精细机库网格背景
      ctx.strokeStyle = 'rgba(160, 200, 230, 0.08)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 20) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      for (let y = 0; y < h; y += 20) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }

      // 全息旋转升降转盘
      ctx.save();
      ctx.translate(cx, cy);
      const ringR = minDim * 0.42;
      ctx.strokeStyle = selected ? 'rgba(245, 166, 35, 0.78)' : 'rgba(76, 212, 240, 0.5)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, time * 0.7, time * 0.7 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, ringR * 0.78, 0, Math.PI * 2);
      ctx.stroke();

      // 地面柔阴影
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(5, 7, ringR * 0.68, ringR * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();

      // 实时渲染等比高精机甲 + 初始双浮游武器预览
      const baseScale = minDim / 84;
      const scale = baseScale * (ch.id === 'bastion' ? 0.96 : 1.0);
      ctx.scale(scale, scale);
      const breathe = Math.sin(time * 2.4) * 0.25;
      const bodyRot = -0.3 + Math.sin(time * 0.9) * 0.42;
      this.drawMechaModel(ctx, ch, {
        radius: ch.id === 'bastion' ? 24 : ch.id === 'strider' ? 19 : 21,
        legAngle: bodyRot * 0.5,
        torsoAngle: bodyRot + Math.sin(time * 1.45) * 0.26,
        walkPhase: breathe,
        thrusterLen: selected ? 14 : 6,
        barrelSpin: time * (selected ? 10 : 3),
        time,
        overdrive: selected && ch.id === 'vanguard',
      });
      if (ch.startWeapons) {
        const previewWs = ch.startWeapons.map((id) => ({ id, tier: selected ? 1 : 0, angle: bodyRot + 0.15, recoil: 0, spin: time * 8 }));
        this.drawOrbitWeapons(ctx, previewWs, 41, time, true);
      }
      ctx.restore();

      // 四角战术框装饰
      ctx.strokeStyle = selected ? '#f5a623' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.8;
      const m = 6;
      const l = 9;
      ctx.beginPath();
      ctx.moveTo(m, m + l); ctx.lineTo(m, m); ctx.lineTo(m + l, m);
      ctx.moveTo(w - m - l, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + l);
      ctx.moveTo(w - m, h - m - l); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m - l, h - m);
      ctx.moveTo(m + l, h - m); ctx.lineTo(m, h - m); ctx.lineTo(m, h - m - l);
      ctx.stroke();
    },

    // 土豆兄弟标志性：围绕机体浮游旋转的最多 6 把独立武装挂点！
    drawOrbitWeapons(ctx, weapons, orbitR, time, isPreview = false) {
      if (!weapons || weapons.length === 0) return;
      const count = weapons.length;
      for (let i = 0; i < count; i++) {
        const w = weapons[i];
        const def = C.WEAPONS[w.id];
        if (!def) continue;
        const slotAng = -Math.PI * 0.5 + (i / count) * Math.PI * 2 + (isPreview ? time * 0.7 : Math.sin(time * 1.2 + i) * 0.08);
        const wx = Math.cos(slotAng) * orbitR;
        const wy = Math.sin(slotAng) * orbitR;
        const tierCol = C.TIER_COLORS[w.tier] || C.TIER_COLORS[0];

        ctx.save();
        ctx.translate(wx, wy);

        // 品阶光晕底圈（白/蓝/紫/金一眼分清！）
        if (w.tier > 0) {
          ctx.fillStyle = tierCol;
          ctx.globalAlpha = 0.26;
          ctx.beginPath(); ctx.arc(0, 0, 12 + w.tier * 1.5, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
        }

        // 浮游挂点接地微影
        if (!isPreview) {
          ctx.fillStyle = 'rgba(0,0,0,0.3)';
          ctx.beginPath(); ctx.ellipse(4, 10, 9, 5, 0, 0, Math.PI * 2); ctx.fill();
        }

        ctx.rotate(w.angle);
        ctx.translate(-(w.recoil || 0), 0);
        const scale = 1 + w.tier * 0.08;
        ctx.scale(scale, scale);
        ctx.strokeStyle = '#111418';
        ctx.lineWidth = 2.4;

        if (w.id === 'saw') {
          // 旋风电锯圆盘
          ctx.save();
          ctx.rotate(time * 16 + i);
          ctx.fillStyle = '#c8f065';
          ctx.beginPath();
          for (let t = 0; t < 8; t++) {
            const a = (t / 8) * Math.PI * 2;
            const r1 = 11.5;
            const r2 = 6.8;
            ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
            ctx.lineTo(Math.cos(a + 0.38) * r2, Math.sin(a + 0.38) * r2);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#2d333b';
          ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        } else if (w.id === 'missile') {
          ctx.fillStyle = '#3b434d';
          ctx.beginPath(); ctx.roundRect(-8, -7, 15, 14, 3); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ff6b42';
          ctx.beginPath(); ctx.arc(3, -3, 2.5, 0, Math.PI * 2); ctx.arc(3, 3, 2.5, 0, Math.PI * 2); ctx.fill();
        } else if (w.id === 'mortar') {
          ctx.fillStyle = '#48505a';
          ctx.beginPath(); ctx.roundRect(-7, -6.5, 17, 13, 3); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ff9248';
          ctx.fillRect(6, -5, 5, 10);
          ctx.strokeRect(6, -5, 5, 10);
        } else if (w.id === 'tesla') {
          ctx.fillStyle = '#4a3d7a';
          ctx.beginPath(); ctx.arc(-1, 0, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#b3a0ff';
          ctx.beginPath(); ctx.arc(5, 0, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        } else if (w.id === 'railgun') {
          ctx.fillStyle = '#2f3d4f';
          ctx.fillRect(-7, -3.5, 24, 7); ctx.strokeRect(-7, -3.5, 24, 7);
          ctx.fillStyle = '#7bf6ff';
          ctx.fillRect(0, -1.4, 16, 2.8);
        } else if (w.id === 'flak') {
          ctx.fillStyle = '#45403d';
          ctx.beginPath(); ctx.roundRect(-7, -6, 17, 12, 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffae52';
          ctx.fillRect(8, -5, 5, 10);
          ctx.strokeRect(8, -5, 5, 10);
        } else if (w.id === 'pulse') {
          ctx.fillStyle = '#33485c';
          ctx.beginPath(); ctx.roundRect(-6, -4.5, 18, 9, 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#6bf0ff';
          ctx.fillRect(6, -2.5, 7, 5);
        } else {
          // autocannon
          ctx.fillStyle = '#434b54';
          ctx.fillRect(-7, -4.5, 19, 9); ctx.strokeRect(-7, -4.5, 19, 9);
          ctx.fillStyle = tierCol;
          ctx.fillRect(-3, -2, 6, 4);
        }

        // 品阶徽记点
        ctx.fillStyle = tierCol;
        ctx.beginPath(); ctx.arc(-5, 0, 2.1, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    },

    drawPlayer(ctx, p, time) {
      const ch = p.chassis;
      const heatRatio = U.clamp(p.heat / p.heatCap, 0, 1);
      const moving = Math.hypot(p.vx, p.vy) > 25;
      const thrusterLen = p.dashTimer > 0 ? 36 : p.overdriveTimer > 0 ? 22 : moving ? 12 : 0;

      ctx.save();
      ctx.translate(p.x, p.y);
      // 弹性挤压动画（土豆兄弟式 Q 弹打击反馈！）
      const sq = p.squash || 1;
      ctx.scale(sq, 2 - sq);

      this.drawMechaModel(ctx, ch, {
        radius: p.radius,
        legAngle: p.legAngle,
        torsoAngle: p.torsoAngle,
        walkPhase: p.walkPhase,
        recoilL: p.recoilL,
        recoilR: p.recoilR,
        heatRatio,
        overheated: p.overheated,
        hitFlash: p.hitFlash > 0,
        time,
        thrusterLen,
        overdrive: p.overdriveTimer > 0,
        barrelSpin: time * (p.muzzleFlash > 0 ? 35 : 4),
      });

      // 绘制围绕机甲独立索敌开火的最多 6 把浮游挂点武装
      ctx.scale(1 / sq, 1 / (2 - sq));
      this.drawOrbitWeapons(ctx, p.weapons, p.radius + 26, time, false);

      // 枪口爆裂辉光与动态地面照明
      if (p.muzzleFlash > 0) {
        ctx.save();
        ctx.rotate(p.torsoAngle);
        const my = p.barrelSide === 0 ? -p.radius * 0.96 : p.radius * 0.96;
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(33, my);
        const rad = 14 + p.muzzleFlash * 200;
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rad);
        g.addColorStop(0, '#fffce6');
        g.addColorStop(0.42, ch.primary.color);
        g.addColorStop(1, 'rgba(255,140,40,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 主动护盾穹顶（Aegis）
      if (p.aegisTimer > 0) {
        ctx.save();
        ctx.strokeStyle = '#ffcb57';
        ctx.fillStyle = `rgba(255, 200, 75, ${0.15 + Math.sin(time * 12) * 0.04})`;
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 23, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (p.shield > 0 && p.shieldDelay > 2.3) {
        ctx.strokeStyle = 'rgba(76, 212, 240, 0.58)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 11, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 脚下热量弧形环
      if (heatRatio > 0.42) {
        ctx.strokeStyle = p.overheated ? '#ff4e32' : heatRatio > 0.7 ? '#ffad33' : '#ffd166';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 16, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * heatRatio);
        ctx.stroke();
      }
      ctx.restore();
    },

    drawEnemyTelegraph(ctx, e) {
      if (e.type === 'lancer' && e.aimTimer > 0) {
        const len = e.aimDist || 760;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 68, 92, ${0.38 + (1 - e.aimTimer / 1.05) * 0.6})`;
        ctx.lineWidth = 1.6 + (1 - e.aimTimer / 1.05) * 2.2;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.aimAngle) * len, e.y + Math.sin(e.aimAngle) * len);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#ff4d6d';
        ctx.beginPath();
        ctx.arc(e.x + Math.cos(e.aimAngle) * len, e.y + Math.sin(e.aimAngle) * len, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (e.type === 'boss' && e.sweepWindup > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 70, 88, 0.68)';
        ctx.lineWidth = 3.2;
        ctx.setLineDash([14, 10]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.sweepAngle) * 780, e.y + Math.sin(e.sweepAngle) * 780);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    },

    drawEnemy(ctx, e, time) {
      ctx.save();
      ctx.translate(e.x, e.y);
      const col = e.hitFlash > 0 ? '#ffffff' : e.stunTimer > 0 ? '#74b9ff' : e.slowTimer > 0 ? '#81ecec' : e.color;

      if (e.type === 'drone') {
        ctx.rotate(e.angle);
        // 推进尾光
        ctx.fillStyle = 'rgba(255, 110, 90, 0.6)';
        ctx.beginPath();
        ctx.moveTo(-10, -4); ctx.lineTo(-19 - Math.random() * 5, 0); ctx.lineTo(-10, 4);
        ctx.fill();
        const dg = ctx.createLinearGradient(-12, -13, 16, 13);
        dg.addColorStop(0, '#ff8e88');
        dg.addColorStop(0.5, col);
        dg.addColorStop(1, '#5a1e1c');
        ctx.fillStyle = dg;
        ctx.strokeStyle = '#15171a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(17, 0); ctx.lineTo(-10, -14); ctx.lineTo(-5, 0); ctx.lineTo(-10, 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff5f5';
        ctx.beginPath(); ctx.arc(5, 0, 3.6, 0, Math.PI * 2); ctx.fill();
      } else if (e.type === 'beetle') {
        ctx.rotate(e.angle);
        const pulse = 0.72 + Math.sin(time * 16) * 0.28;
        // 爬行虫足
        ctx.strokeStyle = '#241812';
        ctx.lineWidth = 2.6;
        for (let i = -1; i <= 1; i++) {
          const swing = Math.sin(time * 18 + i) * 3;
          ctx.beginPath();
          ctx.moveTo(i * 5, -9); ctx.lineTo(i * 5 + swing, -17);
          ctx.moveTo(i * 5, 9); ctx.lineTo(i * 5 - swing, 17);
          ctx.stroke();
        }
        const bg = ctx.createRadialGradient(-3, -3, 2, 0, 0, e.radius);
        bg.addColorStop(0, '#ffba52');
        bg.addColorStop(0.55, col);
        bg.addColorStop(1, '#4f1f0c');
        ctx.fillStyle = bg;
        ctx.beginPath(); ctx.arc(0, 0, e.radius, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#1c120d';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = `rgba(255, 245, 130, ${pulse})`;
        ctx.beginPath(); ctx.arc(-2, 0, 6.2, 0, Math.PI * 2); ctx.fill();
      } else if (e.type === 'raider' || e.type === 'goliath') {
        const big = e.type === 'goliath';
        ctx.save();
        ctx.rotate(e.legAngle);
        const s = Math.sin(e.walkPhase) * (big ? 7 : 5.5);
        ctx.fillStyle = '#252a30';
        ctx.strokeStyle = '#101215';
        ctx.lineWidth = 1.6;
        ctx.fillRect(-10 + s, -e.radius * 0.9, big ? 20 : 16, 9);
        ctx.strokeRect(-10 + s, -e.radius * 0.9, big ? 20 : 16, 9);
        ctx.fillRect(-10 - s, e.radius * 0.9 - 9, big ? 20 : 16, 9);
        ctx.strokeRect(-10 - s, e.radius * 0.9 - 9, big ? 20 : 16, 9);
        ctx.restore();
        ctx.rotate(e.angle);
        // 双炮管
        const bl = big ? 36 : 24;
        ctx.fillStyle = '#2b3036';
        ctx.fillRect(0, -e.radius * 0.84, bl, big ? 9 : 7);
        ctx.fillRect(0, e.radius * 0.84 - (big ? 9 : 7), bl, big ? 9 : 7);
        // 渐变装甲躯干
        const rg = ctx.createLinearGradient(-e.radius, -e.radius, e.radius, e.radius);
        rg.addColorStop(0, big ? '#9e6858' : '#e68c65');
        rg.addColorStop(0.5, col);
        rg.addColorStop(1, '#261818');
        ctx.fillStyle = rg;
        ctx.strokeStyle = '#15181c';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-e.radius * 0.8, -e.radius * 0.78, e.radius * 1.6, e.radius * 1.56, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = e.accent;
        ctx.fillRect(5, -6, 10, 12);
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillRect(6, -5, 4, 4);
      } else if (e.type === 'lancer') {
        ctx.rotate(e.angle);
        ctx.fillStyle = '#202328';
        ctx.fillRect(-25, -23, 50, 10);
        ctx.fillRect(-25, 13, 50, 10);
        // 履带齿纹
        ctx.fillStyle = '#3a4048';
        for (let x = -22; x < 24; x += 7) {
          ctx.fillRect(x, -22, 3, 8);
          ctx.fillRect(x, 14, 3, 8);
        }
        const lg = ctx.createLinearGradient(-20, -16, 20, 16);
        lg.addColorStop(0, '#aa7d9c');
        lg.addColorStop(0.5, col);
        lg.addColorStop(1, '#2b1c26');
        ctx.fillStyle = lg;
        ctx.strokeStyle = '#121417';
        ctx.lineWidth = 2;
        ctx.fillRect(-20, -15, 40, 30);
        ctx.strokeRect(-20, -15, 40, 30);
        ctx.fillStyle = '#1e2228';
        ctx.fillRect(0, -4.5, 43, 9);
        ctx.fillStyle = e.accent;
        ctx.fillRect(18, -2, 22, 4);
      } else if (e.type === 'turret') {
        const tg = ctx.createRadialGradient(-6, -6, 4, 0, 0, e.radius);
        tg.addColorStop(0, '#6e7680');
        tg.addColorStop(1, '#2b3036');
        ctx.fillStyle = tg;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const x = Math.cos(a) * e.radius;
          const y = Math.sin(a) * e.radius;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#15181c';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.rotate(e.angle);
        ctx.fillStyle = '#20242a';
        ctx.fillRect(0, -7, 29, 14);
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#14171a'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = e.accent;
        ctx.beginPath(); ctx.arc(26, 0, 4.5, 0, Math.PI * 2); ctx.fill();
      } else if (e.type === 'boss') {
        // 六足巨型蛛形领主（分节液压腿 + 金属梯度甲壳 + 旋转炉芯）
        for (let i = 0; i < 6; i++) {
          const ba = (i / 6) * Math.PI * 2 + Math.sin(time * 2.6 + i) * 0.08;
          const midX = Math.cos(ba) * 50;
          const midY = Math.sin(ba) * 50;
          const tipX = Math.cos(ba) * 72;
          const tipY = Math.sin(ba) * 72;
          ctx.strokeStyle = '#1a1517';
          ctx.lineWidth = 14;
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(Math.cos(ba) * 28, Math.sin(ba) * 28); ctx.lineTo(midX, midY); ctx.stroke();
          ctx.strokeStyle = '#473a3e';
          ctx.lineWidth = 8;
          ctx.beginPath(); ctx.moveTo(midX, midY); ctx.lineTo(tipX, tipY); ctx.stroke();
          ctx.fillStyle = '#f5a623';
          ctx.beginPath(); ctx.arc(midX, midY, 5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ff4f5e';
          ctx.beginPath(); ctx.arc(tipX, tipY, 5.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.rotate(e.angle);
        // 双侧重炮翼
        ctx.fillStyle = '#20191c';
        ctx.fillRect(-24, -56, 68, 17);
        ctx.fillRect(-24, 39, 68, 17);
        ctx.fillStyle = '#ff5e57';
        ctx.fillRect(34, -51, 8, 7);
        ctx.fillRect(34, 44, 8, 7);
        const bg = ctx.createLinearGradient(-46, -44, 48, 44);
        bg.addColorStop(0, '#785a62');
        bg.addColorStop(0.5, col);
        bg.addColorStop(1, '#1d1417');
        ctx.fillStyle = bg;
        ctx.strokeStyle = '#ff4f5e';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(54, -22); ctx.lineTo(54, 22); ctx.lineTo(18, 46);
        ctx.lineTo(-42, 40); ctx.lineTo(-50, 0); ctx.lineTo(-42, -40); ctx.lineTo(18, -46);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 旋转能源炉芯
        const glow = 0.72 + Math.sin(time * 7) * 0.28;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const fg = ctx.createRadialGradient(0, 0, 4, 0, 0, 32 * glow);
        fg.addColorStop(0, 'rgba(255, 240, 180, 0.95)');
        fg.addColorStop(0.45, 'rgba(255, 70, 90, 0.85)');
        fg.addColorStop(1, 'rgba(255, 60, 80, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.arc(0, 0, 32 * glow, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, 16, time * 2, time * 2 + Math.PI * 1.4); ctx.stroke();
      }
      ctx.restore();

      if (e.stunTimer > 0) {
        ctx.strokeStyle = '#74f0ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius + 5, time * 8, time * 8 + Math.PI);
        ctx.stroke();
      }

      if (e.type !== 'boss' && e.hp < e.maxHp) {
        const bw = Math.max(28, e.radius * 1.9);
        const ratio = Math.max(0, e.hp / e.maxHp);
        ctx.fillStyle = 'rgba(0,0,0,0.72)';
        ctx.fillRect(e.x - bw * 0.5, e.y - e.radius - 12, bw, 5);
        ctx.fillStyle = e.type === 'goliath' ? '#ff9f43' : '#f25f5c';
        ctx.fillRect(e.x - bw * 0.5, e.y - e.radius - 12, bw * ratio, 5);
      }
    },

    drawProjectile(ctx, p) {
      ctx.save();
      if (p.kind === 'missile') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = '#dfe6ee';
        ctx.fillRect(-8, -2.6, 15, 5.2);
        ctx.fillStyle = '#ff6b35';
        ctx.beginPath(); ctx.moveTo(7, -2.8); ctx.lineTo(13, 0); ctx.lineTo(7, 2.8); ctx.closePath(); ctx.fill();
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = '#ffbe66';
        ctx.beginPath(); ctx.arc(-9, 0, 5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (p.kind === 'enemy') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = p.color;
        ctx.globalAlpha = 0.55;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius * 1.7, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff5ea';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius * 0.45, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = p.isCrit ? '#ffd166' : p.color;
        ctx.lineWidth = p.kind === 'flak' ? 4.8 : p.kind === 'pulse' ? 4.2 : 3.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x - p.vx * 0.025, p.y - p.vy * 0.025);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius * 0.58, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    },

    drawWeather(ctx, w, h, biome, dt, time) {
      if (!biome) return;
      ctx.save();
      const windX = biome.weather === 'snow' ? 0.06 : biome.weather === 'dust' ? 0.14 : 0.03;
      const windY = biome.weather === 'ember' ? -0.09 : biome.weather === 'spore' ? -0.025 : 0.08;
      for (const p of this.weather) {
        p.x = (p.x + (windX + p.drift) * p.speed * dt * 8 + 1) % 1;
        p.y = (p.y + windY * p.speed * dt * 8 + 1) % 1;
        const sx = p.x * w;
        const sy = p.y * h;
        ctx.fillStyle = biome.dust;
        ctx.globalAlpha = p.alpha * (biome.weather === 'spark' ? (Math.sin(time * 18 + p.x * 40) > 0.6 ? 1 : 0.1) : 0.52);
        if (biome.weather === 'dust') {
          ctx.fillRect(sx, sy, p.size * 4.2, 1.4);
        } else {
          ctx.beginPath(); ctx.arc(sx, sy, p.size, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    },

    drawEdgeGuides(ctx, w, h, game) {
      const guides = game.world.getNearbyGuides(game.player.x, game.player.y);
      const pad = 42;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const maxRx = cx - pad;
      const maxRy = cy - pad - 44;
      const placed = [];

      const touch = MG.Touch && MG.Touch.enabled;
      const safeLeft = touch ? 226 : 44;
      const safeRight = touch ? w - 210 : w - 44;
      const safeTop = h < 500 ? 64 : 92;
      const safeBottom = h < 500 ? h - 52 : h - 108;

      for (const g of guides) {
        const sx = (g.x - game.camera.x) * game.camera.zoom + cx;
        const sy = (g.y - game.camera.y) * game.camera.zoom + cy;
        if (sx > pad && sx < w - pad && sy > pad && sy < h - pad) continue;
        const a = Math.atan2(sy - cy, sx - cx);
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        const tx = cos !== 0 ? maxRx / Math.abs(cos) : Infinity;
        const ty = sin !== 0 ? maxRy / Math.abs(sin) : Infinity;
        const t = Math.min(tx, ty);
        let gx = U.clamp(cx + cos * t, pad, w - pad);
        let gy = U.clamp(cy + sin * t, safeTop, safeBottom);

        // 在紧凑手机屏幕上，把指示器贴合在四周安全边框轨道，绝不挡在机甲头顶或技能圆键后
        if (touch) {
          if (gy < 185 && gx < safeLeft) gx = safeLeft;
          if (gy < 195 && gx > safeRight) gy = Math.max(gy, 200);
          if (gy > h - 175 && gx < 220) gy = h - 186;
          if (gy > h - 165 && gx > w - 300) gy = h - 178;
          if (gy < 86 && Math.abs(gx - cx) < 150) {
            gx = gx >= cx ? cx + 158 : cx - 158;
            gy = 66;
          }
        } else if (gy > h - 108 && Math.abs(gx - cx) < 240) {
          gy = h - 114;
        }

        for (let pass = 0; pass < 3; pass++) {
          for (const prev of placed) {
            if (Math.abs(gx - prev.x) < 82 && Math.abs(gy - prev.y) < 34) {
              gy = prev.y + (gy >= cy ? -38 : 38);
              gy = U.clamp(gy, safeTop, safeBottom);
            }
          }
        }
        placed.push({ x: gx, y: gy });

        ctx.save();
        ctx.translate(gx, gy);
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = g.color;
        ctx.beginPath();
        ctx.moveTo(10, 0); ctx.lineTo(-7, -7); ctx.lineTo(-4, 0); ctx.lineTo(-7, 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        const dm = Math.round(g.dist / C.PX_PER_METER);
        ctx.font = '700 11px "Consolas", "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(0,0,0,0.88)';
        ctx.fillText(`${g.label} ${dm}m`, 1, 20);
        ctx.fillStyle = g.color;
        ctx.fillText(`${g.label} ${dm}m`, 0, 19);
        ctx.restore();
      }
    },

    drawTouchLaserSight(ctx, w, h, game) {
      const p = game.player;
      const sx = (p.x - game.camera.x) * game.camera.zoom + w * 0.5;
      const sy = (p.y - game.camera.y) * game.camera.zoom + h * 0.5;
      const len = 140 * game.camera.zoom;
      const tx = sx + Math.cos(p.torsoAngle) * len;
      const ty = sy + Math.sin(p.torsoAngle) * len;
      ctx.save();
      const grad = ctx.createLinearGradient(sx, sy, tx, ty);
      grad.addColorStop(0, 'rgba(255, 214, 102, 0.0)');
      grad.addColorStop(0.28, 'rgba(255, 214, 102, 0.42)');
      grad.addColorStop(1, 'rgba(255, 214, 102, 0.0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    },

    drawReticle(ctx, game) {
      const mx = game.input.mouseX;
      const my = game.input.mouseY;
      const p = game.player;
      const heatRatio = U.clamp(p.heat / p.heatCap, 0, 1);
      ctx.save();
      ctx.translate(mx, my);
      ctx.strokeStyle = p.overheated ? '#ff4e32' : heatRatio > 0.7 ? '#ffb347' : 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = 1.8;
      const gap = 6 + p.muzzleFlash * 55;
      ctx.beginPath(); ctx.arc(0, 0, gap + 5, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-gap - 11, 0); ctx.lineTo(-gap - 2, 0);
      ctx.moveTo(gap + 2, 0); ctx.lineTo(gap + 11, 0);
      ctx.moveTo(0, -gap - 11); ctx.lineTo(0, -gap - 2);
      ctx.moveTo(0, gap + 2); ctx.lineTo(0, gap + 11);
      ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(0, 0, 2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    },

    // 右上角实时战术雷达
    renderRadar(canvas, game) {
      const ctx = canvas.getContext('2d');
      const size = canvas.width;
      const r = size * 0.5;
      const scale = 0.042;

      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = 'rgba(10, 15, 20, 0.96)';
      ctx.fillRect(0, 0, size, size);

      if (!game.player) return;
      const px = game.player.x;
      const py = game.player.y;

      const step = 12;
      for (let sy = 0; sy < size; sy += step) {
        for (let sx = 0; sx < size; sx += step) {
          const wx = px + (sx + step * 0.5 - r) / scale;
          const wy = py + (sy + step * 0.5 - r) / scale;
          ctx.fillStyle = game.world.getBiomeColorBlended(wx, wy);
          ctx.globalAlpha = 0.25;
          ctx.fillRect(sx, sy, step, step);
        }
      }
      ctx.globalAlpha = 1;

      ctx.strokeStyle = 'rgba(120, 180, 200, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(r, r, r * 0.4, 0, Math.PI * 2);
      ctx.arc(r, r, r * 0.8, 0, Math.PI * 2);
      ctx.moveTo(0, r); ctx.lineTo(size, r);
      ctx.moveTo(r, 0); ctx.lineTo(r, size);
      ctx.stroke();

      if (game.world.crumbTrail.length > 1) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        game.world.crumbTrail.forEach((pt, idx) => {
          const rx = r + (pt.x - px) * scale;
          const ry = r + (pt.y - py) * scale;
          if (idx === 0) ctx.moveTo(rx, ry); else ctx.lineTo(rx, ry);
        });
        ctx.stroke();
      }

      const cx0 = Math.floor(px / CS);
      const cy0 = Math.floor(py / CS);
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const poi = game.world.predictPoi(cx0 + dx, cy0 + dy);
          if (!poi) continue;
          const st = game.world.chunkState.get(game.world.key(cx0 + dx, cy0 + dy));
          const done = st && (st.poiDone || st.bossDead);
          if (done && poi.type !== 'base') continue;
          const rx = U.clamp(r + (poi.x - px) * scale, 6, size - 6);
          const ry = U.clamp(r + (poi.y - py) * scale, 6, size - 6);
          if (poi.type === 'base') {
            ctx.fillStyle = '#58d68d';
            ctx.fillRect(rx - 3.5, ry - 3.5, 7, 7);
          } else if (poi.type === 'relay') {
            ctx.fillStyle = '#4cd4f0';
            ctx.beginPath(); ctx.arc(rx, ry, 4, 0, Math.PI * 2); ctx.fill();
          } else if (poi.type === 'outpost') {
            ctx.fillStyle = '#f5a623';
            ctx.beginPath(); ctx.arc(rx, ry, 3.2, 0, Math.PI * 2); ctx.fill();
          } else if (poi.type === 'supply') {
            ctx.fillStyle = '#a8e6cf';
            ctx.fillRect(rx - 2.5, ry - 2.5, 5, 5);
          } else if (poi.type === 'boss') {
            ctx.fillStyle = '#f25f5c';
            ctx.beginPath();
            ctx.moveTo(rx, ry - 5); ctx.lineTo(rx + 5, ry); ctx.lineTo(rx, ry + 5); ctx.lineTo(rx - 5, ry);
            ctx.closePath(); ctx.fill();
          }
        }
      }

      if (game.world.waypoint) {
        const rx = U.clamp(r + (game.world.waypoint.x - px) * scale, 5, size - 5);
        const ry = U.clamp(r + (game.world.waypoint.y - py) * scale, 5, size - 5);
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(rx, ry, 5, 0, Math.PI * 2); ctx.stroke();
      }

      for (const e of game.enemies) {
        const rx = r + (e.x - px) * scale;
        const ry = r + (e.y - py) * scale;
        if (rx < 2 || rx > size - 2 || ry < 2 || ry > size - 2) continue;
        ctx.fillStyle = e.type === 'boss' ? '#ff3b30' : '#ff6b6b';
        ctx.beginPath();
        ctx.arc(rx, ry, e.type === 'boss' ? 4.5 : e.type === 'goliath' ? 3 : 2, 0, Math.PI * 2);
        ctx.fill();
      }

      const sweep = (game.visualTime * 1.6) % (Math.PI * 2);
      ctx.strokeStyle = 'rgba(76, 212, 240, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r, r);
      ctx.lineTo(r + Math.cos(sweep) * r, r + Math.sin(sweep) * r);
      ctx.stroke();

      ctx.save();
      ctx.translate(r, r);
      ctx.rotate(game.player.torsoAngle);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(6, 0); ctx.lineTo(-4, -4); ctx.lineTo(-2, 0); ctx.lineTo(-4, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    },

    renderSectorMap(canvas, game) {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const scale = 0.048;
      const cx = game.player ? game.player.x : 0;
      const cy = game.player ? game.player.y : 0;

      ctx.fillStyle = '#0c1014';
      ctx.fillRect(0, 0, w, h);

      const minChunkX = Math.floor((cx - w * 0.5 / scale) / CS) - 1;
      const maxChunkX = Math.floor((cx + w * 0.5 / scale) / CS) + 1;
      const minChunkY = Math.floor((cy - h * 0.5 / scale) / CS) - 1;
      const maxChunkY = Math.floor((cy + h * 0.5 / scale) / CS) + 1;

      for (let gy = minChunkY; gy <= maxChunkY; gy++) {
        for (let gx = minChunkX; gx <= maxChunkX; gx++) {
          const sx = w * 0.5 + (gx * CS - cx) * scale;
          const sy = h * 0.5 + (gy * CS - cy) * scale;
          const sw = CS * scale + 0.6;
          const sh = CS * scale + 0.6;
          const k = game.world.key(gx, gy);
          const known = game.world.discovered.has(k);
          ctx.fillStyle = game.world.getBiomeColorBlended((gx + 0.5) * CS, (gy + 0.5) * CS);
          ctx.globalAlpha = known ? 0.65 : 0.16;
          ctx.fillRect(sx, sy, sw, sh);
          if (known) {
            ctx.strokeStyle = 'rgba(255,255,255,0.08)';
            ctx.lineWidth = 1;
            ctx.strokeRect(sx, sy, sw, sh);
          }
        }
      }
      ctx.globalAlpha = 1;

      if (game.world.crumbTrail.length > 1) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        game.world.crumbTrail.forEach((pt, idx) => {
          const sx = w * 0.5 + (pt.x - cx) * scale;
          const sy = h * 0.5 + (pt.y - cy) * scale;
          if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        });
        ctx.stroke();
      }

      ctx.font = '700 11px "Microsoft YaHei UI", sans-serif';
      ctx.textAlign = 'center';
      for (let gy = minChunkY; gy <= maxChunkY; gy++) {
        for (let gx = minChunkX; gx <= maxChunkX; gx++) {
          const poi = game.world.predictPoi(gx, gy);
          if (!poi) continue;
          const k = game.world.key(gx, gy);
          const isKnown = game.world.discovered.has(k) || poi.type === 'base' || poi.type === 'boss';
          if (!isKnown) continue;
          const st = game.world.chunkState.get(k);
          const done = st && (st.poiDone || st.bossDead);
          const sx = w * 0.5 + (poi.x - cx) * scale;
          const sy = h * 0.5 + (poi.y - cy) * scale;

          ctx.globalAlpha = done && poi.type !== 'base' ? 0.35 : 1;
          if (poi.type === 'base') {
            ctx.fillStyle = '#58d68d';
            ctx.fillRect(sx - 5, sy - 5, 10, 10);
            ctx.fillText('基地', sx, sy - 9);
          } else if (poi.type === 'relay') {
            ctx.fillStyle = '#4cd4f0';
            ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2); ctx.fill();
            ctx.fillText(done ? '已同步' : '中继塔', sx, sy - 9);
          } else if (poi.type === 'outpost') {
            ctx.fillStyle = '#f5a623';
            ctx.beginPath(); ctx.arc(sx, sy, 4.5, 0, Math.PI * 2); ctx.fill();
          } else if (poi.type === 'supply') {
            ctx.fillStyle = '#a8e6cf';
            ctx.fillRect(sx - 3.5, sy - 3.5, 7, 7);
          } else if (poi.type === 'boss') {
            ctx.fillStyle = '#f25f5c';
            ctx.beginPath();
            ctx.moveTo(sx, sy - 7); ctx.lineTo(sx + 7, sy); ctx.lineTo(sx, sy + 7); ctx.lineTo(sx - 7, sy);
            ctx.closePath(); ctx.fill();
            if (!done) ctx.fillText('领主', sx, sy - 11);
          }
          ctx.globalAlpha = 1;
        }
      }

      if (game.world.waypoint) {
        const wx = w * 0.5 + (game.world.waypoint.x - cx) * scale;
        const wy = h * 0.5 + (game.world.waypoint.y - cy) * scale;
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(wx, wy, 9, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#ffd166';
        ctx.fillText('航点', wx, wy - 13);
      }

      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#4cd4f0';
      ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, 6, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;

      canvas._mapView = { cx, cy, scale, w, h };
    },
  };

  MG.R = R;
})(window.MG);
