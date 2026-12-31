window.MG = window.MG || {};

(function (MG) {
  'use strict';

  const { U, C } = MG;
  const CS = C.CHUNK_SIZE;

  const R = {
    weather: [],
    initWeather() {
      this.weather = [];
      for (let i = 0; i < 64; i++) {
        this.weather.push({
          x: Math.random(),
          y: Math.random(),
          speed: 0.04 + Math.random() * 0.14,
          size: 1.4 + Math.random() * 2.8,
          drift: (Math.random() - 0.5) * 0.08,
          alpha: 0.25 + Math.random() * 0.55,
        });
      }
    },

    render(ctx, w, h, game, dt) {
      if (this.weather.length === 0) this.initWeather();
      const cam = game.camera;
      const world = game.world;
      const time = game.visualTime;

      ctx.save();
      ctx.fillStyle = '#181a1d';
      ctx.fillRect(0, 0, w, h);

      // 相机变换（包含屏幕震动）
      const shakeX = (Math.random() - 0.5) * 2 * cam.shake;
      const shakeY = (Math.random() - 0.5) * 2 * cam.shake;
      ctx.translate(w * 0.5 + shakeX, h * 0.5 + shakeY);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      const halfW = (w * 0.5) / cam.zoom + 120;
      const halfH = (h * 0.5) / cam.zoom + 120;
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

      // 1. 完整降落基地停机坪（跨区块无接缝，带呼吸式导航信标）
      if (Math.abs(cam.x) < halfW + 180 && Math.abs(cam.y) < halfH + 180) {
        this.drawBasePad(ctx, time);
      }

      // 1b. 地面地标圈（中继捕获环、领主警戒环）
      for (const ch of visibleChunks) {
        if (ch.poi) this.drawPoiGround(ctx, ch.poi, time);
      }

      // 2. 迫击炮落点预警圈
      for (const m of game.mortars) {
        const prog = U.clamp(m.t / m.duration, 0, 1);
        ctx.save();
        ctx.translate(m.tx, m.ty);
        ctx.strokeStyle = m.fromPlayer ? 'rgba(76, 212, 240, 0.85)' : 'rgba(255, 86, 68, 0.9)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = m.fromPlayer ? `rgba(76, 212, 240, ${0.08 + prog * 0.16})` : `rgba(255, 64, 52, ${0.08 + prog * 0.24})`;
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
        ctx.strokeStyle = `rgba(255, 224, 120, ${0.4 + prog * 0.6})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, st.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, st.radius * (1 - prog * 0.85), 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(255, 215, 100, ${0.12 + prog * 0.2})`;
        ctx.beginPath();
        ctx.arc(0, 0, st.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 4. 补给与废料拾取物
      for (const p of game.pickups) {
        this.drawPickup(ctx, p, time);
      }

      // 5. 地面影子层（统一光照方向：左上 -> 右下）
      for (const ch of visibleChunks) {
        for (const r of ch.rocks) this.drawRockShadow(ctx, r);
        for (const pr of ch.props) this.drawPropShadow(ctx, pr);
      }
      for (const e of game.enemies) {
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.beginPath();
        ctx.ellipse(e.x + 8, e.y + 10, e.radius * 1.05, e.radius * 0.78, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      if (game.player) {
        ctx.fillStyle = 'rgba(0,0,0,0.36)';
        ctx.beginPath();
        ctx.ellipse(game.player.x + 9, game.player.y + 11, game.player.radius * 1.15, game.player.radius * 0.84, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 6. 可摧毁掩体与道具
      for (const ch of visibleChunks) {
        for (const pr of ch.props) {
          this.drawProp(ctx, pr, time);
        }
      }

      // 7. 不可摧毁岩石山体（含顶部高光与斜坡立体感）
      for (const ch of visibleChunks) {
        for (const r of ch.rocks) {
          this.drawRock(ctx, r, ch.biome);
        }
      }

      // 8. 冲刺残影
      if (game.player && game.player.afterimages.length > 0) {
        for (const ai of game.player.afterimages) {
          ctx.save();
          ctx.translate(ai.x, ai.y);
          ctx.rotate(ai.angle);
          ctx.globalAlpha = ai.alpha * 0.45;
          ctx.fillStyle = game.player.chassis.glow;
          ctx.beginPath();
          ctx.roundRect(-16, -15, 32, 30, 6);
          ctx.fill();
          ctx.restore();
        }
      }

      // 9. 敌方单位 + 狙击激光预警线
      for (const e of game.enemies) {
        if (Math.abs(e.x - cam.x) > halfW + 100 || Math.abs(e.y - cam.y) > halfH + 100) continue;
        this.drawEnemyTelegraph(ctx, e);
        this.drawEnemy(ctx, e, time);
      }

      // 10. 玩家机甲（双足步态 + 独立旋转炮塔 + 后坐力 + 热量发光 + 护盾穹顶）
      if (game.player && game.mode !== 'gameover') {
        this.drawPlayer(ctx, game.player, time);
      }

      // 11. 中继塔本体（置于较高层级）
      for (const ch of visibleChunks) {
        if (ch.poi && ch.poi.type === 'relay') {
          this.drawRelayTower(ctx, ch.poi, time);
        }
      }

      // 12. 飞行中的迫击炮弹（带高度抛物线）
      for (const m of game.mortars) {
        const prog = U.clamp(m.t / m.duration, 0, 1);
        const arcH = Math.sin(prog * Math.PI) * 110;
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.arc(m.x, m.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.arc(m.x, m.y - arcH, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff5cc';
        ctx.beginPath();
        ctx.arc(m.x, m.y - arcH, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // 13. 子弹与飞弹
      for (const p of game.projectiles) {
        this.drawProjectile(ctx, p);
      }

      // 14. 激光束与闪电电弧
      for (const b of game.beams) {
        const a = 1 - U.clamp(b.t / b.duration, 0, 1);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = a * 0.7;
        ctx.lineWidth = b.width * (0.4 + 0.6 * a);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = a;
        ctx.lineWidth = Math.max(1.5, b.width * 0.34 * a);
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
        ctx.restore();
      }

      // 15. 冲击波环
      for (const rg of game.rings) {
        const prog = U.clamp(rg.t / rg.duration, 0, 1);
        const rad = U.lerp(8, rg.maxR, 1 - Math.pow(1 - prog, 2.2));
        ctx.save();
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
        } else if (pt.kind === 'spark') {
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = Math.max(1.2, sz * 0.55);
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
          ctx.lineTo(pt.x - pt.vx * 0.035, pt.y - pt.vy * 0.035);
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
        ctx.font = `800 ${ft.size}px "Consolas", "Microsoft YaHei UI", sans-serif`;
        ctx.fillStyle = 'rgba(0,0,0,0.72)';
        ctx.fillText(ft.text, ft.x + 1.2, ft.y + 1.2);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      // 18. 飞弹自动锁定菱形标记（仅战斗中）
      if (game.mode === 'playing' && game.lockTargets.length > 0) {
        for (const t of game.lockTargets) {
          ctx.save();
          ctx.translate(t.x, t.y);
          ctx.rotate(time * 2.5);
          ctx.strokeStyle = 'rgba(255, 190, 60, 0.85)';
          ctx.lineWidth = 2;
          const s = t.radius + 9 + Math.sin(time * 12) * 2;
          ctx.strokeRect(-s, -s, s * 2, s * 2);
          ctx.restore();
        }
      }

      ctx.restore();

      // 19. 屏幕空间天气粒子（沙尘/雪花/余烬/孢子/电火花）
      this.drawWeather(ctx, w, h, game.currentBiome, dt, time);

      // 20. 屏幕边缘地标导引箭头（基地/中继/领主/补给/航点）
      if (game.mode === 'playing' && game.player) {
        this.drawEdgeGuides(ctx, w, h, game);
        if (MG.Touch && MG.Touch.enabled) {
          this.drawTouchLaserSight(ctx, w, h, game);
        } else {
          this.drawReticle(ctx, game);
        }
      }

      // 21. 轻微电影感暗角增强工业对比度
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(8,11,16,0.34)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    },

    drawBasePad(ctx, time) {
      ctx.save();
      // 混凝土外环
      ctx.fillStyle = '#5a6065';
      ctx.beginPath();
      ctx.arc(0, 0, 128, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 4;
      ctx.stroke();

      // 警示虚线圈
      ctx.strokeStyle = '#d4a348';
      ctx.lineWidth = 5;
      ctx.setLineDash([18, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, 114, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 内圈钢板
      ctx.fillStyle = '#3f454c';
      ctx.beginPath();
      ctx.arc(0, 0, 82, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // H 标识
      ctx.fillStyle = 'rgba(245, 166, 35, 0.85)';
      ctx.fillRect(-26, -34, 10, 68);
      ctx.fillRect(16, -34, 10, 68);
      ctx.fillRect(-20, -5, 40, 10);

      // 四个呼吸灯引导信标
      const blink = 0.55 + Math.sin(time * 4.2) * 0.45;
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.rotate(i * Math.PI / 2 + Math.PI / 4);
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(88, -3, 18, 6);
        ctx.fillStyle = `rgba(88, 214, 141, ${blink})`;
        ctx.beginPath();
        ctx.arc(122, 0, 5.5, 0, Math.PI * 2);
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
        ctx.strokeStyle = `rgba(${col}, 0.75)`;
        ctx.lineWidth = 3;
        ctx.setLineDash([14, 10]);
        ctx.beginPath();
        ctx.arc(0, 0, poi.radius, time * 0.3, time * 0.3 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = `rgba(${col}, ${poi.done ? 0.08 : 0.06 + Math.sin(time * 3) * 0.02})`;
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
        ctx.strokeStyle = `rgba(242, 95, 92, ${0.42 + Math.sin(time * 3.5) * 0.2})`;
        ctx.lineWidth = 4;
        ctx.setLineDash([22, 14]);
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
      // 底座
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath();
      ctx.arc(8, 10, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38414a';
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = poi.done ? '#58d68d' : '#4cd4f0';
      ctx.lineWidth = 3;
      ctx.stroke();
      // 旋转雷达臂
      ctx.save();
      ctx.rotate(time * (poi.done ? 2.4 : 0.9));
      ctx.fillStyle = '#b9c6d2';
      ctx.fillRect(-34, -4, 68, 8);
      ctx.fillStyle = poi.done ? '#58d68d' : '#4cd4f0';
      ctx.beginPath();
      ctx.arc(34, 0, 5, 0, Math.PI * 2);
      ctx.arc(-34, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // 核心灯塔
      const pulse = 0.7 + Math.sin(time * 5) * 0.3;
      ctx.fillStyle = poi.done ? '#58d68d' : '#4cd4f0';
      ctx.beginPath();
      ctx.arc(0, 0, 9 * pulse + 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },

    drawRockShadow(ctx, r) {
      ctx.save();
      ctx.translate(r.x + 11, r.y + 13);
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
      // 岩体基底
      ctx.fillStyle = biome.rockBase;
      ctx.beginPath();
      r.verts.forEach((v, i) => (i === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 抬升顶面（偏移到左上体现立体光照）
      ctx.translate(-3, -4);
      ctx.fillStyle = biome.rockTop;
      ctx.beginPath();
      r.verts.forEach((v, i) => (i === 0 ? ctx.moveTo(v.x * 0.78, v.y * 0.78) : ctx.lineTo(v.x * 0.78, v.y * 0.78)));
      ctx.closePath();
      ctx.fill();

      // 顶部边缘高光
      ctx.strokeStyle = biome.rockRim;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    },

    drawPropShadow(ctx, pr) {
      ctx.save();
      ctx.translate(pr.x + 6, pr.y + 7);
      ctx.rotate(pr.angle || 0);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      if (pr.kind === 'crate' || pr.kind === 'barricade') {
        ctx.fillRect(-pr.w * 0.5, -pr.h * 0.5, pr.w, pr.h);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, pr.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },

    drawProp(ctx, pr, time) {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(pr.angle || 0);

      if (pr.kind === 'barrel') {
        ctx.fillStyle = pr.hitFlash > 0 ? '#fff' : '#c0392b';
        ctx.beginPath();
        ctx.arc(0, 0, pr.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffcb57';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#ffcb57';
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (pr.kind === 'cryo') {
        ctx.fillStyle = pr.hitFlash > 0 ? '#fff' : '#2f82b0';
        ctx.beginPath();
        ctx.arc(0, 0, pr.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#b4f3ff';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#dffbff';
        ctx.fillRect(-5, -2, 10, 4);
        ctx.fillRect(-2, -5, 4, 10);
      } else if (pr.kind === 'crate') {
        ctx.fillStyle = pr.hitFlash > 0 ? '#fff' : pr.tint || '#5c7285';
        ctx.fillRect(-pr.w * 0.5, -pr.h * 0.5, pr.w, pr.h);
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 2;
        ctx.strokeRect(-pr.w * 0.5, -pr.h * 0.5, pr.w, pr.h);
        // 集装箱筋条
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 2;
        for (let x = -pr.w * 0.32; x <= pr.w * 0.32; x += 10) {
          ctx.beginPath();
          ctx.moveTo(x, -pr.h * 0.45);
          ctx.lineTo(x, pr.h * 0.45);
          ctx.stroke();
        }
      } else if (pr.kind === 'barricade') {
        ctx.fillStyle = pr.hitFlash > 0 ? '#fff' : '#63686e';
        ctx.fillRect(-pr.w * 0.5, -pr.h * 0.5, pr.w, pr.h);
        ctx.fillStyle = '#f5a623';
        for (let x = -14; x <= 14; x += 14) {
          ctx.fillRect(x - 3, -pr.h * 0.5, 6, pr.h);
        }
        ctx.strokeStyle = '#1d2024';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(-pr.w * 0.5, -pr.h * 0.5, pr.w, pr.h);
      } else if (pr.kind === 'supply_pod') {
        const pulse = 0.75 + Math.sin(time * 5) * 0.25;
        ctx.strokeStyle = `rgba(88, 214, 141, ${pulse})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, pr.r + 7, 0, Math.PI * 2);
        ctx.stroke();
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
        ctx.fillStyle = '#58d68d';
        ctx.fillRect(-8, -3, 16, 6);
        ctx.fillRect(-3, -8, 6, 16);
      } else if (pr.kind === 'wreck') {
        ctx.fillStyle = pr.hitFlash > 0 ? '#fff' : '#4a4f55';
        ctx.beginPath();
        ctx.roundRect(-24, -18, 48, 36, 7);
        ctx.fill();
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = `rgba(255, 209, 102, ${0.5 + Math.sin(time * 6) * 0.4})`;
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 受损裂痕 / 血条
      if (pr.hp < pr.maxHp) {
        const ratio = Math.max(0, pr.hp / pr.maxHp);
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(pr.x - 16, pr.y - pr.r - 10, 32, 4);
        ctx.fillStyle = pr.kind === 'supply_pod' ? '#58d68d' : '#f5a623';
        ctx.fillRect(pr.x - 16, pr.y - pr.r - 10, 32 * ratio, 4);
      }
    },

    drawPickup(ctx, p, time) {
      const bob = Math.sin(time * 4.5 + p.bob) * 2.5;
      ctx.save();
      ctx.translate(p.x, p.y + bob);
      if (p.kind === 'scrap') {
        ctx.rotate(time * 1.8 + p.bob);
        ctx.fillStyle = '#ffd166';
        ctx.strokeStyle = '#6e4e10';
        ctx.lineWidth = 1.5;
        ctx.fillRect(-5, -5, 10, 10);
        ctx.strokeRect(-5, -5, 10, 10);
      } else if (p.kind === 'repair') {
        ctx.fillStyle = '#58d68d';
        ctx.strokeStyle = '#183b28';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.fillRect(-5, -1.8, 10, 3.6);
        ctx.fillRect(-1.8, -5, 3.6, 10);
      } else if (p.kind === 'core') {
        ctx.fillStyle = '#ffd166';
        ctx.shadowColor = '#ffd166';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(0, -12);
        ctx.lineTo(10, 0);
        ctx.lineTo(0, 12);
        ctx.lineTo(-10, 0);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },

    drawPlayer(ctx, p, time) {
      const ch = p.chassis;
      const heatRatio = U.clamp(p.heat / p.heatCap, 0, 1);

      ctx.save();
      ctx.translate(p.x, p.y);

      // 1. 腿部/底盘（按移动方向旋转，模拟交替迈步）
      ctx.save();
      ctx.rotate(p.legAngle);
      const stride = Math.sin(p.walkPhase) * 9;
      const footW = ch.id === 'bastion' ? 14 : 11;
      const footL = ch.id === 'bastion' ? 22 : 18;
      // 左脚
      ctx.fillStyle = '#2d333b';
      ctx.strokeStyle = '#111418';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-footL * 0.5 + stride, -p.radius * 0.92, footL, footW, 3);
      ctx.fill();
      ctx.stroke();
      // 右脚
      ctx.beginPath();
      ctx.roundRect(-footL * 0.5 - stride, p.radius * 0.92 - footW, footL, footW, 3);
      ctx.fill();
      ctx.stroke();
      // 跨部液压连杆
      ctx.fillStyle = ch.colorDark;
      ctx.fillRect(-7, -p.radius * 0.65, 14, p.radius * 1.3);
      ctx.restore();

      // 2. 上半身炮塔（独立追踪鼠标）
      ctx.save();
      ctx.rotate(p.torsoAngle);

      // 喷射器尾焰（冲刺或移动时）
      const moving = Math.hypot(p.vx, p.vy) > 25;
      if (p.dashTimer > 0 || p.overdriveTimer > 0 || moving) {
        const len = p.dashTimer > 0 ? 34 : p.overdriveTimer > 0 ? 18 : 10;
        const flare = len + Math.random() * 8;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = p.overdriveTimer > 0 ? '#ff9f43' : ch.glow;
        ctx.beginPath();
        ctx.moveTo(-16, -9);
        ctx.lineTo(-16 - flare, -5);
        ctx.lineTo(-16, -2);
        ctx.moveTo(-16, 2);
        ctx.lineTo(-16 - flare, 5);
        ctx.lineTo(-16, 9);
        ctx.fill();
        ctx.restore();
      }

      // 左右武器臂（带后坐力位移 & 过热红光）
      const armColor = p.hitFlash > 0 ? '#ffffff' : '#3a414a';
      const heatGlow = heatRatio > 0.55 ? `rgba(255, 92, 34, ${(heatRatio - 0.55) * 2})` : null;

      // 左臂炮管
      ctx.save();
      ctx.translate(-p.recoilL, -p.radius * 0.92);
      ctx.fillStyle = armColor;
      ctx.fillRect(0, -5, ch.id === 'strider' ? 30 : 26, 9);
      ctx.fillStyle = ch.colorDark;
      ctx.fillRect(-10, -7, 16, 13);
      if (heatGlow) {
        ctx.fillStyle = heatGlow;
        ctx.fillRect(6, -4, 20, 7);
      }
      ctx.restore();

      // 右臂炮管
      ctx.save();
      ctx.translate(-p.recoilR, p.radius * 0.92);
      ctx.fillStyle = armColor;
      ctx.fillRect(0, -4, ch.id === 'bastion' ? 28 : 26, 9);
      ctx.fillStyle = ch.colorDark;
      ctx.fillRect(-10, -6, 16, 13);
      if (heatGlow) {
        ctx.fillStyle = heatGlow;
        ctx.fillRect(6, -3, 20, 7);
      }
      ctx.restore();

      // 躯干装甲壳（依机体区分造型）
      ctx.fillStyle = p.hitFlash > 0 ? '#ffffff' : ch.color;
      ctx.strokeStyle = '#181c20';
      ctx.lineWidth = 2.2;
      if (ch.id === 'bastion') {
        ctx.beginPath();
        ctx.roundRect(-20, -20, 38, 40, 6);
        ctx.fill();
        ctx.stroke();
        // 肩部反应装甲
        ctx.fillStyle = ch.colorDark;
        ctx.fillRect(-14, -22, 20, 7);
        ctx.fillRect(-14, 15, 20, 7);
      } else if (ch.id === 'strider') {
        ctx.beginPath();
        ctx.moveTo(22, 0);
        ctx.lineTo(4, -15);
        ctx.lineTo(-18, -12);
        ctx.lineTo(-14, 0);
        ctx.lineTo(-18, 12);
        ctx.lineTo(4, 15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(19, -8);
        ctx.lineTo(19, 8);
        ctx.lineTo(6, 18);
        ctx.lineTo(-16, 15);
        ctx.lineTo(-19, -15);
        ctx.lineTo(6, -18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // 装甲高光条纹与背负飞弹舱
      ctx.fillStyle = ch.trim;
      ctx.globalAlpha = 0.72;
      ctx.fillRect(-13, -3, 18, 6);
      ctx.globalAlpha = 1;
      if (ch.id === 'vanguard') {
        ctx.fillStyle = '#333a42';
        ctx.fillRect(-17, -14, 11, 8);
        ctx.fillStyle = '#ff7043';
        ctx.fillRect(-10, -13, 3, 2);
        ctx.fillRect(-10, -9, 3, 2);
      }

      // 驾驶舱发光面罩
      ctx.fillStyle = p.overheated ? '#ff5733' : ch.glow;
      ctx.beginPath();
      ctx.moveTo(14, -6);
      ctx.lineTo(18, 0);
      ctx.lineTo(14, 6);
      ctx.lineTo(6, 5);
      ctx.lineTo(6, -5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // 枪口火光
      if (p.muzzleFlash > 0) {
        const my = p.barrelSide === 0 ? -p.radius * 0.92 : p.radius * 0.92;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(30, my);
        const r = 10 + p.muzzleFlash * 140;
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
        g.addColorStop(0, '#fffce0');
        g.addColorStop(0.5, ch.primary.color);
        g.addColorStop(1, 'rgba(255,140,40,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // 3. 主动护盾穹顶（Aegis / 过热保护）
      if (p.aegisTimer > 0) {
        ctx.save();
        ctx.strokeStyle = '#ffcb57';
        ctx.fillStyle = `rgba(255, 200, 75, ${0.14 + Math.sin(time * 12) * 0.04})`;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (p.shield > 0 && p.shieldDelay > 2.3) {
        ctx.strokeStyle = `rgba(76, 212, 240, 0.55)`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 10, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 4. 机甲底部极简热量/状态环（视线焦点无需频繁移开）
      if (heatRatio > 0.45) {
        ctx.strokeStyle = p.overheated ? '#ff4e32' : heatRatio > 0.7 ? '#ffad33' : '#ffd166';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 14, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * heatRatio);
        ctx.stroke();
      }

      ctx.restore();
    },

    drawEnemyTelegraph(ctx, e) {
      if (e.type === 'lancer' && e.aimTimer > 0) {
        const len = e.aimDist || 760;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 68, 92, ${0.35 + (1 - e.aimTimer / 1.05) * 0.6})`;
        ctx.lineWidth = 1.6 + (1 - e.aimTimer / 1.05) * 2.2;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.aimAngle) * len, e.y + Math.sin(e.aimAngle) * len);
        ctx.stroke();
        ctx.setLineDash([]);
        // 锁定末端十字点
        ctx.fillStyle = '#ff4d6d';
        ctx.beginPath();
        ctx.arc(e.x + Math.cos(e.aimAngle) * len, e.y + Math.sin(e.aimAngle) * len, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (e.type === 'boss' && e.sweepWindup > 0) {
        ctx.save();
        ctx.strokeStyle = `rgba(255, 70, 88, 0.65)`;
        ctx.lineWidth = 3;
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

      const baseCol = e.hitFlash > 0 ? '#ffffff' : e.stunTimer > 0 ? '#74b9ff' : e.slowTimer > 0 ? '#81ecec' : e.color;

      if (e.type === 'drone') {
        ctx.rotate(e.angle);
        ctx.fillStyle = baseCol;
        ctx.strokeStyle = '#1b1d20';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(-10, -13);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-10, 13);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = e.accent;
        ctx.beginPath();
        ctx.arc(4, 0, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'beetle') {
        ctx.rotate(e.angle);
        const pulse = 0.75 + Math.sin(time * 16) * 0.25;
        ctx.fillStyle = baseCol;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#201510';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = `rgba(255, 240, 120, ${pulse})`;
        ctx.beginPath();
        ctx.arc(-2, 0, 7, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'raider' || e.type === 'goliath') {
        // 腿
        ctx.save();
        ctx.rotate(e.legAngle);
        const s = Math.sin(e.walkPhase) * (e.type === 'goliath' ? 7 : 5);
        ctx.fillStyle = '#2b2f35';
        ctx.fillRect(-10 + s, -e.radius * 0.88, 16, 8);
        ctx.fillRect(-10 - s, e.radius * 0.88 - 8, 16, 8);
        ctx.restore();
        // 炮塔
        ctx.rotate(e.angle);
        ctx.fillStyle = '#2e3238';
        const barrelLen = e.type === 'goliath' ? 32 : 22;
        ctx.fillRect(0, -e.radius * 0.78, barrelLen, 7);
        ctx.fillRect(0, e.radius * 0.78 - 7, barrelLen, 7);
        ctx.fillStyle = baseCol;
        ctx.strokeStyle = '#181a1e';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-e.radius * 0.8, -e.radius * 0.75, e.radius * 1.6, e.radius * 1.5, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = e.accent;
        ctx.fillRect(4, -5, 10, 10);
      } else if (e.type === 'lancer') {
        ctx.rotate(e.angle);
        // 坦克履带
        ctx.fillStyle = '#23262b';
        ctx.fillRect(-24, -22, 48, 10);
        ctx.fillRect(-24, 12, 48, 10);
        // 车体
        ctx.fillStyle = baseCol;
        ctx.strokeStyle = '#141518';
        ctx.lineWidth = 2;
        ctx.fillRect(-19, -15, 38, 30);
        ctx.strokeRect(-19, -15, 38, 30);
        // 长管狙击炮
        ctx.fillStyle = '#20242a';
        ctx.fillRect(0, -4, 40, 8);
        ctx.fillStyle = e.accent;
        ctx.fillRect(18, -2, 18, 4);
      } else if (e.type === 'turret') {
        // 固定六角碉堡
        ctx.fillStyle = '#40454c';
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const x = Math.cos(a) * e.radius;
          const y = Math.sin(a) * e.radius;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#1d2024';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.rotate(e.angle);
        ctx.fillStyle = baseCol;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#222';
        ctx.fillRect(0, -6, 26, 12);
        ctx.fillStyle = e.accent;
        ctx.beginPath();
        ctx.arc(24, 0, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'boss') {
        // 巨型六足蛛形领主
        for (let i = 0; i < 6; i++) {
          const ba = (i / 6) * Math.PI * 2 + Math.sin(time * 2.5 + i) * 0.08;
          ctx.strokeStyle = '#262124';
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(Math.cos(ba) * 34, Math.sin(ba) * 34);
          ctx.lineTo(Math.cos(ba) * 66, Math.sin(ba) * 66);
          ctx.stroke();
          ctx.fillStyle = '#f5a623';
          ctx.beginPath();
          ctx.arc(Math.cos(ba) * 66, Math.sin(ba) * 66, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.rotate(e.angle);
        // 双侧重炮翼
        ctx.fillStyle = '#241c1f';
        ctx.fillRect(-20, -54, 62, 16);
        ctx.fillRect(-20, 38, 62, 16);
        // 装甲核心壳体
        ctx.fillStyle = baseCol;
        ctx.strokeStyle = '#ff4f5e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(52, -22);
        ctx.lineTo(52, 22);
        ctx.lineTo(18, 44);
        ctx.lineTo(-42, 38);
        ctx.lineTo(-48, -38);
        ctx.lineTo(18, -44);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 旋转核心反应炉
        const glow = 0.7 + Math.sin(time * 7) * 0.3;
        ctx.fillStyle = `rgba(255, 79, 94, ${glow})`;
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffeaa7';
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 晕眩闪电符号
      if (e.stunTimer > 0) {
        ctx.strokeStyle = '#74f0ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius + 5, time * 8, time * 8 + Math.PI);
        ctx.stroke();
      }

      // 常规敌军血条（受伤后显示）
      if (e.type !== 'boss' && e.hp < e.maxHp) {
        const bw = Math.max(28, e.radius * 1.9);
        const ratio = Math.max(0, e.hp / e.maxHp);
        ctx.fillStyle = 'rgba(0,0,0,0.72)';
        ctx.fillRect(e.x - bw * 0.5, e.y - e.radius - 11, bw, 5);
        ctx.fillStyle = e.type === 'goliath' ? '#ff9f43' : '#f25f5c';
        ctx.fillRect(e.x - bw * 0.5, e.y - e.radius - 11, bw * ratio, 5);
      }
    },

    drawProjectile(ctx, p) {
      ctx.save();
      if (p.kind === 'missile') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-7, -2.5, 14, 5);
        ctx.fillStyle = '#ff6b35';
        ctx.beginPath();
        ctx.moveTo(7, -2.5);
        ctx.lineTo(12, 0);
        ctx.lineTo(7, 2.5);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'enemy') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff3e6';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 拖尾弹道
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = p.isCrit ? '#ffd166' : p.color;
        ctx.lineWidth = p.kind === 'flak' ? 4.2 : p.kind === 'pulse' ? 3.8 : 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x - p.vx * 0.022, p.y - p.vy * 0.022);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 0.55, 0, Math.PI * 2);
        ctx.fill();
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
        ctx.globalAlpha = p.alpha * (biome.weather === 'spark' ? (Math.sin(time * 18 + p.x * 40) > 0.6 ? 1 : 0.1) : 0.55);
        if (biome.weather === 'dust') {
          ctx.fillRect(sx, sy, p.size * 3.8, 1.4);
        } else {
          ctx.beginPath();
          ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
          ctx.fill();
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

      // 避开左上角状态栏、顶部中央信息条、右上角雷达与底部技能栏
      const avoidRects = [
        { x1: 0, y1: 0, x2: 280, y2: 185 },
        { x1: w - 210, y1: 0, x2: w, y2: 225 },
        { x1: cx - 175, y1: 0, x2: cx + 175, y2: 90 },
      ];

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
        let gy = U.clamp(cy + sin * t, 96, h - 92);

        // 避开 HUD 角落区域
        for (const r of avoidRects) {
          if (gx > r.x1 - 24 && gx < r.x2 + 24 && gy > r.y1 - 14 && gy < r.y2 + 14) {
            gy = Math.min(h - 96, r.y2 + 26);
          }
        }
        // 与已放置指示器防重叠偏移
        for (let pass = 0; pass < 3; pass++) {
          for (const prev of placed) {
            if (Math.abs(gx - prev.x) < 76 && Math.abs(gy - prev.y) < 34) {
              gy = prev.y + (gy >= cy ? -38 : 38);
              gy = U.clamp(gy, 100, h - 98);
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
        ctx.moveTo(10, 0);
        ctx.lineTo(-7, -7);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-7, 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        const dm = Math.round(g.dist / C.PX_PER_METER);
        ctx.font = '700 11px "Consolas", "Microsoft YaHei UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(0,0,0,0.82)';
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
      const len = 130 * game.camera.zoom;
      const tx = sx + Math.cos(p.torsoAngle) * len;
      const ty = sy + Math.sin(p.torsoAngle) * len;
      ctx.save();
      const grad = ctx.createLinearGradient(sx, sy, tx, ty);
      grad.addColorStop(0, 'rgba(255, 214, 102, 0.0)');
      grad.addColorStop(0.28, 'rgba(255, 214, 102, 0.35)');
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
      ctx.strokeStyle = p.overheated ? '#ff4e32' : heatRatio > 0.7 ? '#ffb347' : 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1.8;
      const gap = 6 + p.muzzleFlash * 55;
      ctx.beginPath();
      ctx.arc(0, 0, gap + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-gap - 11, 0); ctx.lineTo(-gap - 2, 0);
      ctx.moveTo(gap + 2, 0); ctx.lineTo(gap + 11, 0);
      ctx.moveTo(0, -gap - 11); ctx.lineTo(0, -gap - 2);
      ctx.moveTo(0, gap + 2); ctx.lineTo(0, gap + 11);
      ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(0, 0, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },

    // 右上角实时战术雷达
    renderRadar(canvas, game) {
      const ctx = canvas.getContext('2d');
      const size = canvas.width;
      const r = size * 0.5;
      const scale = 0.042; // 雷达视野约 ±2000px (200m)

      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = 'rgba(10, 15, 20, 0.96)';
      ctx.fillRect(0, 0, size, size);

      if (!game.player) return;
      const px = game.player.x;
      const py = game.player.y;

      // 生态底色网格采样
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

      // 同心测距圈与十字线
      ctx.strokeStyle = 'rgba(120, 180, 200, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(r, r, r * 0.4, 0, Math.PI * 2);
      ctx.arc(r, r, r * 0.8, 0, Math.PI * 2);
      ctx.moveTo(0, r); ctx.lineTo(size, r);
      ctx.moveTo(r, 0); ctx.lineTo(r, size);
      ctx.stroke();

      // 探索轨迹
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

      // 周边地标（含未探索边缘提示）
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

      // 航点
      if (game.world.waypoint) {
        const rx = U.clamp(r + (game.world.waypoint.x - px) * scale, 5, size - 5);
        const ry = U.clamp(r + (game.world.waypoint.y - py) * scale, 5, size - 5);
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rx, ry, 5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 敌军红点
      for (const e of game.enemies) {
        const rx = r + (e.x - px) * scale;
        const ry = r + (e.y - py) * scale;
        if (rx < 2 || rx > size - 2 || ry < 2 || ry > size - 2) continue;
        ctx.fillStyle = e.type === 'boss' ? '#ff3b30' : '#ff6b6b';
        ctx.beginPath();
        ctx.arc(rx, ry, e.type === 'boss' ? 4.5 : e.type === 'goliath' ? 3 : 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 扫频线
      const sweep = (game.visualTime * 1.6) % (Math.PI * 2);
      ctx.strokeStyle = 'rgba(76, 212, 240, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r, r);
      ctx.lineTo(r + Math.cos(sweep) * r, r + Math.sin(sweep) * r);
      ctx.stroke();

      // 玩家箭标
      ctx.save();
      ctx.translate(r, r);
      ctx.rotate(game.player.torsoAngle);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-4, -4);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    },

    // 大型交互式战术全图
    renderSectorMap(canvas, game) {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const scale = 0.048; // 每像素 ~20px -> 展示范围约 1500m x 950m
      const cx = game.player ? game.player.x : 0;
      const cy = game.player ? game.player.y : 0;

      ctx.fillStyle = '#0c1014';
      ctx.fillRect(0, 0, w, h);

      // 区块生态底色（未探索区略暗，已探索区高亮）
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

      // 航迹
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

      // 所有已知/视野内的地标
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

      // 航点标记
      if (game.world.waypoint) {
        const wx = w * 0.5 + (game.world.waypoint.x - cx) * scale;
        const wy = h * 0.5 + (game.world.waypoint.y - cy) * scale;
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(wx, wy, 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffd166';
        ctx.fillText('航点', wx, wy - 13);
      }

      // 玩家位置
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#4cd4f0';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // 存下映射参数供点击设置航点
      canvas._mapView = { cx, cy, scale, w, h };
    },
  };

  MG.R = R;
})(window.MG);
