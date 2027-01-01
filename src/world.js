window.MG = window.MG || {};

(function (MG) {
  'use strict';

  const { U, C } = MG;

  class World {
    constructor(seed = 1024) {
      this.seed = seed >>> 0;
      this.w = C.ARENA_W;
      this.h = C.ARENA_H;
      this.halfW = C.HALF_W;
      this.halfH = C.HALF_H;
      this.wallPad = 26;
      this.biome = C.BIOMES[0];
      this.rocks = [];
      this.props = [];
      this.patches = [];
      this.canvas = document.createElement('canvas');
      this.canvas.width = this.w + 160;
      this.canvas.height = this.h + 160;
      this.originX = -this.halfW - 80;
      this.originY = -this.halfH - 80;
      this.dctx = this.canvas.getContext('2d');
      this.setupWaveArena(1);
    }

    setupWaveArena(wave) {
      const bIdx = Math.floor((Math.max(1, wave) - 1) / 4) % C.BIOMES.length;
      this.biome = C.BIOMES[bIdx];
      const rng = U.mulberry32((this.seed + wave * 7919) >>> 0);

      this.rocks = [];
      this.props = [];
      this.patches = [];

      // 少量特殊地面斑块（冰面或熔岩格栅，增添走位趣味但绝不杂乱）
      if (this.biome.id === 'frost' || this.biome.id === 'volcanic') {
        for (let i = 0; i < 2; i++) {
          const px = (i === 0 ? -1 : 1) * (240 + rng() * 200);
          const py = (rng() - 0.5) * 460;
          this.patches.push({
            x: px, y: py,
            rx: 75 + rng() * 40, ry: 52 + rng() * 30,
            angle: rng() * Math.PI,
            kind: this.biome.id === 'frost' ? 'ice' : 'lava',
          });
        }
      }

      // 3~4 块对称感良好的小型掩体岩柱（可挡敌方狙击，不卡走位）
      const rockCount = 3 + (wave % 2);
      for (let i = 0; i < rockCount; i++) {
        const ang = (i / rockCount) * Math.PI * 2 + 0.55 + (rng() - 0.5) * 0.35;
        const dist = 260 + rng() * 210;
        const rx = U.clamp(Math.cos(ang) * dist, -this.halfW + 140, this.halfW - 140);
        const ry = U.clamp(Math.sin(ang) * dist, -this.halfH + 130, this.halfH - 130);
        const rr = 24 + rng() * 12;
        const verts = [];
        const vc = 6 + Math.floor(rng() * 3);
        for (let v = 0; v < vc; v++) {
          const a = (v / vc) * Math.PI * 2 + (rng() - 0.5) * 0.22;
          const rad = rr * (0.82 + rng() * 0.26);
          verts.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad });
        }
        this.rocks.push({ x: rx, y: ry, r: rr, verts });
      }

      // 战场互动物：爆裂油桶、冰冻罐、补给木箱（打爆掉回血晶石或炸一片怪！）
      let pid = 1;
      const propCount = 5;
      for (let i = 0; i < propCount; i++) {
        for (let tries = 0; tries < 10; tries++) {
          const px = (rng() - 0.5) * (this.w - 220);
          const py = (rng() - 0.5) * (this.h - 200);
          if (Math.hypot(px, py) < 150) continue;
          let hit = false;
          for (const r of this.rocks) {
            if (U.dist(px, py, r.x, r.y) < r.r + 48) { hit = true; break; }
          }
          if (hit) continue;
          const roll = rng();
          const kind = roll < 0.38 ? 'barrel' : roll < 0.62 ? 'cryo' : 'supply_crate';
          this.props.push({
            id: pid++,
            kind,
            x: px, y: py,
            r: kind === 'supply_crate' ? 19 : 15,
            w: 36, h: 28,
            hp: kind === 'supply_crate' ? 24 + wave * 3 : 16 + wave * 2,
            maxHp: kind === 'supply_crate' ? 24 + wave * 3 : 16 + wave * 2,
            hitFlash: 0,
            angle: 0,
          });
          break;
        }
      }

      this.bakeArenaCanvas(rng);
    }

    bakeArenaCanvas(rng) {
      const ctx = this.dctx;
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      const ox = -this.originX; // (0,0) 在画布上的像素坐标
      const oy = -this.originY;
      const b = this.biome;

      // 场外深色装甲围墙底色
      ctx.fillStyle = b.bgOuter;
      ctx.fillRect(0, 0, cw, ch);

      const ax = ox - this.halfW;
      const ay = oy - this.halfH;

      // 竞技场主地面：柔和棋盘大砖 + 干净哑光质感（高对比度衬托角色与子弹）
      ctx.fillStyle = b.groundA;
      ctx.fillRect(ax, ay, this.w, this.h);

      const tile = 95;
      for (let ty = 0; ty < this.h; ty += tile) {
        for (let tx = 0; tx < this.w; tx += tile) {
          const tw = Math.min(tile, this.w - tx);
          const th = Math.min(tile, this.h - ty);
          if (((Math.floor(tx / tile) + Math.floor(ty / tile)) & 1) === 1) {
            ctx.fillStyle = b.groundB;
            ctx.globalAlpha = 0.34;
            ctx.fillRect(ax + tx, ay + ty, tw, th);
          }
        }
      }
      ctx.globalAlpha = 1;

      // 极其克制的自然小碎石与地面细节（绝不抢戏）
      for (let i = 0; i < 110; i++) {
        const px = ax + 24 + rng() * (this.w - 48);
        const py = ay + 24 + rng() * (this.h - 48);
        const sz = 2 + rng() * 3.8;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.07)';
        ctx.beginPath();
        ctx.ellipse(px, py, sz, sz * 0.7, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }

      // 地砖细缝
      ctx.strokeStyle = b.tileLine;
      ctx.lineWidth = 1.2;
      for (let tx = tile; tx < this.w; tx += tile) {
        ctx.beginPath();
        ctx.moveTo(ax + tx, ay);
        ctx.lineTo(ax + tx, ay + this.h);
        ctx.stroke();
      }
      for (let ty = tile; ty < this.h; ty += tile) {
        ctx.beginPath();
        ctx.moveTo(ax, ay + ty);
        ctx.lineTo(ax + this.w, ay + ty);
        ctx.stroke();
      }

      // 场地中央低调战术起降徽记环
      ctx.save();
      ctx.translate(ox, oy);
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 110, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([16, 12]);
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 92, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // 特殊生态斑块
      for (const p of this.patches) {
        ctx.save();
        ctx.translate(ox + p.x, oy + p.y);
        ctx.rotate(p.angle);
        if (p.kind === 'lava') {
          const gr = ctx.createRadialGradient(0, 0, 6, 0, 0, p.rx);
          gr.addColorStop(0, 'rgba(255, 210, 110, 0.85)');
          gr.addColorStop(0.5, 'rgba(235, 92, 28, 0.72)');
          gr.addColorStop(1, 'rgba(50, 22, 18, 0)');
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'ice') {
          ctx.fillStyle = 'rgba(210, 240, 255, 0.36)';
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // 四周醒目的重工装甲边界墙 + 黄黑警示带 + 内侧阴影（一眼看清地图边界！）
      ctx.strokeStyle = 'rgba(0,0,0,0.42)';
      ctx.lineWidth = 18;
      ctx.strokeRect(ax + 9, ay + 9, this.w - 18, this.h - 18);

      // 边界厚墙框
      const wallT = 24;
      ctx.fillStyle = b.wallFill;
      ctx.fillRect(ax - wallT, ay - wallT, this.w + wallT * 2, wallT);
      ctx.fillRect(ax - wallT, ay + this.h, this.w + wallT * 2, wallT);
      ctx.fillRect(ax - wallT, ay, wallT, this.h);
      ctx.fillRect(ax + this.w, ay, wallT, this.h);

      // 墙顶亮面与粗黑描边
      ctx.strokeStyle = b.wallTop;
      ctx.lineWidth = 6;
      ctx.strokeRect(ax - wallT * 0.5, ay - wallT * 0.5, this.w + wallT, this.h + wallT);

      // 警戒激光内框线
      ctx.strokeStyle = b.accent;
      ctx.lineWidth = 3.2;
      ctx.strokeRect(ax, ay, this.w, this.h);
      ctx.strokeStyle = '#111418';
      ctx.lineWidth = 3;
      ctx.strokeRect(ax - wallT, ay - wallT, this.w + wallT * 2, this.h + wallT * 2);

      // 四角重型激光柱墩
      const corners = [
        [ax, ay], [ax + this.w, ay],
        [ax, ay + this.h], [ax + this.w, ay + this.h],
      ];
      for (const [cx, cy] of corners) {
        ctx.fillStyle = '#262b33';
        ctx.strokeStyle = '#111418';
        ctx.lineWidth = 3;
        ctx.fillRect(cx - 18, cy - 18, 36, 36);
        ctx.strokeRect(cx - 18, cy - 18, 36, 36);
        ctx.fillStyle = b.accent;
        ctx.beginPath();
        ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    sampleSurfaceAt(wx, wy) {
      for (const p of this.patches) {
        const dx = wx - p.x;
        const dy = wy - p.y;
        const cos = Math.cos(-p.angle);
        const sin = Math.sin(-p.angle);
        const lx = dx * cos - dy * sin;
        const ly = dx * sin + dy * cos;
        if ((lx * lx) / (p.rx * p.rx) + (ly * ly) / (p.ry * p.ry) <= 1) {
          return p.kind;
        }
      }
      return 'normal';
    }

    // 限制实体在有限竞技场边界内并推离岩柱/箱子
    resolveObstacles(entity) {
      const er = entity.radius || 16;
      const maxX = this.halfW - er - 6;
      const maxY = this.halfH - er - 6;
      entity.x = U.clamp(entity.x, -maxX, maxX);
      entity.y = U.clamp(entity.y, -maxY, maxY);

      for (const r of this.rocks) {
        const dx = entity.x - r.x;
        const dy = entity.y - r.y;
        const minD = er + r.r;
        const d2 = dx * dx + dy * dy;
        if (d2 < minD * minD) {
          const d = Math.sqrt(d2) || 0.001;
          const push = minD - d;
          entity.x += (dx / d) * push;
          entity.y += (dy / d) * push;
        }
      }
      for (const p of this.props) {
        const dx = entity.x - p.x;
        const dy = entity.y - p.y;
        const minD = er + p.r;
        const d2 = dx * dx + dy * dy;
        if (d2 < minD * minD) {
          const d = Math.sqrt(d2) || 0.001;
          const push = minD - d;
          entity.x += (dx / d) * push;
          entity.y += (dy / d) * push;
        }
      }
      entity.x = U.clamp(entity.x, -maxX, maxX);
      entity.y = U.clamp(entity.y, -maxY, maxY);
    }

    isPointBlocked(wx, wy, pad = 28) {
      if (Math.abs(wx) > this.halfW - pad || Math.abs(wy) > this.halfH - pad) return true;
      for (const r of this.rocks) {
        if (U.dist(wx, wy, r.x, r.y) < r.r + pad) return true;
      }
      return false;
    }

    raycastRock(ox, oy, angle, maxDist) {
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      let best = maxDist;
      // 与四面边界墙求交
      if (dx > 0.001) best = Math.min(best, (this.halfW - ox) / dx);
      else if (dx < -0.001) best = Math.min(best, (-this.halfW - ox) / dx);
      if (dy > 0.001) best = Math.min(best, (this.halfH - oy) / dy);
      else if (dy < -0.001) best = Math.min(best, (-this.halfH - oy) / dy);

      for (const r of this.rocks) {
        const fx = r.x - ox;
        const fy = r.y - oy;
        const proj = fx * dx + fy * dy;
        if (proj < -r.r || proj > best + r.r) continue;
        const perpSq = fx * fx + fy * fy - proj * proj;
        const radSq = r.r * r.r;
        if (perpSq >= radSq) continue;
        const thc = Math.sqrt(radSq - perpSq);
        const t0 = proj - thc;
        if (t0 > 0 && t0 < best) best = t0;
      }
      return Math.max(10, best);
    }

    stampScorch(wx, wy, radius, alpha = 0.42) {
      const lx = wx - this.originX;
      const ly = wy - this.originY;
      const g = this.dctx.createRadialGradient(lx, ly, radius * 0.1, lx, ly, radius);
      g.addColorStop(0, `rgba(18, 14, 12, ${alpha})`);
      g.addColorStop(0.6, `rgba(34, 26, 22, ${alpha * 0.45})`);
      g.addColorStop(1, 'rgba(34, 26, 22, 0)');
      this.dctx.fillStyle = g;
      this.dctx.beginPath();
      this.dctx.arc(lx, ly, radius, 0, Math.PI * 2);
      this.dctx.fill();
    }

    stampFootprint(wx, wy, angle, size = 7) {
      const ctx = this.dctx;
      ctx.save();
      ctx.translate(wx - this.originX, wy - this.originY);
      ctx.rotate(angle);
      ctx.fillStyle = 'rgba(18, 16, 14, 0.18)';
      ctx.fillRect(-size * 0.7, -size * 0.45, size * 1.4, size * 0.9);
      ctx.restore();
    }
  }

  MG.World = World;
})(window.MG);
