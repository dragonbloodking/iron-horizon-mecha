window.MG = window.MG || {};

(function (MG) {
  'use strict';

  const C = {};

  // 有限边界竞技场尺寸
  C.ARENA_W = 1520;
  C.ARENA_H = 1020;
  C.HALF_W = C.ARENA_W * 0.5;
  C.HALF_H = C.ARENA_H * 0.5;
  C.MAX_WAVES = 20;
  C.MAX_WEAPONS = 6;

  // 合金掉落寿命（超时闪烁消失，迫使玩家积极走位争抢，且绝不堆满屏幕）
  C.COIN_LIFETIME = 8.5;
  C.COIN_BLINK_TIME = 3.0;
  C.MAX_GROUND_COINS = 45; // 超出自动就近合并为高价值大晶石

  // 品阶色板：0=I普通灰, 1=II精良蓝, 2=III稀有紫, 3=IV传说红橙, 4=★神话觉醒金
  C.TIER_COLORS = ['#c4cdd6', '#4bb8f5', '#b97aff', '#ff7b47', '#ffd166'];
  C.TIER_BG = ['#353840', '#233b52', '#3d2856', '#592727', '#5c4818'];
  C.TIER_BORDER = ['#6b7280', '#4bb8f5', '#b97aff', '#ff7b47', '#ffd166'];
  C.TIER_LABELS = ['I', 'II', 'III', 'IV', '★'];
  C.TIER_NAMES = ['普通', '精良', '稀有', '传说', '神话觉醒'];
  C.TIER_MULT = [1.0, 1.42, 1.96, 2.75, 4.1];

  // 危险等级（对标《土豆兄弟》难度 1 ~ 5）
  C.DANGERS = [
    { lv: 1, name: '危险 1', sub: '标准作战', hpMult: 1.0, dmgMult: 1.0, spawnMult: 1.0, coinBonus: 0, desc: '适合熟悉机甲操控与商店羁绊' },
    { lv: 2, name: '危险 2', sub: '高压防线', hpMult: 1.25, dmgMult: 1.18, spawnMult: 1.16, coinBonus: 10, desc: '敌潮密度+16%，生命+25%，开局+10合金' },
    { lv: 3, name: '危险 3', sub: '钢铁炼狱', hpMult: 1.55, dmgMult: 1.35, spawnMult: 1.3, coinBonus: 20, desc: '解锁精英词缀怪混编，敌军移速+8%' },
    { lv: 4, name: '危险 4', sub: '绝境突围', hpMult: 1.9, dmgMult: 1.55, spawnMult: 1.45, coinBonus: 30, desc: '高密度特种怪协同进攻，精英双倍狂暴' },
    { lv: 5, name: '危险 5', sub: '终焉深渊', hpMult: 2.35, dmgMult: 1.8, spawnMult: 1.6, coinBonus: 45, desc: '最高强度弹幕炼狱，真王牌驾驶员挑战' },
  ];

  // 五大竞技场主题
  C.BIOMES = [
    {
      id: 'rustland', name: '铁锈试验场',
      bgOuter: '#221c16', groundA: '#7a654b', groundB: '#6c5840',
      tileLine: 'rgba(38, 28, 18, 0.24)', wallFill: '#3b3530', wallTop: '#5c5248', accent: '#f0a030',
      rockBase: '#453c34', rockMid: '#5e5246', rockTop: '#7a6b5c', rockRim: '#a8947d',
    },
    {
      id: 'frost', name: '寒霜矿坑',
      bgOuter: '#17212b', groundA: '#6c8496', groundB: '#5e7587',
      tileLine: 'rgba(25, 45, 64, 0.24)', wallFill: '#2f3d4a', wallTop: '#4c6275', accent: '#4bb8f5',
      rockBase: '#2f3e4d', rockMid: '#455a6e', rockTop: '#637e96', rockRim: '#cce8ff',
    },
    {
      id: 'volcanic', name: '熔岩铸造厂',
      bgOuter: '#1c1414', groundA: '#4a3d3b', groundB: '#3d3230',
      tileLine: 'rgba(255, 108, 44, 0.16)', wallFill: '#292120', wallTop: '#473735', accent: '#ff6633',
      rockBase: '#241d1c', rockMid: '#3b2f2d', rockTop: '#544340', rockRim: '#ff884d',
    },
    {
      id: 'overgrown', name: '翠影穹顶',
      bgOuter: '#162118', groundA: '#556e4e', groundB: '#496142',
      tileLine: 'rgba(22, 40, 22, 0.24)', wallFill: '#2f3b2e', wallTop: '#4b5e49', accent: '#5cd685',
      rockBase: '#38423c', rockMid: '#4f5e55', rockTop: '#6c8073', rockRim: '#a3c995',
    },
    {
      id: 'obsidian', name: '黑曜中枢',
      bgOuter: '#13151f', groundA: '#383d4d', groundB: '#2e3342',
      tileLine: 'rgba(255, 204, 92, 0.14)', wallFill: '#202430', wallTop: '#363d52', accent: '#ffcc5c',
      rockBase: '#1b1e29', rockMid: '#2c3244', rockTop: '#434c66', rockRim: '#ffd166',
    },
  ];

  // 22 项角色属性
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
    { key: 'pierce', label: '贯通', icon: '⇶', tab: 'secondary', pct: false, color: '#93c5fd' },
    { key: 'bounce', label: '反弹', icon: '⤴', tab: 'secondary', pct: false, color: '#c4b5fd' },
    { key: 'explosionSize', label: '%爆炸范围', icon: '✹', tab: 'secondary', pct: true, color: '#fb923c' },
    { key: 'knockback', label: '击退', icon: '»', tab: 'secondary', pct: false, color: '#e2e8f0' },
    { key: 'pickupRange', label: '%拾取范围', icon: '◎', tab: 'secondary', pct: true, color: '#6ee7b7' },
    { key: 'curse', label: '诅咒', icon: '🟣', tab: 'secondary', pct: false, color: '#c084fc' },
  ];

  C.STAT_MAP = {};
  C.STATS_META.forEach((s) => { C.STAT_MAP[s.key] = s; });

  // 7 大武器套装羁绊
  C.SETS = {
    heavy: { id: 'heavy', name: '重型', stat: 'dmgPct', unit: '%伤害', bonuses: [0, 0, 6, 12, 18, 25, 35] },
    explosive: { id: 'explosive', name: '爆炸', stat: 'explosionSize', unit: '%爆炸范围', bonuses: [0, 0, 10, 20, 30, 42, 55] },
    ranged: { id: 'ranged', name: '神射', stat: 'range', unit: '范围', bonuses: [0, 0, 20, 40, 65, 90, 120] },
    energy: { id: 'energy', name: '高能', stat: 'elemDmg', unit: '能量伤害', bonuses: [0, 0, 2, 5, 8, 12, 17] },
    melee: { id: 'melee', name: '格斗', stat: 'armor', unit: '护甲', bonuses: [0, 0, 2, 4, 7, 10, 14] },
    support: { id: 'support', name: '辅助', stat: 'harvest', unit: '收获', bonuses: [0, 0, 6, 12, 19, 27, 36] },
    precise: { id: 'precise', name: '精密', stat: 'critPct', unit: '%暴击率', bonuses: [0, 0, 6, 12, 18, 25, 34] },
  };

  // 四款机甲（新增专属终结大招 Core Ultimate！）
  C.CHASSIS = [
    {
      id: 'vanguard',
      name: '先锋型',
      sub: '全能突击机甲',
      color: '#d4a348', colorDark: '#6f5522', trim: '#eef2f5', glow: '#4cd4f0',
      radius: 21, baseSpeed: 245, dashCd: 2.1, dashSpeed: 760, dashDuration: 0.2,
      startWeapons: ['autocannon', 'missile'],
      initStats: { maxHp: 34, dmgPct: 10, atkSpd: 10, harvest: 6 },
      traits: [
        { pos: true, text: '+10% 伤害，+10% 攻速，+6 收获' },
        { pos: true, text: '必杀【天基轰炸】：召唤12枚轨道重炮洗地' },
      ],
      skill: { id: 'overdrive', name: '过载', cd: 9.5, duration: 4.5, desc: '4.5s攻速+55%、移速+25%' },
      ult: { id: 'orbital_rain', name: '天基轰炸' },
    },
    {
      id: 'bastion',
      name: '重装型',
      sub: '重甲爆破机甲',
      color: '#c96f3b', colorDark: '#5b3421', trim: '#cbd4dc', glow: '#ffba52',
      radius: 24, baseSpeed: 224, dashCd: 2.4, dashSpeed: 690, dashDuration: 0.2,
      startWeapons: ['flak', 'mortar'],
      initStats: { maxHp: 50, armor: 4, explosionSize: 25, speed: -5 },
      traits: [
        { pos: true, text: '+22 生命，+4 护甲，+25% 爆炸范围' },
        { pos: true, text: '必杀【核融震地】：全屏烈焰冲击波并回复25%生命' },
        { pos: false, text: '-5% 移动速度' },
      ],
      skill: { id: 'aegis', name: '穹盾', cd: 10.5, duration: 3.6, desc: '3.6s无敌护盾并震退近敌' },
      ult: { id: 'supernova', name: '核融震地' },
    },
    {
      id: 'strider',
      name: '游骑型',
      sub: '幻影暴击机甲',
      color: '#5a8fd6', colorDark: '#2a4163', trim: '#f0f6fc', glow: '#6bf0ff',
      radius: 19, baseSpeed: 270, dashCd: 1.65, dashSpeed: 860, dashDuration: 0.18,
      startWeapons: ['pulse', 'railgun'],
      initStats: { maxHp: 25, speed: 15, dodge: 15, critPct: 14, range: 50 },
      traits: [
        { pos: true, text: '+15% 速度，+15% 闪避，+14% 暴击率' },
        { pos: true, text: '必杀【次元剑岚】：全屏瞬发16道高暴击贯通磁轨斩' },
        { pos: false, text: '初始最大生命较低 (25)' },
      ],
      skill: { id: 'emp', name: '震荡', cd: 9.0, radius: 330, damage: 40, stun: 2.4, desc: '清空敌弹并麻痹敌军2.4s' },
      ult: { id: 'omni_slash', name: '次元剑岚' },
    },
    {
      id: 'engineer',
      name: '工程型',
      sub: '炮台构筑机甲',
      color: '#6ab04c', colorDark: '#2f5222', trim: '#e8f8e0', glow: '#a3e635',
      radius: 21, baseSpeed: 240, dashCd: 2.2, dashSpeed: 740, dashDuration: 0.2,
      startWeapons: ['wrench', 'tesla'],
      initStats: { maxHp: 32, engineering: 9, harvest: 10, dmgPct: -8 },
      bonusTurrets: 1,
      traits: [
        { pos: true, text: '+9 工程学，+10 收获，免费+1哨戒炮台' },
        { pos: true, text: '必杀【母巢空降】：空投2座激光重炮塔并全场超频6s' },
        { pos: false, text: '-8% 基础伤害修正' },
      ],
      skill: { id: 'turret_overclock', name: '超频', cd: 9.5, duration: 5.0, desc: '全场友方炮台射速翻倍放电弧' },
      ult: { id: 'drop_fortress', name: '母巢空降' },
    },
  ];

  // 13 种浮游武器（IV 阶满羁绊可觉醒进化为 ★ 神话形态，质变弹道！）
  C.WEAPONS = {
    autocannon: {
      id: 'autocannon', name: '转管机炮', mythicName: '★毁灭火神炮', short: '机炮', sets: ['ranged', 'heavy'],
      minTier: 0, baseCost: 16, rangeType: '远战',
      baseDmg: 7, cd: 0.34, range: 390, speed: 940, pellets: 1, spread: 0.06,
      critMult: 1.75, baseCrit: 0.05, knockback: 7, pierce: 0, bounce: 0, lifeSteal: 0,
      scaling: { rangedDmg: 0.85 }, color: '#ffe08a',
      note: '持续高射速压制', mythicNote: '★神话：双联穿甲爆裂弹幕，射速提升35%',
    },
    flak: {
      id: 'flak', name: '高爆霰弹', mythicName: '★龙息爆裂炮', short: '霰弹', sets: ['heavy', 'explosive'],
      minTier: 0, baseCost: 18, rangeType: '远战',
      baseDmg: 6, cd: 0.88, range: 280, speed: 820, pellets: 5, spread: 0.32,
      critMult: 1.6, baseCrit: 0.04, knockback: 15, pierce: 0, bounce: 0, lifeSteal: 0,
      scaling: { rangedDmg: 0.6 }, color: '#ffae52',
      note: '扇形多弹丸猛轰', mythicNote: '★神话：9发烈焰爆弹，命中全部触发小范围爆炸',
    },
    missile: {
      id: 'missile', name: '追踪飞弹', mythicName: '★蜂群天罚舱', short: '飞弹', sets: ['heavy', 'explosive'],
      minTier: 0, baseCost: 24, rangeType: '远战',
      baseDmg: 17, cd: 1.28, range: 480, speed: 480, pellets: 1, splash: 68,
      critMult: 1.8, baseCrit: 0.05, knockback: 16, pierce: 0, bounce: 0, lifeSteal: 0,
      scaling: { rangedDmg: 1.0, elemDmg: 0.45 }, color: '#ff7043',
      note: '自动追踪并爆炸', mythicNote: '★神话：每次齐射3枚追踪蜂群飞弹',
    },
    nuke: {
      id: 'nuke', name: '核弹发射器', mythicName: '★末日聚变星', short: '核弹', sets: ['heavy', 'explosive'],
      minTier: 1, baseCost: 44, rangeType: '远战',
      baseDmg: 44, cd: 2.1, range: 520, speed: 430, pellets: 1, splash: 138,
      critMult: 2.2, baseCrit: 0.08, knockback: 32, pierce: 0, bounce: 0, lifeSteal: 0,
      scaling: { rangedDmg: 1.35, elemDmg: 1.15 }, color: '#ff5277',
      note: '命中引发超大核爆', mythicNote: '★神话：超大半径聚变核爆并震晕残存敌人',
    },
    pulse: {
      id: 'pulse', name: '脉冲光枪', mythicName: '★极光棱镜枪', short: '脉冲', sets: ['energy', 'precise'],
      minTier: 0, baseCost: 17, rangeType: '远战',
      baseDmg: 9, cd: 0.38, range: 430, speed: 1120, pellets: 1, spread: 0.02,
      critMult: 2.0, baseCrit: 0.1, knockback: 5, pierce: 1, bounce: 0, lifeSteal: 0,
      scaling: { rangedDmg: 0.7, elemDmg: 0.5 }, color: '#6bf0ff',
      note: '自带 +1 贯通', mythicNote: '★神话：自带 +2 反弹与 +2 贯通的折射激光',
    },
    railgun: {
      id: 'railgun', name: '贯通磁轨', mythicName: '★破界死光炮', short: '磁轨', sets: ['ranged', 'precise'],
      minTier: 0, baseCost: 26, rangeType: '远战',
      baseDmg: 30, cd: 1.55, range: 600, beam: true,
      critMult: 2.35, baseCrit: 0.15, knockback: 22, pierce: 99, bounce: 0, lifeSteal: 0,
      scaling: { rangedDmg: 1.45 }, color: '#7bf6ff',
      note: '瞬间贯穿整条直线', mythicNote: '★神话：三道扇形粗重死光同时贯穿全场',
    },
    mortar: {
      id: 'mortar', name: '重型迫击', mythicName: '★地毯轰炸臼', short: '迫击', sets: ['heavy', 'explosive'],
      minTier: 0, baseCost: 23, rangeType: '远战',
      baseDmg: 27, cd: 1.75, range: 500, splash: 98, mortar: true,
      critMult: 1.75, baseCrit: 0.05, knockback: 22, pierce: 0, bounce: 0, lifeSteal: 0,
      scaling: { rangedDmg: 1.1 }, color: '#ff8a50',
      note: '越障抛射高爆重弹', mythicNote: '★神话：每次连投2枚子母爆轰弹',
    },
    tesla: {
      id: 'tesla', name: '电弧线圈', mythicName: '★雷神风暴塔', short: '电弧', sets: ['energy', 'support'],
      minTier: 0, baseCost: 24, rangeType: '远战',
      baseDmg: 13, cd: 0.82, range: 340, jumps: 3,
      critMult: 1.85, baseCrit: 0.08, knockback: 6, pierce: 0, bounce: 0, lifeSteal: 0,
      scaling: { elemDmg: 1.1 }, color: '#b97aff',
      note: '连锁闪电多目标弹跳', mythicNote: '★神话：8次超远狂雷跳跃并麻痹目标',
    },
    flamer: {
      id: 'flamer', name: '等离子喷火', mythicName: '★阳炎焚世炬', short: '喷火', sets: ['energy', 'heavy'],
      minTier: 0, baseCost: 20, rangeType: '远战',
      baseDmg: 5, cd: 0.14, range: 235, speed: 640, pellets: 1, spread: 0.22,
      critMult: 1.5, baseCrit: 0.03, knockback: 3, pierce: 2, bounce: 0, lifeSteal: 0.03,
      scaling: { elemDmg: 0.65 }, color: '#ff7830',
      note: '高频穿透火焰，+3%窃取', mythicNote: '★神话：双股蓝白阳炎火海，+8%生命窃取',
    },
    saw: {
      id: 'saw', name: '旋风切割锯', mythicName: '★绯红撕裂轮', short: '电锯', sets: ['melee', 'precise'],
      minTier: 0, baseCost: 18, rangeType: '近战',
      baseDmg: 12, cd: 0.36, range: 165, melee: true,
      critMult: 1.9, baseCrit: 0.1, knockback: 18, pierce: 99, bounce: 0, lifeSteal: 0.05,
      scaling: { meleeDmg: 1.0 }, color: '#a3e635',
      note: '贴身切割击退，+5%窃取', mythicNote: '★神话：全方位360°剑刃风暴并向外发射飞轮',
    },
    blade: {
      id: 'blade', name: '高频振金刃', mythicName: '★断空次元刃', short: '振金刃', sets: ['melee', 'energy'],
      minTier: 0, baseCost: 22, rangeType: '近战',
      baseDmg: 21, cd: 0.68, range: 195, melee: true,
      critMult: 2.25, baseCrit: 0.14, knockback: 18, pierce: 99, bounce: 0, lifeSteal: 0,
      scaling: { meleeDmg: 1.2, elemDmg: 0.65 }, color: '#4cd4f0',
      note: '近战与能量双重加成', mythicNote: '★神话：挥斩同时射出巨型穿透剑气波',
    },
    harvester: {
      id: 'harvester', name: '合金发射器', mythicName: '★黄金点金炮', short: '合金炮', sets: ['support', 'ranged'],
      minTier: 0, baseCost: 22, rangeType: '远战',
      baseDmg: 9, cd: 0.44, range: 420, speed: 920, pellets: 1, spread: 0.05,
      critMult: 1.8, baseCrit: 0.06, knockback: 10, pierce: 0, bounce: 0, lifeSteal: 0,
      scaling: { rangedDmg: 0.6, maxHp: 0.22 }, extraCoinChance: 0.2, color: '#6ee7b7',
      note: '吃最大生命加成；杀怪20%爆合金', mythicNote: '★神话：杀怪50%爆双倍合金，暴击额外产金币',
    },
    wrench: {
      id: 'wrench', name: '工程机械臂', mythicName: '★泰坦铸造臂', short: '机械臂', sets: ['support', 'melee'],
      minTier: 0, baseCost: 20, rangeType: '近战',
      baseDmg: 14, cd: 0.72, range: 175, melee: true, spawnsTurret: true,
      critMult: 1.75, baseCrit: 0.06, knockback: 20, pierce: 99, bounce: 0, lifeSteal: 0,
      scaling: { meleeDmg: 0.9, engineering: 0.75 }, color: '#fbbf24',
      note: '每把开局部署 1 座哨戒炮台', mythicNote: '★神话：直接部署2座双联重型导弹激光炮台',
    },
  };

  // 升级 4 选 1 属性池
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

  // 26 种商店与宝箱道具
  C.ITEMS = [
    {
      id: 'hot_sauce', name: '反应堆辣酱', tier: 1, cost: 28, limit: 2, icon: 'sauce',
      stats: { maxHp: 6 },
      effectText: '拾取修复晶石时 60% 概率引发热爆，造成 {val} (+180%❤) 范围伤害',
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
      stats: { engineering: 2 }, spawnsTurret: 1,
      effectText: '每波在战场自动生成 1 座吃【工程学】加成的机炮塔',
      trackLabel: '炮台总伤害',
    },
    {
      id: 'cursed_core', name: '深渊侵蚀核心', tier: 2, cost: 34, limit: 0, icon: 'curse',
      stats: { curse: 8, dmgPct: 14, harvest: 8 },
      effectText: '提升诅咒怪（双倍掉金）与商店紫焰超模神装出现率',
    },
    {
      id: 'awaken_core', name: '神话觉醒核心', tier: 3, cost: 68, limit: 0, icon: 'cpu',
      stats: { dmgPct: 15, atkSpd: 10 },
      awakenToken: true,
      effectText: '购买后立即将一把已达 IV 阶的武器进化为【★神话形态】！',
    },
    {
      id: 'beacon_booster', name: '空投信标增幅器', tier: 1, cost: 24, limit: 2, icon: 'scope',
      stats: { luck: 10, speed: 6 },
      effectText: '每波场上额外多刷新 1 次【超载信标圈】或【赏金盗宝机】',
    },
    { id: 'scope', name: '狙击望远镜', tier: 0, cost: 16, limit: 0, icon: 'scope', stats: { range: 45, critPct: 6, atkSpd: -3 } },
    { id: 'dumbbell', name: '重装哑铃配重', tier: 0, cost: 18, limit: 0, icon: 'dumbbell', stats: { dmgPct: 10, meleeDmg: 2, speed: -3 } },
    { id: 'energy_cell', name: '高能聚变电池', tier: 0, cost: 18, limit: 0, icon: 'battery', stats: { atkSpd: 12, elemDmg: 2, armor: -1 } },
    { id: 'armor_plate', name: '钛合金装甲板', tier: 0, cost: 17, limit: 0, icon: 'shield', stats: { armor: 2, maxHp: 6, speed: -2 } },
    { id: 'wing_fin', name: '空气动力尾翼', tier: 0, cost: 16, limit: 0, icon: 'wing', stats: { speed: 9, dodge: 7, maxHp: -3 } },
    { id: 'leech_nano', name: '吸血纳米虫', tier: 1, cost: 25, limit: 0, icon: 'leech', stats: { lifeSteal: 7, hpRegen: -2 } },
    { id: 'med_gel', name: '活性修复凝胶', tier: 0, cost: 15, limit: 0, icon: 'gel', stats: { hpRegen: 3, maxHp: 5 } },
    { id: 'lucky_dice', name: '幸运演算骰', tier: 0, cost: 15, limit: 0, icon: 'dice', stats: { luck: 12, harvest: 4 } },
    {
      id: 'extractor', name: '矿脉提取器', tier: 0, cost: 16, limit: 0, icon: 'plant',
      stats: { harvest: 10, dmgPct: -3 }, effectText: '每波结束时【收获】复利增长率额外 +5%',
    },
    { id: 'blast_powder', name: '塑胶高爆炸药', tier: 1, cost: 27, limit: 3, icon: 'bomb', stats: { explosionSize: 22, dmgPct: 8 } },
    { id: 'ammo_belt', name: '双联供弹链', tier: 1, cost: 28, limit: 0, icon: 'ammo', stats: { atkSpd: 16, rangedDmg: 3, armor: -1 } },
    { id: 'scrap_magnet', name: '强磁回收线圈', tier: 0, cost: 15, limit: 0, icon: 'magnet', stats: { pickupRange: 45, harvest: 5 } },
    {
      id: 'tesla_cap', name: '过载电弧电容', tier: 2, cost: 40, limit: 2, icon: 'coil',
      stats: { elemDmg: 5 },
      effectText: '命中敌人 25% 概率劈出闪电，造成 {val} (+120%⚡) 伤害',
      trackLabel: '造成的伤害',
    },
    {
      id: 'thorns_hull', name: '反伤爆破甲', tier: 1, cost: 29, limit: 2, icon: 'thorn',
      stats: { armor: 3 },
      effectText: '受击、闪避或极限冲刺时释放震波，造成 {val} (+350%🛡) 范围伤害',
      trackLabel: '造成的伤害',
    },
    { id: 'void_cloak', name: '光学幻影涂层', tier: 2, cost: 38, limit: 2, icon: 'cloak', stats: { dodge: 15, speed: 10, armor: -2 } },
    { id: 'cyber_heart', name: '聚变机械之心', tier: 3, cost: 62, limit: 1, icon: 'heart', stats: { maxHp: 22, hpRegen: 6, lifeSteal: 10 } },
    { id: 'overclock_cpu', name: '军用超频主脑', tier: 3, cost: 66, limit: 1, icon: 'cpu', stats: { atkSpd: 28, critPct: 15, engineering: 6, armor: -2 } },
    {
      id: 'greed_furnace', name: '贪婪反应炉', tier: 3, cost: 58, limit: 1, icon: 'gold',
      stats: { harvest: 15 }, effectText: '每持有 20 枚合金，实时提供 +1.5% 伤害加成',
    },
    { id: 'glass_protocol', name: '毁灭火力协议', tier: 3, cost: 64, limit: 1, icon: 'skull', stats: { dmgPct: 36, critPct: 12, rangedDmg: 4, meleeDmg: 4, armor: -3 } },
  ];

  // 16 类机制各异的敌军阵容！（大幅提高强度、移速与战术压迫感，减少无脑割草）
  C.ENEMIES = {
    swarmer: {
      id: 'swarmer', name: '刀锋工蜂', radius: 13, hp: 22, speed: 192, damage: 6,
      dropChance: 0.55, coins: 1, xp: 2, color: '#e05656', accent: '#ffd6d6', minWave: 1, weight: 38,
    },
    drone: {
      id: 'drone', name: '游击无人机', radius: 15, hp: 30, speed: 152, damage: 7,
      fireCd: 1.85, range: 390, dropChance: 0.7, coins: 1, xp: 3, color: '#d96b43', accent: '#ffe0b2', minWave: 1, weight: 26,
    },
    acid_bug: {
      id: 'acid_bug', name: '剧毒孢子虫', radius: 15, hp: 34, speed: 168, damage: 7,
      dropChance: 0.7, coins: 1, xp: 3, color: '#58b847', accent: '#d9ff99', minWave: 2, weight: 22,
      // 死亡在原地留下持续 4.5s 的腐蚀毒池！
    },
    beetle: {
      id: 'beetle', name: '自爆火虫', radius: 14, hp: 28, speed: 238, damage: 15,
      splash: 82, dropChance: 0.65, coins: 1, xp: 3, color: '#f08c2b', accent: '#fff59d', minWave: 2, weight: 20,
    },
    shielder: {
      id: 'shielder', name: '重盾机兵', radius: 20, hp: 72, speed: 135, damage: 9,
      frontalShield: true, dropChance: 0.85, coins: 2, xp: 5, color: '#4a6984', accent: '#7bf6ff', minWave: 3, weight: 18,
      // 正面弧形能量盾减免 65% 直射投射物伤害！
    },
    raider: {
      id: 'raider', name: '三连突击兵', radius: 19, hp: 64, speed: 138, damage: 8,
      fireCd: 2.1, burst: 3, range: 420, dropChance: 0.8, coins: 2, xp: 5, color: '#b85442', accent: '#ffd180', minWave: 3, weight: 20,
    },
    charger: {
      id: 'charger', name: '狂暴冲撞兽', radius: 22, hp: 105, speed: 130, damage: 13,
      chargeCd: 2.9, dropChance: 0.9, coins: 2, xp: 6, color: '#8e44ad', accent: '#f3d1ff', minWave: 4, weight: 16,
    },
    lancer: {
      id: 'lancer', name: '磁轨狙击车', radius: 22, hp: 88, speed: 96, damage: 16,
      fireCd: 3.0, aimTime: 0.95, range: 620, dropChance: 0.9, coins: 2, xp: 6, color: '#7a526e', accent: '#ff526d', minWave: 4, weight: 15,
    },
    spawner: {
      id: 'spawner', name: '工程母巢机', radius: 24, hp: 135, speed: 78, damage: 8,
      summonCd: 3.4, dropChance: 1.0, coins: 3, xp: 8, color: '#b8860b', accent: '#ffeaa7', minWave: 5, weight: 11,
      // 躲向场地边缘源源不断制造迷你追踪自爆机！
    },
    healer: {
      id: 'healer', name: '战地维修机', radius: 18, hp: 82, speed: 125, damage: 6,
      healCd: 1.2, dropChance: 0.95, coins: 2, xp: 7, color: '#20bf6b', accent: '#b8ffd8', minWave: 6, weight: 12,
      // 为周围敌军连线回血并加速，必须优先集火！
    },
    mortar_bug: {
      id: 'mortar_bug', name: '迫击重蝎', radius: 21, hp: 110, speed: 88, damage: 14,
      fireCd: 2.6, range: 560, dropChance: 0.9, coins: 2, xp: 7, color: '#a34832', accent: '#ff9f43', minWave: 6, weight: 13,
    },
    splitter: {
      id: 'splitter', name: '分裂晶簇怪', radius: 23, hp: 128, speed: 118, damage: 10,
      splits: 3, dropChance: 0.9, coins: 2, xp: 7, color: '#38ada9', accent: '#b8f2e6', minWave: 7, weight: 12,
    },
    mini_shard: {
      id: 'mini_shard', name: '晶簇残片', radius: 11, hp: 22, speed: 225, damage: 6,
      dropChance: 0.35, coins: 1, xp: 1, color: '#60a3bc', accent: '#e0fbfc', minWave: 99, weight: 0,
    },
    spinner: {
      id: 'spinner', name: '十字激光塔', radius: 22, hp: 145, speed: 74, damage: 13,
      laserBlades: 4, dropChance: 1.0, coins: 3, xp: 9, color: '#c23616', accent: '#ff7979', minWave: 8, weight: 10,
    },
    goliath: {
      id: 'goliath', name: '重装泰坦', radius: 29, hp: 260, speed: 88, damage: 15,
      fireCd: 1.65, range: 460, dropChance: 1.0, coins: 5, xp: 14, color: '#5a4343', accent: '#ff9642', minWave: 9, weight: 9,
    },
    loot_drone: {
      id: 'loot_drone', name: '赏金盗宝机', radius: 18, hp: 95, speed: 205, damage: 0,
      flee: true, dropChance: 1.0, coins: 12, xp: 12, dropsCrate: true, color: '#f5b041', accent: '#fff6cc', minWave: 99, weight: 0,
    },
    elite: {
      id: 'elite', name: '精英·裂地暴君', radius: 38, hp: 920, speed: 112, damage: 16,
      dropChance: 1.0, coins: 22, xp: 35, dropsCrate: true, color: '#4a2832', accent: '#ff4757', minWave: 5, weight: 0,
    },
    boss: {
      id: 'boss', name: '终极领主·铁幕利维坦', radius: 52, hp: 3200, speed: 92, damage: 20,
      dropChance: 1.0, coins: 60, xp: 80, dropsCrate: true, color: '#382229', accent: '#ff3b4e', minWave: 20, weight: 0,
    },
  };

  C.ELITE_WAVES = [5, 10, 15, 20];
  C.ELITE_CONFIGS = {
    5: { name: '精英·裂地暴君', style: 'crusher', color: '#5c2a2a' },
    10: { name: '精英·苍穹女武神', style: 'valkyrie', color: '#283c5c' },
    15: { name: '精英·深渊母舰', style: 'hive', color: '#3c2854' },
    20: { name: '终极领主·铁幕利维坦', style: 'leviathan', color: '#381e26' },
  };

  MG.C = C;
})(window.MG);
