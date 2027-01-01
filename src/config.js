window.MG = window.MG || {};

(function (MG) {
  'use strict';

  const C = {};

  // 有限边界竞技场尺寸（像《土豆兄弟》一样紧凑刺激、有明确墙壁与走位压迫感）
  C.ARENA_W = 1520;
  C.ARENA_H = 1020;
  C.HALF_W = C.ARENA_W * 0.5;
  C.HALF_H = C.ARENA_H * 0.5;
  C.MAX_WAVES = 20; // 第 20 波击败终极领主后可继续进入无尽波次
  C.MAX_WEAPONS = 6;

  // 品阶色板（I 普通灰、II 精良蓝、III 稀有紫、IV 传说红金）
  C.TIER_COLORS = ['#c4cdd6', '#4bb8f5', '#b97aff', '#ff7b47'];
  C.TIER_BG = ['#353840', '#233b52', '#3d2856', '#592727'];
  C.TIER_BORDER = ['#6b7280', '#4bb8f5', '#b97aff', '#ff7b47'];
  C.TIER_LABELS = ['I', 'II', 'III', 'IV'];
  C.TIER_NAMES = ['普通', '精良', '稀有', '传说'];
  C.TIER_MULT = [1.0, 1.42, 1.95, 2.75];

  // 五大竞技场主题（每 4 波轮换场景，视觉新鲜且地面干净清爽高对比）
  C.BIOMES = [
    {
      id: 'rustland',
      name: '铁锈试验场',
      bgOuter: '#221c16',
      groundA: '#7a654b',
      groundB: '#6c5840',
      tileLine: 'rgba(38, 28, 18, 0.24)',
      wallFill: '#3b3530',
      wallTop: '#5c5248',
      accent: '#f0a030',
      rockBase: '#453c34',
      rockMid: '#5e5246',
      rockTop: '#7a6b5c',
      rockRim: '#a8947d',
      dust: 'rgba(235, 205, 160, 0.35)',
    },
    {
      id: 'frost',
      name: '寒霜矿坑',
      bgOuter: '#17212b',
      groundA: '#6c8496',
      groundB: '#5e7587',
      tileLine: 'rgba(25, 45, 64, 0.24)',
      wallFill: '#2f3d4a',
      wallTop: '#4c6275',
      accent: '#4bb8f5',
      rockBase: '#2f3e4d',
      rockMid: '#455a6e',
      rockTop: '#637e96',
      rockRim: '#cce8ff',
      dust: 'rgba(225, 244, 255, 0.5)',
    },
    {
      id: 'volcanic',
      name: '熔岩铸造厂',
      bgOuter: '#1c1414',
      groundA: '#4a3d3b',
      groundB: '#3d3230',
      tileLine: 'rgba(255, 108, 44, 0.16)',
      wallFill: '#292120',
      wallTop: '#473735',
      accent: '#ff6633',
      rockBase: '#241d1c',
      rockMid: '#3b2f2d',
      rockTop: '#544340',
      rockRim: '#ff884d',
      dust: 'rgba(255, 150, 75, 0.5)',
    },
    {
      id: 'overgrown',
      name: '翠影穹顶',
      bgOuter: '#162118',
      groundA: '#556e4e',
      groundB: '#496142',
      tileLine: 'rgba(22, 40, 22, 0.24)',
      wallFill: '#2f3b2e',
      wallTop: '#4b5e49',
      accent: '#5cd685',
      rockBase: '#38423c',
      rockMid: '#4f5e55',
      rockTop: '#6c8073',
      rockRim: '#a3c995',
      dust: 'rgba(200, 245, 185, 0.38)',
    },
    {
      id: 'obsidian',
      name: '黑曜中枢',
      bgOuter: '#13151f',
      groundA: '#383d4d',
      groundB: '#2e3342',
      tileLine: 'rgba(255, 204, 92, 0.14)',
      wallFill: '#202430',
      wallTop: '#363d52',
      accent: '#ffcc5c',
      rockBase: '#1b1e29',
      rockMid: '#2c3244',
      rockTop: '#434c66',
      rockRim: '#ffd166',
      dust: 'rgba(255, 220, 130, 0.45)',
    },
  ];

  // 角色属性元数据（对齐《土豆兄弟》主要/次要双栏面板）
  C.STATS_META = [
    { key: 'maxHp', label: '最大生命值', icon: '❤', tab: 'primary', pct: false, color: '#ff6b6b' },
    { key: 'hpRegen', label: '生命再生', icon: '✚', tab: 'primary', pct: false, color: '#5ce085' },
    { key: 'lifeSteal', label: '%生命窃取', icon: '🩸', tab: 'primary', pct: true, color: '#ff789e' },
    { key: 'dmgPct', label: '%伤害', icon: '💥', tab: 'primary', pct: true, color: '#ffb347' },
    { key: 'meleeDmg', label: '近战伤害', icon: '⚔', tab: 'primary', pct: false, color: '#e67e22' },
    { key: 'rangedDmg', label: '远程伤害', icon: '🎯', tab: 'primary', pct: false, color: '#4bb8f5' },
    { key: 'elemDmg', label: '能量伤害', icon: '⚡', tab: 'primary', pct: false, color: '#b97aff' },
    { key: 'atkSpd', label: '%攻击速度', icon: '⏳', tab: 'primary', pct: true, color: '#ffd166' },
    { key: 'critPct', label: '%暴击率', icon: '✴', tab: 'primary', pct: true, color: '#ff8a50' },
    { key: 'engineering', label: '工程学', icon: '🔧', tab: 'primary', pct: false, color: '#f5b041' },
    { key: 'range', label: '范围', icon: '📡', tab: 'primary', pct: false, color: '#76d7ea' },
    { key: 'armor', label: '护甲', icon: '🛡', tab: 'primary', pct: false, color: '#cbd5e1' },
    { key: 'dodge', label: '%闪避', icon: '💨', tab: 'primary', pct: true, color: '#7bed9f', cap: 60 },
    { key: 'speed', label: '%速度', icon: '👟', tab: 'primary', pct: true, color: '#70a1ff' },
    { key: 'luck', label: '幸运', icon: '🎲', tab: 'primary', pct: false, color: '#a3e635' },
    { key: 'harvest', label: '收获', icon: '🌾', tab: 'primary', pct: false, color: '#ffe066' },
    // 次要属性
    { key: 'pierce', label: '贯通', icon: '⇶', tab: 'secondary', pct: false, color: '#93c5fd' },
    { key: 'bounce', label: '反弹', icon: '⤴', tab: 'secondary', pct: false, color: '#c4b5fd' },
    { key: 'explosionSize', label: '%爆炸范围', icon: '✹', tab: 'secondary', pct: true, color: '#fb923c' },
    { key: 'knockback', label: '击退', icon: '»', tab: 'secondary', pct: false, color: '#e2e8f0' },
    { key: 'pickupRange', label: '%拾取范围', icon: '◎', tab: 'secondary', pct: true, color: '#6ee7b7' },
    { key: 'curse', label: '诅咒', icon: '🟣', tab: 'secondary', pct: false, color: '#c084fc' },
  ];

  C.STAT_MAP = {};
  C.STATS_META.forEach((s) => { C.STAT_MAP[s.key] = s; });

  // 武器套装羁绊（凑齐 2~6 把同标签武器激活递进加成）
  C.SETS = {
    heavy: {
      id: 'heavy', name: '重型', stat: 'dmgPct', unit: '%伤害',
      bonuses: [0, 0, 5, 10, 15, 20, 25],
    },
    explosive: {
      id: 'explosive', name: '爆炸', stat: 'explosionSize', unit: '%爆炸范围',
      bonuses: [0, 0, 8, 16, 24, 32, 40],
    },
    ranged: {
      id: 'ranged', name: '神射', stat: 'range', unit: '范围',
      bonuses: [0, 0, 18, 36, 54, 72, 95],
    },
    energy: {
      id: 'energy', name: '高能', stat: 'elemDmg', unit: '能量伤害',
      bonuses: [0, 0, 2, 4, 6, 9, 12],
    },
    melee: {
      id: 'melee', name: '格斗', stat: 'armor', unit: '护甲',
      bonuses: [0, 0, 2, 4, 6, 8, 11],
    },
    support: {
      id: 'support', name: '辅助', stat: 'harvest', unit: '收获',
      bonuses: [0, 0, 5, 10, 15, 20, 25],
    },
    precise: {
      id: 'precise', name: '精密', stat: 'critPct', unit: '%暴击率',
      bonuses: [0, 0, 5, 10, 15, 20, 25],
    },
  };

  // 四款可出击机甲（差异化初始属性、起始武器与主动技能）
  C.CHASSIS = [
    {
      id: 'vanguard',
      name: '先锋型',
      sub: '全能火力机甲',
      color: '#d4a348',
      colorDark: '#6f5522',
      trim: '#eef2f5',
      glow: '#4cd4f0',
      radius: 21,
      baseSpeed: 245,
      dashCd: 2.2,
      dashSpeed: 760,
      dashDuration: 0.2,
      startWeapons: ['autocannon', 'missile'],
      initStats: { maxHp: 32, dmgPct: 10, atkSpd: 10, harvest: 8 },
      traits: [
        { pos: true, text: '+10% 伤害，+10% 攻击速度' },
        { pos: true, text: '+8 收获，开局自带机炮与飞弹' },
      ],
      skill: { id: 'overdrive', name: '过载狂飙', cd: 10, duration: 4.5, desc: '4.5秒内攻速+55%、移速+25%' },
    },
    {
      id: 'bastion',
      name: '重装型',
      sub: '重甲爆破机甲',
      color: '#c96f3b',
      colorDark: '#5b3421',
      trim: '#cbd4dc',
      glow: '#ffba52',
      radius: 24,
      baseSpeed: 222,
      dashCd: 2.6,
      dashSpeed: 680,
      dashDuration: 0.2,
      startWeapons: ['flak', 'mortar'],
      initStats: { maxHp: 48, armor: 4, explosionSize: 25, speed: -6 },
      traits: [
        { pos: true, text: '+18 最大生命值，+4 护甲，+25% 爆炸范围' },
        { pos: false, text: '-6% 移动速度' },
      ],
      skill: { id: 'aegis', name: '能量穹盾', cd: 11, duration: 3.6, desc: '3.6秒免伤护盾并震退周围敌人' },
    },
    {
      id: 'strider',
      name: '游骑型',
      sub: '高机动暴击机甲',
      color: '#5a8fd6',
      colorDark: '#2a4163',
      trim: '#f0f6fc',
      glow: '#6bf0ff',
      radius: 19,
      baseSpeed: 268,
      dashCd: 1.7,
      dashSpeed: 850,
      dashDuration: 0.18,
      startWeapons: ['pulse', 'railgun'],
      initStats: { maxHp: 24, speed: 15, dodge: 15, critPct: 12, range: 50 },
      traits: [
        { pos: true, text: '+15% 速度，+15% 闪避，+12% 暴击率，+50 范围' },
        { pos: false, text: '基础生命值较低 (24)' },
      ],
      skill: { id: 'emp', name: '电磁震荡', cd: 9.5, radius: 320, damage: 35, stun: 2.4, desc: '清空周围敌弹并麻痹敌军2.4秒' },
    },
    {
      id: 'engineer',
      name: '工程型',
      sub: '炮台构筑机甲',
      color: '#6ab04c',
      colorDark: '#2f5222',
      trim: '#e8f8e0',
      glow: '#a3e635',
      radius: 21,
      baseSpeed: 240,
      dashCd: 2.3,
      dashSpeed: 740,
      dashDuration: 0.2,
      startWeapons: ['wrench', 'tesla'],
      initStats: { maxHp: 30, engineering: 8, harvest: 12, dmgPct: -10 },
      bonusTurrets: 1,
      traits: [
        { pos: true, text: '+8 工程学，+12 收获，每波免费部署 1 座哨戒炮台' },
        { pos: false, text: '-10% 基础伤害修正' },
      ],
      skill: { id: 'turret_overclock', name: '炮台超频', cd: 10, duration: 5.0, desc: '全场友方炮台射速翻倍并释放电弧' },
    },
  ];

  // 12 种《土豆兄弟》式浮游武器定义（含属性缩放系数、套装标签、暴击倍率、击退、贯通/反弹、特殊词条）
  C.WEAPONS = {
    autocannon: {
      id: 'autocannon', name: '转管机炮', short: '机炮', sets: ['ranged', 'heavy'],
      minTier: 0, baseCost: 16, rangeType: '远战',
      baseDmg: 8, cd: 0.34, range: 390, speed: 940, pellets: 1, spread: 0.06,
      critMult: 1.75, baseCrit: 0.05, knockback: 8, pierce: 0, bounce: 0, lifeSteal: 0,
      scaling: { rangedDmg: 0.85 },
      color: '#ffe08a',
      note: '持续高射速弹幕压制',
    },
    flak: {
      id: 'flak', name: '高爆霰弹', short: '霰弹', sets: ['heavy', 'explosive'],
      minTier: 0, baseCost: 18, rangeType: '远战',
      baseDmg: 6, cd: 0.88, range: 280, speed: 820, pellets: 5, spread: 0.32,
      critMult: 1.6, baseCrit: 0.04, knockback: 16, pierce: 0, bounce: 0, lifeSteal: 0,
      scaling: { rangedDmg: 0.6 },
      color: '#ffae52',
      note: '扇形喷射多枚弹丸，近身猛烈击退',
    },
    missile: {
      id: 'missile', name: '追踪飞弹', short: '飞弹', sets: ['heavy', 'explosive'],
      minTier: 0, baseCost: 24, rangeType: '远战',
      baseDmg: 18, cd: 1.28, range: 480, speed: 480, pellets: 1, splash: 68,
      critMult: 1.8, baseCrit: 0.05, knockback: 18, pierce: 0, bounce: 0, lifeSteal: 0,
      scaling: { rangedDmg: 1.0, elemDmg: 0.45 },
      color: '#ff7043',
      note: '投射物自动追踪并在命中时爆炸',
    },
    nuke: {
      id: 'nuke', name: '核弹发射器', short: '核弹', sets: ['heavy', 'explosive'],
      minTier: 1, baseCost: 42, rangeType: '远战',
      baseDmg: 42, cd: 2.15, range: 520, speed: 430, pellets: 1, splash: 135,
      critMult: 2.2, baseCrit: 0.08, knockback: 34, pierce: 0, bounce: 0, lifeSteal: 0,
      scaling: { rangedDmg: 1.35, elemDmg: 1.15 },
      color: '#ff5277',
      note: '投射物命中时引发超大范围核爆',
    },
    pulse: {
      id: 'pulse', name: '脉冲光枪', short: '脉冲', sets: ['energy', 'precise'],
      minTier: 0, baseCost: 17, rangeType: '远战',
      baseDmg: 10, cd: 0.38, range: 430, speed: 1120, pellets: 1, spread: 0.02,
      critMult: 2.0, baseCrit: 0.1, knockback: 5, pierce: 1, bounce: 0, lifeSteal: 0,
      scaling: { rangedDmg: 0.7, elemDmg: 0.5 },
      color: '#6bf0ff',
      note: '自带 +1 贯通的高速能量光束弹',
    },
    railgun: {
      id: 'railgun', name: '贯通磁轨', short: '磁轨', sets: ['ranged', 'precise'],
      minTier: 0, baseCost: 26, rangeType: '远战',
      baseDmg: 32, cd: 1.55, range: 600, beam: true,
      critMult: 2.35, baseCrit: 0.15, knockback: 22, pierce: 99, bounce: 0, lifeSteal: 0,
      scaling: { rangedDmg: 1.45 },
      color: '#7bf6ff',
      note: '瞬间贯穿直线上全部敌人，高暴击倍率',
    },
    mortar: {
      id: 'mortar', name: '重型迫击', short: '迫击', sets: ['heavy', 'explosive'],
      minTier: 0, baseCost: 23, rangeType: '远战',
      baseDmg: 28, cd: 1.75, range: 500, splash: 98, mortar: true,
      critMult: 1.75, baseCrit: 0.05, knockback: 24, pierce: 0, bounce: 0, lifeSteal: 0,
      scaling: { rangedDmg: 1.1 },
      color: '#ff8a50',
      note: '越过障碍抛射重磅高爆弹',
    },
    tesla: {
      id: 'tesla', name: '电弧线圈', short: '电弧', sets: ['energy', 'support'],
      minTier: 0, baseCost: 24, rangeType: '远战',
      baseDmg: 13, cd: 0.82, range: 340, jumps: 3,
      critMult: 1.85, baseCrit: 0.08, knockback: 6, pierce: 0, bounce: 0, lifeSteal: 0,
      scaling: { elemDmg: 1.1 },
      color: '#b97aff',
      note: '释放连锁闪电，在多个敌人之间弹跳',
    },
    flamer: {
      id: 'flamer', name: '等离子喷火', short: '喷火', sets: ['energy', 'heavy'],
      minTier: 0, baseCost: 20, rangeType: '远战',
      baseDmg: 5, cd: 0.14, range: 230, speed: 620, pellets: 1, spread: 0.22,
      critMult: 1.5, baseCrit: 0.03, knockback: 3, pierce: 2, bounce: 0, lifeSteal: 0.03,
      scaling: { elemDmg: 0.65 },
      color: '#ff7830',
      note: '高频穿透火焰流，自带 +3% 生命窃取',
    },
    saw: {
      id: 'saw', name: '旋风切割锯', short: '电锯', sets: ['melee', 'precise'],
      minTier: 0, baseCost: 18, rangeType: '近战',
      baseDmg: 13, cd: 0.36, range: 165, melee: true,
      critMult: 1.9, baseCrit: 0.1, knockback: 20, pierce: 99, bounce: 0, lifeSteal: 0.05,
      scaling: { meleeDmg: 1.0 },
      color: '#a3e635',
      note: '贴身横扫切割并强力击退，自带 +5% 生命窃取',
    },
    blade: {
      id: 'blade', name: '高频振金刃', short: '振金刃', sets: ['melee', 'energy'],
      minTier: 0, baseCost: 22, rangeType: '近战',
      baseDmg: 22, cd: 0.68, range: 195, melee: true,
      critMult: 2.25, baseCrit: 0.14, knockback: 18, pierce: 99, bounce: 0, lifeSteal: 0,
      scaling: { meleeDmg: 1.2, elemDmg: 0.65 },
      color: '#4cd4f0',
      note: '大弧度能量斩击，受近战与能量双重加成',
    },
    harvester: {
      id: 'harvester', name: '合金发射器', short: '合金炮', sets: ['support', 'ranged'],
      minTier: 0, baseCost: 22, rangeType: '远战',
      baseDmg: 9, cd: 0.44, range: 420, speed: 920, pellets: 1, spread: 0.05,
      critMult: 1.8, baseCrit: 0.06, knockback: 10, pierce: 0, bounce: 0, lifeSteal: 0,
      scaling: { rangedDmg: 0.6, maxHp: 0.22 },
      extraCoinChance: 0.22,
      color: '#6ee7b7',
      note: '受最大生命值加成；击杀有22%概率爆出额外合金',
    },
    wrench: {
      id: 'wrench', name: '工程机械臂', short: '机械臂', sets: ['support', 'melee'],
      minTier: 0, baseCost: 20, rangeType: '近战',
      baseDmg: 14, cd: 0.72, range: 175, melee: true, spawnsTurret: true,
      critMult: 1.75, baseCrit: 0.06, knockback: 22, pierce: 99, bounce: 0, lifeSteal: 0,
      scaling: { meleeDmg: 0.9, engineering: 0.7 },
      color: '#fbbf24',
      note: '每把机械臂在每波开局自动部署 1 座工程哨戒塔',
    },
  };

  // 升级时 4 选 1 属性强化卡池
  C.LEVEL_UPGRADES = [
    { stat: 'maxHp', name: '重装骨架', vals: [4, 7, 11, 16] },
    { stat: 'hpRegen', name: '纳米维护组', vals: [2, 3, 5, 8] },
    { stat: 'lifeSteal', name: '虹吸导管', vals: [3, 5, 8, 12] },
    { stat: 'dmgPct', name: '高能火控', vals: [6, 10, 15, 22] },
    { stat: 'meleeDmg', name: '液压伺服臂', vals: [2, 4, 6, 9] },
    { stat: 'rangedDmg', name: '精密膛线', vals: [2, 3, 5, 8] },
    { stat: 'elemDmg', name: '聚变电容', vals: [2, 3, 5, 8] },
    { stat: 'atkSpd', name: '高速装弹机', vals: [7, 12, 18, 26] },
    { stat: 'critPct', name: '弱点扫描仪', vals: [5, 8, 12, 18] },
    { stat: 'engineering', name: '自动化模块', vals: [2, 4, 6, 10] },
    { stat: 'range', name: '远距雷达', vals: [25, 45, 70, 105] },
    { stat: 'armor', name: '复合装甲板', vals: [1, 2, 3, 5] },
    { stat: 'dodge', name: '矢量推进器', vals: [4, 7, 10, 15] },
    { stat: 'speed', name: '轻量化关节', vals: [5, 8, 12, 17] },
    { stat: 'luck', name: '幸运演算芯', vals: [6, 10, 16, 24] },
    { stat: 'harvest', name: '合金采集仪', vals: [5, 9, 14, 22] },
  ];

  // 商店 26 种特色道具（带正负词条取舍、数量限制、特殊触发效果与累计伤害统计，高度还原《土豆兄弟》）
  C.ITEMS = [
    {
      id: 'hot_sauce', name: '反应堆辣酱', tier: 1, cost: 28, limit: 2, icon: 'sauce',
      stats: { maxHp: 6 },
      effectText: '拾取修复晶石时有 55% 概率引发爆炸，造成 {val} (+180%❤) 范围伤害',
      trackLabel: '造成的伤害',
    },
    {
      id: 'ricochet_core', name: '跳弹磁芯', tier: 2, cost: 44, limit: 3, icon: 'bounce',
      stats: { bounce: 1, dmgPct: -10 },
      effectText: '远战投射物命中后向附近另一名敌人弹射',
    },
    {
      id: 'tungsten_drill', name: '钨芯穿甲钻', tier: 1, cost: 32, limit: 3, icon: 'drill',
      stats: { pierce: 1, rangedDmg: 2, atkSpd: -4 },
      effectText: '投射物可额外贯穿 1 名敌人',
    },
    {
      id: 'turret_kit', name: '哨戒炮台蓝图', tier: 1, cost: 26, limit: 0, icon: 'turret',
      stats: { engineering: 2 },
      spawnsTurret: 1,
      effectText: '每波在战场自动生成 1 座吃【工程学】加成的机炮塔',
      trackLabel: '炮台总伤害',
    },
    {
      id: 'cursed_core', name: '深渊侵蚀核心', tier: 2, cost: 34, limit: 0, icon: 'curse',
      stats: { curse: 8, dmgPct: 14, harvest: 8 },
      effectText: '提升诅咒敌人与商店【侵蚀强化】超模装备出现率',
    },
    {
      id: 'scope', name: '狙击望远镜', tier: 0, cost: 16, limit: 0, icon: 'scope',
      stats: { range: 45, critPct: 6, atkSpd: -3 },
    },
    {
      id: 'dumbbell', name: '重装哑铃配重', tier: 0, cost: 18, limit: 0, icon: 'dumbbell',
      stats: { dmgPct: 10, meleeDmg: 2, speed: -3 },
    },
    {
      id: 'energy_cell', name: '高能聚变电池', tier: 0, cost: 18, limit: 0, icon: 'battery',
      stats: { atkSpd: 12, elemDmg: 2, armor: -1 },
    },
    {
      id: 'armor_plate', name: '钛合金装甲板', tier: 0, cost: 17, limit: 0, icon: 'shield',
      stats: { armor: 2, maxHp: 6, speed: -2 },
    },
    {
      id: 'wing_fin', name: '空气动力尾翼', tier: 0, cost: 16, limit: 0, icon: 'wing',
      stats: { speed: 9, dodge: 7, maxHp: -3 },
    },
    {
      id: 'leech_nano', name: '吸血纳米虫', tier: 1, cost: 25, limit: 0, icon: 'leech',
      stats: { lifeSteal: 7, hpRegen: -2 },
    },
    {
      id: 'med_gel', name: '活性修复凝胶', tier: 0, cost: 15, limit: 0, icon: 'gel',
      stats: { hpRegen: 3, maxHp: 5 },
    },
    {
      id: 'lucky_dice', name: '幸运演算骰', tier: 0, cost: 15, limit: 0, icon: 'dice',
      stats: { luck: 12, harvest: 4 },
    },
    {
      id: 'extractor', name: '矿脉提取器', tier: 0, cost: 16, limit: 0, icon: 'plant',
      stats: { harvest: 11, dmgPct: -3 },
      effectText: '每波结束时【收获】额外再增长 +5%',
    },
    {
      id: 'blast_powder', name: '塑胶高爆炸药', tier: 1, cost: 27, limit: 3, icon: 'bomb',
      stats: { explosionSize: 22, dmgPct: 8 },
    },
    {
      id: 'ammo_belt', name: '双联供弹链', tier: 1, cost: 28, limit: 0, icon: 'ammo',
      stats: { atkSpd: 16, rangedDmg: 3, armor: -1 },
    },
    {
      id: 'scrap_magnet', name: '强磁回收线圈', tier: 0, cost: 15, limit: 0, icon: 'magnet',
      stats: { pickupRange: 40, harvest: 6 },
    },
    {
      id: 'tesla_cap', name: '过载电弧电容', tier: 2, cost: 40, limit: 2, icon: 'coil',
      stats: { elemDmg: 5 },
      effectText: '攻击命中时有 25% 概率劈出闪电，造成 {val} (+120%⚡) 伤害',
      trackLabel: '造成的伤害',
    },
    {
      id: 'thorns_hull', name: '反伤爆破甲', tier: 1, cost: 29, limit: 2, icon: 'thorn',
      stats: { armor: 3 },
      effectText: '受击或成功闪避时释放震荡波，造成 {val} (+350%🛡) 范围伤害',
      trackLabel: '造成的伤害',
    },
    {
      id: 'void_cloak', name: '光学幻影涂层', tier: 2, cost: 38, limit: 2, icon: 'cloak',
      stats: { dodge: 15, speed: 10, armor: -2 },
    },
    {
      id: 'cyber_heart', name: '聚变机械之心', tier: 3, cost: 62, limit: 1, icon: 'heart',
      stats: { maxHp: 22, hpRegen: 6, lifeSteal: 10 },
    },
    {
      id: 'overclock_cpu', name: '军用超频主脑', tier: 3, cost: 66, limit: 1, icon: 'cpu',
      stats: { atkSpd: 28, critPct: 15, engineering: 6, armor: -2 },
    },
    {
      id: 'greed_furnace', name: '贪婪反应炉', tier: 3, cost: 58, limit: 1, icon: 'gold',
      stats: { harvest: 15 },
      effectText: '每持有 20 枚合金，实时提供 +1.5% 伤害加成',
    },
    {
      id: 'glass_protocol', name: '毁灭火力协议', tier: 3, cost: 64, limit: 1, icon: 'skull',
      stats: { dmgPct: 36, critPct: 12, rangedDmg: 4, meleeDmg: 4, armor: -3 },
    },
  ];

  // 敌军配置（随波次平滑缩放，造型粗描边鲜明易读）
  C.ENEMIES = {
    swarmer: {
      id: 'swarmer', name: '机械工蜂', radius: 13, hp: 14, speed: 155, damage: 5,
      coins: 1, xp: 3, color: '#e05656', accent: '#ffd6d6', minWave: 1, weight: 40,
    },
    drone: {
      id: 'drone', name: '射击无人机', radius: 15, hp: 22, speed: 132, damage: 6,
      fireCd: 2.2, range: 360, coins: 2, xp: 4, color: '#d96b43', accent: '#ffe0b2', minWave: 2, weight: 26,
    },
    beetle: {
      id: 'beetle', name: '自爆火虫', radius: 14, hp: 18, speed: 210, damage: 13,
      splash: 72, coins: 2, xp: 4, color: '#f08c2b', accent: '#fff59d', minWave: 3, weight: 20,
    },
    raider: {
      id: 'raider', name: '突击轻甲', radius: 19, hp: 46, speed: 120, damage: 8,
      fireCd: 2.0, range: 390, coins: 3, xp: 7, color: '#b85442', accent: '#ffd180', minWave: 4, weight: 22,
    },
    charger: {
      id: 'charger', name: '狂暴冲撞兽', radius: 22, hp: 78, speed: 112, damage: 11,
      chargeCd: 3.2, coins: 4, xp: 9, color: '#8e44ad', accent: '#f3d1ff', minWave: 5, weight: 15,
    },
    lancer: {
      id: 'lancer', name: '磁轨狙击车', radius: 22, hp: 68, speed: 88, damage: 14,
      fireCd: 3.3, aimTime: 1.05, range: 580, coins: 4, xp: 10, color: '#7a526e', accent: '#ff526d', minWave: 6, weight: 14,
    },
    goliath: {
      id: 'goliath', name: '重装泰坦', radius: 28, hp: 195, speed: 80, damage: 12,
      fireCd: 1.75, range: 440, coins: 8, xp: 18, color: '#5a4343', accent: '#ff9642', minWave: 8, weight: 8,
    },
    elite: {
      id: 'elite', name: '精英·处刑暴君', radius: 38, hp: 680, speed: 96, damage: 14,
      coins: 35, xp: 65, color: '#4a2832', accent: '#ff4757', minWave: 5, weight: 0,
    },
    boss: {
      id: 'boss', name: '终极领主·铁幕巨兽', radius: 52, hp: 2100, speed: 78, damage: 18,
      coins: 90, xp: 150, color: '#382229', accent: '#ff3b4e', minWave: 20, weight: 0,
    },
  };

  C.ELITE_WAVES = [5, 10, 15, 20];
  C.ELITE_NAMES = {
    5: '精英·裂地暴君',
    10: '精英·苍穹歼灭者',
    15: '精英·深渊收割机',
    20: '终极领主·铁幕巨兽',
  };

  MG.C = C;
})(window.MG);
