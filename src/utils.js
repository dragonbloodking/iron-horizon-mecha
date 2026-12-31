window.MG = window.MG || {};

(function (MG) {
  'use strict';

  const U = {};

  U.clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.smoothstep = (t) => t * t * (3 - 2 * t);
  U.dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
  U.distSq = (x1, y1, x2, y2) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return dx * dx + dy * dy;
  };
  U.angleDiff = (a, b) => {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  };
  U.lerpAngle = (a, b, t) => a + U.angleDiff(a, b) * t;
  U.randRange = (min, max) => min + Math.random() * (max - min);
  U.randInt = (min, max) => Math.floor(U.randRange(min, max + 1));

  // 字符串转 32 位种子
  U.hashString = (str) => {
    let h = 2166136261 >>> 0;
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };

  // 确定性 2D / 3D 整数哈希 -> [0, 1)
  U.hash2 = (x, y, seed) => {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  U.hash3 = (x, y, z, seed) => {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647) + Math.imul(seed | 0, 1442695041);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  // 确定性 PRNG
  U.mulberry32 = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // 平滑值噪声 [0, 1]
  U.valueNoise2 = (x, y, seed) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = U.smoothstep(x - ix);
    const fy = U.smoothstep(y - iy);
    const v00 = U.hash2(ix, iy, seed);
    const v10 = U.hash2(ix + 1, iy, seed);
    const v01 = U.hash2(ix, iy + 1, seed);
    const v11 = U.hash2(ix + 1, iy + 1, seed);
    return U.lerp(U.lerp(v00, v10, fx), U.lerp(v01, v11, fx), fy);
  };

  U.fbm2 = (x, y, seed, octaves = 3) => {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += U.valueNoise2(x * freq, y * freq, seed + i * 1013) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2.02;
    }
    return sum / norm;
  };

  // 颜色混合 helper
  U.hexToRgb = (hex) => {
    const n = parseInt(hex.replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };

  U.rgbToCss = (r, g, b, a = 1) =>
    a >= 1
      ? `rgb(${r | 0},${g | 0},${b | 0})`
      : `rgba(${r | 0},${g | 0},${b | 0},${a.toFixed(3)})`;

  U.lerpColor = (hexA, hexB, t) => {
    const a = U.hexToRgb(hexA);
    const b = U.hexToRgb(hexB);
    return U.rgbToCss(U.lerp(a[0], b[0], t), U.lerp(a[1], b[1], t), U.lerp(a[2], b[2], t));
  };

  U.formatTime = (sec) => {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  };

  U.roman = (n) => {
    const map = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
    return map[Math.min(Math.max(0, n - 1), map.length - 1)] || String(n);
  };

  MG.U = U;
})(window.MG);
