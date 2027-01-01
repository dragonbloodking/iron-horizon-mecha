window.MG = window.MG || {};

(function (MG) {
  'use strict';

  const { U, C } = MG;
  const CS = C.CHUNK_SIZE;

  class World {
    constructor(seed) {
      this.seed = seed >>> 0;
      this.chunks = new Map();       // 活跃区块缓存（含离屏地形画布与实体）
      this.chunkState = new Map();   // 轻量持久化差异（已摧毁、已占领、已击杀领主等）
      this.discovered = new Set();   // 已探索区块坐标键
      this.knownPois = new Map();    // 雷达/中继发现的重要地标
      this.crumbTrail = [];          // 玩家探索足迹
      this.lastCrumbX = 0;
      this.lastCrumbY = 0;
      this.waypoint = null;          // 玩家地图航点 { x, y }
      this.frameTick = 0;
      this.grainPattern = this.buildGrainTile();
    }

    // 预生成无缝细颗粒微纹理，大幅提升地面材质质感且零帧率负担
    buildGrainTile() {
      const c = document.createElement('canvas');
      c.width = 160;
      c.height = 160;
      const g = c.getContext('2d');
      const rng = U.mulberry32(90210);
      for (let i = 0; i < 1600; i++) {
        const x = rng() * 160;
        const y = rng() * 160;
        const s = 0.8 + rng() * 1.9;
        g.fillStyle = rng() > 0.48 ? 'rgba(255,255,255,0.065)' : 'rgba(0,0,0,0.085)';
        g.fillRect(x, y, s, s);
      }
      // 细微斜向风蚀划痕
      g.strokeStyle = 'rgba(0,0,0,0.04)';
      g.lineWidth = 1;
      for (let i = 0; i < 24; i++) {
        const x = rng() * 160;
        const y = rng() * 160;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 12 + rng() * 20, y + 4 + rng() * 8);
        g.stroke();
      }
      return c;
    }

    key(cx, cy) {
      return `${cx},${cy}`;
    }

    getState(cx, cy) {
      const k = this.key(cx, cy);
      let st = this.chunkState.get(k);
      if (!st) {
        st = {
          destroyed: new Set(),
          poiDone: false,
          spawned: false,
          bossDead: false,
          bossSpawned: false,
        };
        this.chunkState.set(k, st);
      }
      return st;
    }

    // 确定性连续生态群落判断
    getBiomeAt(wx, wy) {
      const dist = Math.hypot(wx, wy);
      // 基地周围保证铁锈荒原（温暖清晰的新手起降区）
      if (dist < 1150) return C.BIOMES.rustland;
      // 外环高危区（3200m+）逐渐涌现黑曜核心
      const warpX = U.fbm2(wx * 0.00022, wy * 0.00022, this.seed + 17, 2) * 900;
      const warpY = U.fbm2(wx * 0.00022 + 5.2, wy * 0.00022 + 1.3, this.seed + 91, 2) * 900;
      const n1 = U.fbm2((wx + warpX) * 0.00021, (wy + warpY) * 0.00021, this.seed + 307, 3);
      const n2 = U.fbm2((wx - warpY) * 0.00018 + 9.4, (wy + warpX) * 0.00018 - 4.1, this.seed + 709, 2);

      if (dist > 4400 && n2 > 0.56) return C.BIOMES.obsidian;
      if (n1 < 0.36) return C.BIOMES.frost;
      if (n1 > 0.64) return C.BIOMES.volcanic;
      if (n2 > 0.56) return C.BIOMES.overgrown;
      return C.BIOMES.rustland;
    }

    getBiomeColorBlended(wx, wy) {
      return this.getBiomeAt(wx, wy).mapColor;
    }

    // 计算当前位置 + 时间 的综合威胁等级
    getThreatLevel(wx, wy, elapsedSec, relaysCaptured) {
      const distMeters = Math.hypot(wx, wy) / C.PX_PER_METER;
      const val = 1 + distMeters / 360 + elapsedSec / 170 + relaysCaptured * 0.35;
      return Math.max(1, Math.floor(val));
    }

    getChunk(cx, cy, game) {
      const k = this.key(cx, cy);
      let chunk = this.chunks.get(k);
      if (chunk) {
        chunk.lastUsed = this.frameTick;
        return chunk;
      }
      chunk = this.generateChunk(cx, cy, game);
      this.chunks.set(k, chunk);
      this.pruneChunks();
      return chunk;
    }

    pruneChunks() {
      if (this.chunks.size <= C.MAX_CACHED_CHUNKS) return;
      const entries = Array.from(this.chunks.entries());
      entries.sort((a, b) => a[1].lastUsed - b[1].lastUsed);
      const removeCount = this.chunks.size - C.MAX_CACHED_CHUNKS + 8;
      for (let i = 0; i < removeCount; i++) {
        this.chunks.delete(entries[i][0]);
      }
    }

    markDiscovered(wx, wy, radiusChunks = 1) {
      const cx0 = Math.floor(wx / CS);
      const cy0 = Math.floor(wy / CS);
      for (let dy = -radiusChunks; dy <= radiusChunks; dy++) {
        for (let dx = -radiusChunks; dx <= radiusChunks; dx++) {
          const cx = cx0 + dx;
          const cy = cy0 + dy;
          const k = this.key(cx, cy);
          if (!this.discovered.has(k)) {
            this.discovered.add(k);
            // 扫描到重要地标时记录到地图
            const poi = this.predictPoi(cx, cy);
            if (poi) {
              this.knownPois.set(k, { ...poi, cx, cy, key: k });
            }
          }
        }
      }

      if (U.dist(wx, wy, this.lastCrumbX, this.lastCrumbY) > 110) {
        this.lastCrumbX = wx;
        this.lastCrumbY = wy;
        this.crumbTrail.push({ x: wx, y: wy });
        if (this.crumbTrail.length > 500) this.crumbTrail.shift();
      }
    }

    // 确定性预测某区块是否有 POI（供全图/雷达远距探测使用）
    predictPoi(cx, cy) {
      if (cx === 0 && cy === 0) {
        return { type: 'base', x: 0, y: 0, name: '降落基地' };
      }
      const distChunks = Math.hypot(cx, cy);
      const worldX = (cx + 0.5) * CS;
      const worldY = (cy + 0.5) * CS;

      // 领主巢穴：按 6x6 大格确定性分布，避免重叠，外围稳定刷新
      const bx = Math.floor((cx + 3) / 6);
      const by = Math.floor((cy + 3) / 6);
      const bossTargetCx = bx * 6 + Math.floor(U.hash2(bx, by, this.seed + 911) * 4) - 2;
      const bossTargetCy = by * 6 + Math.floor(U.hash2(bx, by, this.seed + 919) * 4) - 2;
      if (cx === bossTargetCx && cy === bossTargetCy && distChunks >= 2.2) {
        const tier = Math.max(1, Math.floor(distChunks / 2.2));
        return { type: 'boss', x: worldX, y: worldY, name: C.BOSS_NAMES[(Math.abs(bx * 7 + by * 13) + tier) % C.BOSS_NAMES.length], tier };
      }

      // 常规地标（保证每片区域都有探索目标）
      const r = U.hash2(cx, cy, this.seed + 443);
      if (distChunks >= 1.1 && r < 0.095) {
        return { type: 'relay', x: worldX, y: worldY, name: '信号中继塔' };
      }
      if (distChunks >= 1.0 && r >= 0.095 && r < 0.195) {
        return { type: 'outpost', x: worldX, y: worldY, name: '采矿据点' };
      }
      if (distChunks >= 0.9 && r >= 0.195 && r < 0.285) {
        return { type: 'supply', x: worldX, y: worldY, name: '空投补给仓' };
      }
      if (distChunks >= 1.3 && r >= 0.285 && r < 0.345) {
        return { type: 'wreck', x: worldX, y: worldY, name: '机甲残骸' };
      }
      return null;
    }

    // 主动扫描大范围区块地标（中继塔捕获后触发）
    revealRadius(wx, wy, radiusChunks = 6) {
      const cx0 = Math.floor(wx / CS);
      const cy0 = Math.floor(wy / CS);
      let found = 0;
      for (let dy = -radiusChunks; dy <= radiusChunks; dy++) {
        for (let dx = -radiusChunks; dx <= radiusChunks; dx++) {
          if (dx * dx + dy * dy > radiusChunks * radiusChunks) continue;
          const cx = cx0 + dx;
          const cy = cy0 + dy;
          const k = this.key(cx, cy);
          this.discovered.add(k);
          const poi = this.predictPoi(cx, cy);
          if (poi && !this.knownPois.has(k)) {
            this.knownPois.set(k, { ...poi, cx, cy, key: k });
            found++;
          }
        }
      }
      return found;
    }

    generateChunk(cx, cy, game) {
      const seed = Math.floor(U.hash2(cx, cy, this.seed + 1337) * 4294967295);
      const rng = U.mulberry32(seed);
      const ox = cx * CS;
      const oy = cy * CS;
      const centerX = ox + CS * 0.5;
      const centerY = oy + CS * 0.5;
      const biome = this.getBiomeAt(centerX, centerY);
      const st = this.getState(cx, cy);
      const poiMeta = this.predictPoi(cx, cy);

      const chunk = {
        cx,
        cy,
        key: this.key(cx, cy),
        ox,
        oy,
        biome,
        rocks: [],
        props: [],
        patches: [], // 冰面 / 熔岩裂隙 / 水洼
        poi: null,
        lastUsed: this.frameTick,
        canvas: null,
        dctx: null,
      };

      // 生成特殊地貌斑块（裂隙/冰面/水洼）
      const patchCount = biome.id === 'volcanic' || biome.id === 'frost' ? 3 : 2;
      for (let i = 0; i < patchCount; i++) {
        const px = ox + 100 + rng() * (CS - 200);
        const py = oy + 100 + rng() * (CS - 200);
        if (Math.hypot(px, py) < 280) continue;
        chunk.patches.push({
          x: px,
          y: py,
          rx: 52 + rng() * 68,
          ry: 36 + rng() * 48,
          angle: rng() * Math.PI,
          kind: biome.id === 'volcanic' ? 'lava' : biome.id === 'frost' ? 'ice' : biome.id === 'overgrown' ? 'water' : 'crater',
        });
      }

      // 构建地标
      if (poiMeta) {
        chunk.poi = {
          ...poiMeta,
          cx,
          cy,
          key: chunk.key,
          progress: st.poiDone ? 1 : 0,
          done: st.poiDone,
          waveTimer: 0,
          radius: poiMeta.type === 'relay' ? 128 : poiMeta.type === 'boss' ? 230 : 95,
        };
      }

      const isClear = (x, y, pad) => {
        // 基地安全起降平台
        if (Math.hypot(x, y) < 250 + pad) return false;
        // 避开 POI 核心
        if (chunk.poi) {
          const safeR = chunk.poi.type === 'boss' ? 230 : chunk.poi.type === 'relay' ? 145 : chunk.poi.type === 'outpost' ? 135 : 95;
          if (U.dist(x, y, chunk.poi.x, chunk.poi.y) < safeR + pad) return false;
        }
        // 避开已有岩石
        for (const r of chunk.rocks) {
          if (U.dist(x, y, r.x, r.y) < r.r + pad + 26) return false;
        }
        return true;
      };

      // 岩石掩体（不可摧毁，提供战术遮挡）
      const rockCount = chunk.poi && chunk.poi.type === 'boss' ? 4 : Math.floor(2 + rng() * 4);
      for (let i = 0; i < rockCount; i++) {
        const rr = 26 + rng() * 34;
        for (let tries = 0; tries < 10; tries++) {
          const rx = ox + 64 + rng() * (CS - 128);
          const ry = oy + 64 + rng() * (CS - 128);
          if (isClear(rx, ry, rr)) {
            const verts = [];
            const vc = 6 + Math.floor(rng() * 4);
            for (let v = 0; v < vc; v++) {
              const a = (v / vc) * Math.PI * 2 + (rng() - 0.5) * 0.28;
              const rad = rr * (0.78 + rng() * 0.34);
              verts.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad });
            }
            chunk.rocks.push({
              x: rx,
              y: ry,
              r: rr,
              verts,
              height: 14 + rng() * 14,
              seed: rng(),
            });
            break;
          }
        }
      }

      // Boss 场地环绕几根石柱（可绕柱躲狙击/激光）
      if (chunk.poi && chunk.poi.type === 'boss') {
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          const rx = chunk.poi.x + Math.cos(a) * 195;
          const ry = chunk.poi.y + Math.sin(a) * 195;
          const rr = 26;
          const verts = [];
          for (let v = 0; v < 6; v++) {
            const va = (v / 6) * Math.PI * 2;
            verts.push({ x: Math.cos(va) * rr, y: Math.sin(va) * rr });
          }
          chunk.rocks.push({ x: rx, y: ry, r: rr, verts, height: 22, seed: i * 0.23 });
        }
      }

      // 可摧毁掩体/道具（货柜、燃油桶、低温罐、路障）
      let pid = 0;
      const pushProp = (prop) => {
        const id = pid++;
        if (st.destroyed.has(id)) return;
        prop.id = id;
        prop.chunkKey = chunk.key;
        prop.maxHp = prop.hp;
        prop.hitFlash = 0;
        chunk.props.push(prop);
      };

      const propCount = 5 + Math.floor(rng() * 5);
      for (let i = 0; i < propCount; i++) {
        const px = ox + 56 + rng() * (CS - 112);
        const py = oy + 56 + rng() * (CS - 112);
        if (Math.hypot(px, py) < 200) continue;
        let hitRock = false;
        for (const r of chunk.rocks) {
          if (U.dist(px, py, r.x, r.y) < r.r + 34) { hitRock = true; break; }
        }
        if (hitRock) continue;
        if (chunk.poi && U.dist(px, py, chunk.poi.x, chunk.poi.y) < 70) continue;

        const roll = rng();
        if (roll < 0.34) {
          // 爆裂燃油桶
          pushProp({
            kind: 'barrel',
            x: px, y: py, r: 14, hp: 22, angle: rng() * Math.PI * 2,
          });
        } else if (roll < 0.5 && (biome.id === 'frost' || rng() < 0.35)) {
          // 低温冷冻罐（打爆释放冰冻 EMP）
          pushProp({
            kind: 'cryo',
            x: px, y: py, r: 14, hp: 24, angle: rng() * Math.PI * 2,
          });
        } else if (roll < 0.8) {
          // 工业集装箱
          pushProp({
            kind: 'crate',
            x: px, y: py, r: 22, w: 46, h: 24, hp: 58, angle: Math.floor(rng() * 4) * (Math.PI / 4),
            tint: ['#4c6a80', '#8d563c', '#5b6e52', '#7a6845'][Math.floor(rng() * 4)],
          });
        } else {
          // 废弃金属路障
          pushProp({
            kind: 'barricade',
            x: px, y: py, r: 18, w: 38, h: 14, hp: 48, angle: rng() * Math.PI,
          });
        }
      }

      // 地标周边布设特色道具
      if (chunk.poi && chunk.poi.type === 'outpost') {
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + 0.35;
          pushProp({
            kind: i % 2 === 0 ? 'barrel' : 'crate',
            x: chunk.poi.x + Math.cos(a) * 86,
            y: chunk.poi.y + Math.sin(a) * 86,
            r: i % 2 === 0 ? 14 : 21,
            w: 42, h: 22,
            hp: i % 2 === 0 ? 22 : 52,
            angle: a + Math.PI / 2,
            tint: '#8a5d2e',
          });
        }
      } else if (chunk.poi && chunk.poi.type === 'supply' && !st.poiDone) {
        pushProp({
          kind: 'supply_pod',
          x: chunk.poi.x,
          y: chunk.poi.y,
          r: 22,
          hp: 40,
          angle: 0,
        });
      } else if (chunk.poi && chunk.poi.type === 'wreck' && !st.poiDone) {
        pushProp({
          kind: 'wreck',
          x: chunk.poi.x,
          y: chunk.poi.y,
          r: 26,
          hp: 55,
          angle: rng() * Math.PI * 2,
        });
      }

      // 如果有游戏实例且本区块首次刷怪，生成地标守军/巡逻队
      if (game && !st.spawned) {
        st.spawned = true;
        this.spawnChunkEnemies(chunk, game, rng, st);
      }

      // 预渲染离屏地形贴图（60fps 极速滚动）
      chunk.canvas = this.bakeTerrainCanvas(chunk, rng);
      chunk.dctx = chunk.canvas.getContext('2d');

      return chunk;
    }

    spawnChunkEnemies(chunk, game, rng, st) {
      const dist = Math.hypot(chunk.ox + CS * 0.5, chunk.oy + CS * 0.5);
      // 基地起降区扩大安全范围，避免开局原地挂机立刻遇袭
      if (dist < 640) return;

      const threat = this.getThreatLevel(chunk.ox + CS * 0.5, chunk.oy + CS * 0.5, game.elapsed, game.relaysCaptured);

      if (chunk.poi && chunk.poi.type === 'outpost' && !st.poiDone) {
        // 迫击炮台 + 护卫小队
        for (let i = 0; i < 2; i++) {
          const a = i * Math.PI + rng() * 0.5;
          game.spawnEnemy('turret', chunk.poi.x + Math.cos(a) * 112, chunk.poi.y + Math.sin(a) * 112, threat);
        }
        game.spawnEnemy('raider', chunk.poi.x + 56, chunk.poi.y - 45, threat);
        game.spawnEnemy(threat >= 3 ? 'lancer' : 'drone', chunk.poi.x - 56, chunk.poi.y + 45, threat);
        return;
      }

      if (chunk.poi && chunk.poi.type === 'relay' && !st.poiDone) {
        game.spawnEnemy('turret', chunk.poi.x + 120, chunk.poi.y, threat);
        game.spawnEnemy('drone', chunk.poi.x - 95, chunk.poi.y - 70, threat);
        game.spawnEnemy('raider', chunk.poi.x - 95, chunk.poi.y + 70, threat);
        return;
      }

      if (chunk.poi && chunk.poi.type === 'boss' && !st.bossDead) {
        // 靠近后才正式激活领主，避免隔太远就触发
        return;
      }

      // 普通巡逻队
      if (rng() < 0.72) {
        const count = 1 + Math.floor(rng() * (1 + Math.min(3, threat * 0.4)));
        const ex0 = chunk.ox + 120 + rng() * (CS - 240);
        const ey0 = chunk.oy + 120 + rng() * (CS - 240);
        for (let i = 0; i < count; i++) {
          const roll = rng();
          let type = 'drone';
          if (threat >= 4 && roll > 0.88) type = 'goliath';
          else if (threat >= 2 && roll > 0.7) type = 'lancer';
          else if (roll > 0.46) type = 'raider';
          else if (roll > 0.28) type = 'beetle';
          const a = rng() * Math.PI * 2;
          const ex = ex0 + Math.cos(a) * (26 + i * 22);
          const ey = ey0 + Math.sin(a) * (26 + i * 22);
          if (!this.isInsideRock(ex, ey, 26, chunk)) {
            game.spawnEnemy(type, ex, ey, threat);
          }
        }
      }
    }

    isInsideRock(x, y, pad, chunk) {
      for (const r of chunk.rocks) {
        if (U.dist(x, y, r.x, r.y) < r.r + pad) return true;
      }
      return false;
    }

    bakeTerrainCanvas(chunk, rng) {
      const c = document.createElement('canvas');
      c.width = CS;
      c.height = CS;
      const ctx = c.getContext('2d');
      const b = chunk.biome;

      // 1. 平滑无缝连续生态底色（81x81 采样边缘顶点，确保相邻区块边缘像素完全一致、零接缝！）
      const lowRes = 81;
      const low = document.createElement('canvas');
      low.width = lowRes;
      low.height = lowRes;
      const lctx = low.getContext('2d');
      const img = lctx.createImageData(lowRes, lowRes);
      const data = img.data;
      const stepPx = CS / (lowRes - 1);

      for (let py = 0; py < lowRes; py++) {
        for (let px = 0; px < lowRes; px++) {
          const wx = chunk.ox + px * stepPx;
          const wy = chunk.oy + py * stepPx;
          const lb = this.getBiomeAt(wx, wy);
          const n1 = U.fbm2(wx * 0.0038, wy * 0.0038, this.seed + 55, 3);
          const n2 = U.valueNoise2(wx * 0.015, wy * 0.015, this.seed + 199);
          const colA = U.hexToRgb(lb.groundA);
          const colB = U.hexToRgb(lb.groundB);
          const colP = U.hexToRgb(lb.patch);
          const colD = U.hexToRgb(lb.deep || lb.groundB);

          let r = U.lerp(colB[0], colA[0], U.clamp(n1 * 1.15, 0, 1));
          let g = U.lerp(colB[1], colA[1], U.clamp(n1 * 1.15, 0, 1));
          let bl = U.lerp(colB[2], colA[2], U.clamp(n1 * 1.15, 0, 1));
          // 高光沙丘/雪堆/亮苔
          if (n1 > 0.62) {
            const t = U.clamp((n1 - 0.62) * 2.1, 0, 0.55);
            r = U.lerp(r, colP[0], t);
            g = U.lerp(g, colP[1], t);
            bl = U.lerp(bl, colP[2], t);
          } else if (n1 < 0.34) {
            const t = U.clamp((0.34 - n1) * 1.9, 0, 0.45);
            r = U.lerp(r, colD[0], t);
            g = U.lerp(g, colD[1], t);
            bl = U.lerp(bl, colD[2], t);
          }
          // 柔和细碎起伏阴影
          const shade = (n2 - 0.5) * 18;
          const idx = (py * lowRes + px) * 4;
          data[idx] = U.clamp(r + shade, 0, 255);
          data[idx + 1] = U.clamp(g + shade, 0, 255);
          data[idx + 2] = U.clamp(bl + shade, 0, 255);
          data[idx + 3] = 255;
        }
      }
      lctx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(low, 0, 0, CS, CS);

      // 2. 生态特色地貌纹理绘制（风蚀沙纹 / 岩浆裂脉 / 冰裂 / 混凝土废墟 / 黑曜装甲板）
      if (b.id === 'rustland') {
        // 斜向风蚀沙丘波纹（高光脊 + 背阴面）
        for (let i = 0; i < 16; i++) {
          const sx = rng() * CS;
          const sy = rng() * CS;
          const len = 70 + rng() * 140;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(-0.35 + (rng() - 0.5) * 0.2);
          ctx.strokeStyle = 'rgba(255, 228, 178, 0.14)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-len * 0.5, 0);
          ctx.quadraticCurveTo(0, -10, len * 0.5, 0);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(65, 42, 20, 0.16)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(-len * 0.5, 4);
          ctx.quadraticCurveTo(0, -6, len * 0.5, 4);
          ctx.stroke();
          ctx.restore();
        }
        // 半埋锈蚀钢板/工字梁残迹
        for (let i = 0; i < 3; i++) {
          const mx = 60 + rng() * (CS - 120);
          const my = 60 + rng() * (CS - 120);
          ctx.save();
          ctx.translate(mx, my);
          ctx.rotate(rng() * Math.PI);
          ctx.fillStyle = 'rgba(72, 54, 42, 0.42)';
          ctx.fillRect(-34, -8, 68, 16);
          ctx.strokeStyle = 'rgba(195, 118, 56, 0.32)';
          ctx.lineWidth = 2;
          ctx.strokeRect(-34, -8, 68, 16);
          ctx.fillStyle = 'rgba(235, 170, 82, 0.22)';
          ctx.fillRect(-26, -8, 8, 16);
          ctx.fillRect(-10, -8, 8, 16);
          ctx.restore();
        }
        // 干裂荒原龟裂纹
        for (let i = 0; i < 5; i++) {
          let fx = rng() * CS;
          let fy = rng() * CS;
          ctx.strokeStyle = 'rgba(54, 34, 18, 0.26)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(fx, fy);
          for (let s = 0; s < 5; s++) {
            fx += (rng() - 0.5) * 44;
            fy += (rng() - 0.5) * 44;
            ctx.lineTo(fx, fy);
          }
          ctx.stroke();
        }
      } else if (b.id === 'frost') {
        // 冰原雪坡与深蓝冰裂
        for (let i = 0; i < 12; i++) {
          ctx.save();
          ctx.translate(rng() * CS, rng() * CS);
          ctx.rotate(rng() * Math.PI);
          const rx = 50 + rng() * 90;
          const ry = 18 + rng() * 34;
          const g = ctx.createLinearGradient(-rx, -ry, rx, ry);
          g.addColorStop(0, 'rgba(240, 250, 255, 0.28)');
          g.addColorStop(1, 'rgba(55, 90, 120, 0.16)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        for (let i = 0; i < 6; i++) {
          let fx = rng() * CS;
          let fy = rng() * CS;
          ctx.strokeStyle = 'rgba(215, 244, 255, 0.45)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(fx, fy);
          for (let s = 0; s < 4; s++) {
            fx += (rng() - 0.5) * 60;
            fy += (rng() - 0.5) * 60;
            ctx.lineTo(fx, fy);
          }
          ctx.stroke();
        }
      } else if (b.id === 'volcanic') {
        // 分支熔岩裂脉（暗红光晕 + 炽亮岩芯）
        for (let i = 0; i < 5; i++) {
          let fx = rng() * CS;
          let fy = rng() * CS;
          const pts = [{ x: fx, y: fy }];
          for (let s = 0; s < 6; s++) {
            fx += (rng() - 0.5) * 70;
            fy += (rng() - 0.5) * 70;
            pts.push({ x: fx, y: fy });
          }
          ctx.strokeStyle = 'rgba(255, 78, 22, 0.28)';
          ctx.lineWidth = 7;
          ctx.lineCap = 'round';
          ctx.beginPath();
          pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255, 198, 92, 0.65)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      } else if (b.id === 'overgrown') {
        // 碎裂混凝土板残骸与苔藓植被簇
        for (let i = 0; i < 5; i++) {
          ctx.save();
          ctx.translate(rng() * CS, rng() * CS);
          ctx.rotate(Math.floor(rng() * 4) * 0.12);
          const rw = 64 + rng() * 64;
          const rh = 44 + rng() * 54;
          ctx.fillStyle = 'rgba(110, 120, 112, 0.34)';
          ctx.fillRect(-rw * 0.5, -rh * 0.5, rw, rh);
          ctx.strokeStyle = 'rgba(30, 44, 30, 0.32)';
          ctx.lineWidth = 2;
          ctx.strokeRect(-rw * 0.5, -rh * 0.5, rw, rh);
          ctx.restore();
        }
        // 灌木丛团（带阴影与顶层亮叶）
        for (let i = 0; i < 18; i++) {
          const bx = rng() * CS;
          const by = rng() * CS;
          const br = 8 + rng() * 14;
          ctx.fillStyle = 'rgba(18, 28, 16, 0.25)';
          ctx.beginPath(); ctx.arc(bx + 3, by + 4, br, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#385733';
          ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#5f8a4f';
          ctx.beginPath(); ctx.arc(bx - br * 0.25, by - br * 0.25, br * 0.68, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(165, 224, 130, 0.45)';
          ctx.beginPath(); ctx.arc(bx - br * 0.32, by - br * 0.32, br * 0.36, 0, Math.PI * 2); ctx.fill();
        }
      } else if (b.id === 'obsidian') {
        // 黑曜精密六角装甲地板 + 金色导能槽
        ctx.strokeStyle = 'rgba(160, 195, 255, 0.14)';
        ctx.lineWidth = 1.4;
        const stepHex = 80;
        for (let gy = 0; gy <= CS; gy += stepHex) {
          for (let gx = 0; gx <= CS; gx += stepHex) {
            ctx.strokeRect(gx + 3, gy + 3, stepHex - 6, stepHex - 6);
            if ((gx + gy) % 160 === 0) {
              ctx.fillStyle = 'rgba(255, 209, 102, 0.08)';
              ctx.fillRect(gx + 10, gy + 10, stepHex - 20, stepHex - 20);
            }
          }
        }
        ctx.strokeStyle = 'rgba(255, 209, 102, 0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, CS * 0.5); ctx.lineTo(CS, CS * 0.5);
        ctx.stroke();
      }

      // 3. 叠合无缝颗粒微纹理（显著提高材质细腻度）
      if (this.grainPattern) {
        const pat = ctx.createPattern(this.grainPattern, 'repeat');
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, CS, CS);
      }

      // 4. 散落鹅卵石/小碎石（每颗带微小高光与投影，增强空间尺度感）
      for (let i = 0; i < 48; i++) {
        const px = rng() * CS;
        const py = rng() * CS;
        const sz = 1.8 + rng() * 4.5;
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.ellipse(px + 1.5, py + 2, sz, sz * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = i % 3 === 0 ? b.rockTop : b.rockBase;
        ctx.beginPath();
        ctx.ellipse(px, py, sz, sz * 0.72, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.beginPath();
        ctx.arc(px - sz * 0.25, py - sz * 0.22, sz * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }

      // 荒原小灌木丛点缀
      if (b.id === 'rustland') {
        for (let i = 0; i < 7; i++) {
          const sx = rng() * CS;
          const sy = rng() * CS;
          ctx.fillStyle = 'rgba(72, 62, 34, 0.45)';
          for (let k = 0; k < 5; k++) {
            const a = (k / 5) * Math.PI * 2 + rng() * 0.5;
            ctx.beginPath();
            ctx.ellipse(sx + Math.cos(a) * 5, sy + Math.sin(a) * 5, 5, 2.5, a, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 5. 极淡的战术十字刻度（仅区块内部，避免在区块接缝处形成长直硬线）
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fillRect(CS * 0.5 - 6, CS * 0.5 - 0.8, 12, 1.6);
      ctx.fillRect(CS * 0.5 - 0.8, CS * 0.5 - 6, 1.6, 12);

      // 特殊生态斑块
      for (const p of chunk.patches) {
        const lx = p.x - chunk.ox;
        const ly = p.y - chunk.oy;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(p.angle);
        if (p.kind === 'lava') {
          const gr = ctx.createRadialGradient(0, 0, 6, 0, 0, p.rx);
          gr.addColorStop(0, 'rgba(255, 224, 118, 0.96)');
          gr.addColorStop(0.32, 'rgba(255, 110, 28, 0.86)');
          gr.addColorStop(0.68, 'rgba(130, 32, 16, 0.72)');
          gr.addColorStop(0.9, 'rgba(38, 22, 20, 0.55)');
          gr.addColorStop(1, 'rgba(38, 22, 20, 0)');
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
          ctx.fill();
          // 岩浆表面黑色冷却浮壳
          ctx.fillStyle = 'rgba(28, 18, 16, 0.65)';
          ctx.beginPath();
          ctx.ellipse(-p.rx * 0.22, p.ry * 0.14, p.rx * 0.28, p.ry * 0.2, 0.3, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'ice') {
          const gr = ctx.createRadialGradient(-p.rx * 0.2, -p.ry * 0.2, 6, 0, 0, p.rx);
          gr.addColorStop(0, 'rgba(235, 250, 255, 0.78)');
          gr.addColorStop(0.65, 'rgba(145, 206, 232, 0.62)');
          gr.addColorStop(1, 'rgba(85, 138, 168, 0.25)');
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
          ctx.lineWidth = 2;
          ctx.stroke();
          // 冰面镜面反光斜带
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.beginPath();
          ctx.ellipse(-p.rx * 0.15, -p.ry * 0.2, p.rx * 0.52, p.ry * 0.18, -0.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'water') {
          const gr = ctx.createRadialGradient(-p.rx * 0.15, -p.ry * 0.15, 5, 0, 0, p.rx);
          gr.addColorStop(0, 'rgba(72, 162, 168, 0.65)');
          gr.addColorStop(0.75, 'rgba(34, 88, 96, 0.72)');
          gr.addColorStop(1, 'rgba(24, 52, 48, 0.35)');
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(185, 232, 224, 0.32)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        } else {
          // 立体凹陷荒原旧弹坑（左上受光暗影，右下受光亮沿）
          const gr = ctx.createRadialGradient(-p.rx * 0.16, -p.ry * 0.16, 4, 0, 0, p.rx * 0.7);
          gr.addColorStop(0, 'rgba(28, 18, 10, 0.38)');
          gr.addColorStop(0.65, 'rgba(54, 38, 22, 0.22)');
          gr.addColorStop(1, 'rgba(54, 38, 22, 0)');
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.rx * 0.7, p.ry * 0.7, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 226, 178, 0.18)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.rx * 0.64, p.ry * 0.64, 0, 0.15, Math.PI * 0.9);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 降落基地停机坪改由 renderer.js 在世界层完整绘制，防止跨 (0,0) 四区块被裁切

      // 采矿据点工业混凝土硬化平台
      if (chunk.poi && chunk.poi.type === 'outpost') {
        ctx.save();
        ctx.translate(chunk.poi.x - chunk.ox, chunk.poi.y - chunk.oy);
        ctx.fillStyle = '#3f454c';
        ctx.fillRect(-74, -74, 148, 148);
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(-68, -68, 66, 66);
        ctx.fillRect(2, 2, 66, 66);
        ctx.strokeStyle = '#f5a623';
        ctx.lineWidth = 3;
        ctx.strokeRect(-66, -66, 132, 132);
        // 四角警示斜纹
        ctx.fillStyle = 'rgba(245, 166, 35, 0.2)';
        ctx.fillRect(-48, -48, 96, 96);
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(-48, -48, 96, 96);
        ctx.restore();
      }

      return c;
    }

    // 永久烙印脚印、弹坑、烧痕到活跃区块画布上
    stampScorch(wx, wy, radius, alpha = 0.55) {
      const cx0 = Math.floor((wx - radius) / CS);
      const cx1 = Math.floor((wx + radius) / CS);
      const cy0 = Math.floor((wy - radius) / CS);
      const cy1 = Math.floor((wy + radius) / CS);
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const ch = this.chunks.get(this.key(cx, cy));
          if (!ch || !ch.dctx) continue;
          const lx = wx - ch.ox;
          const ly = wy - ch.oy;
          const g = ch.dctx.createRadialGradient(lx, ly, radius * 0.1, lx, ly, radius);
          g.addColorStop(0, `rgba(18, 14, 12, ${alpha})`);
          g.addColorStop(0.55, `rgba(38, 28, 22, ${alpha * 0.55})`);
          g.addColorStop(1, 'rgba(38, 28, 22, 0)');
          ch.dctx.fillStyle = g;
          ch.dctx.beginPath();
          ch.dctx.arc(lx, ly, radius, 0, Math.PI * 2);
          ch.dctx.fill();
        }
      }
    }

    stampFootprint(wx, wy, angle, size = 7) {
      const cx = Math.floor(wx / CS);
      const cy = Math.floor(wy / CS);
      const ch = this.chunks.get(this.key(cx, cy));
      if (!ch || !ch.dctx) return;
      const ctx = ch.dctx;
      ctx.save();
      ctx.translate(wx - ch.ox, wy - ch.oy);
      ctx.rotate(angle);
      ctx.fillStyle = 'rgba(20, 18, 16, 0.24)';
      ctx.fillRect(-size * 0.7, -size * 0.5, size * 1.4, size);
      ctx.restore();
    }

    stampRubble(wx, wy, radius, color = '#3c3c3c') {
      const cx = Math.floor(wx / CS);
      const cy = Math.floor(wy / CS);
      const ch = this.chunks.get(this.key(cx, cy));
      if (!ch || !ch.dctx) return;
      const ctx = ch.dctx;
      const lx = wx - ch.ox;
      const ly = wy - ch.oy;
      ctx.save();
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.65;
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = Math.random() * radius * 0.85;
        const s = 3 + Math.random() * 6;
        ctx.fillRect(lx + Math.cos(a) * d, ly + Math.sin(a) * d, s, s * 0.7);
      }
      ctx.restore();
    }

    // 检测点是否在岩浆/冰面上
    sampleSurfaceAt(wx, wy) {
      const cx = Math.floor(wx / CS);
      const cy = Math.floor(wy / CS);
      const ch = this.chunks.get(this.key(cx, cy));
      if (!ch) return 'normal';
      for (const p of ch.patches) {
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

    // 射线检测与岩石掩体的最近交点距离（供狙击激光预警与掩体遮挡）
    raycastRock(ox, oy, angle, maxDist, activeChunks) {
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      let best = maxDist;
      for (const ch of activeChunks) {
        for (const r of ch.rocks) {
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
      }
      return best;
    }

    // 获取玩家附近的所有活跃区块
    getActiveChunks(wx, wy, radius = C.ACTIVE_CHUNK_RADIUS, game = null) {
      const cx0 = Math.floor(wx / CS);
      const cy0 = Math.floor(wy / CS);
      const list = [];
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          list.push(this.getChunk(cx0 + dx, cy0 + dy, game));
        }
      }
      return list;
    }

    // 解析圆形与岩石/道具之间的碰撞推离
    resolveObstacles(entity, activeChunks) {
      const er = entity.radius;
      for (const ch of activeChunks) {
        for (const r of ch.rocks) {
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
        for (const p of ch.props) {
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
      }
    }

    // 移除已摧毁道具并写入持久化差异表
    destroyProp(chunk, prop) {
      const idx = chunk.props.indexOf(prop);
      if (idx !== -1) chunk.props.splice(idx, 1);
      const st = this.getState(chunk.cx, chunk.cy);
      st.destroyed.add(prop.id);
    }

    // 查找最近的某个未完成地标（用于边缘指南针指示）
    getNearbyGuides(wx, wy) {
      const guides = [];
      const cx0 = Math.floor(wx / CS);
      const cy0 = Math.floor(wy / CS);

      // 已知基地方向（离开一定距离后显示）
      if (Math.hypot(wx, wy) > 550) {
        guides.push({ type: 'base', x: 0, y: 0, dist: Math.hypot(wx, wy), color: '#58d68d', label: '基地' });
      }
      if (this.waypoint) {
        guides.push({ type: 'wp', x: this.waypoint.x, y: this.waypoint.y, dist: U.dist(wx, wy, this.waypoint.x, this.waypoint.y), color: '#ffd166', label: '航点' });
      }

      // 扫描周围 5 格寻找最近的中继塔、领主、补给仓
      let bestRelay = null;
      let bestBoss = null;
      let bestSupply = null;
      for (let dy = -5; dy <= 5; dy++) {
        for (let dx = -5; dx <= 5; dx++) {
          const cx = cx0 + dx;
          const cy = cy0 + dy;
          const poi = this.predictPoi(cx, cy);
          if (!poi) continue;
          const st = this.chunkState.get(this.key(cx, cy));
          if (st && (st.poiDone || st.bossDead)) continue;
          const d = U.dist(wx, wy, poi.x, poi.y);
          if (poi.type === 'relay' && (!bestRelay || d < bestRelay.dist)) {
            bestRelay = { type: 'relay', x: poi.x, y: poi.y, dist: d, color: '#4cd4f0', label: '中继' };
          } else if (poi.type === 'boss' && (!bestBoss || d < bestBoss.dist)) {
            bestBoss = { type: 'boss', x: poi.x, y: poi.y, dist: d, color: '#f25f5c', label: '领主' };
          } else if (poi.type === 'supply' && d < 1800 && (!bestSupply || d < bestSupply.dist)) {
            bestSupply = { type: 'supply', x: poi.x, y: poi.y, dist: d, color: '#a8e6cf', label: '补给' };
          }
        }
      }
      if (bestRelay) guides.push(bestRelay);
      if (bestBoss) guides.push(bestBoss);
      if (bestSupply) guides.push(bestSupply);
      return guides;
    }
  }

  MG.World = World;
})(window.MG);
