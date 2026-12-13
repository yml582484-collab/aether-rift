window.AetherUpgrades = {
  POOL: [
    {
      id: "prism_split",
      tag: "主炮矩阵",
      name: "棱镜分裂",
      desc: "每次主炮额外发射 +2 束偏转光弹，形成扇形火力网。",
      maxLevel: 3,
      apply(stats) {
        stats.extraShots += 2;
      },
    },
    {
      id: "overclock",
      tag: "射频强化",
      name: "超频核心",
      desc: "主炮射速提升 22%，弹幕飞行速度提升 15%。",
      maxLevel: 4,
      apply(stats) {
        stats.fireRateMult *= 0.78;
        stats.bulletSpeedMult += 0.15;
      },
    },
    {
      id: "polarity_nova",
      tag: "极性共鸣",
      name: "回响震荡",
      desc: "切换极性时释放一圈震荡波，击退附近敌人并抹除异色弹幕。",
      maxLevel: 3,
      apply(stats) {
        stats.polarityShockwave += 1;
      },
    },
    {
      id: "chain_arc",
      tag: "连锁反应",
      name: "量子电弧",
      desc: "主炮命中敌人时有概率触发电弧，向附近目标跳跃造成连锁伤害。",
      maxLevel: 3,
      apply(stats) {
        stats.chainArc += 1;
      },
    },
    {
      id: "rift_echo",
      tag: "折跃强化",
      name: "折跃残影",
      desc: "冲刺冷却缩减 20%，并在终点召唤一座自动索敌的激光浮游炮台。",
      maxLevel: 3,
      apply(stats) {
        stats.dashCdMult *= 0.8;
        stats.dashTurret += 1;
      },
    },
    {
      id: "orbit_drones",
      tag: "僚机矩阵",
      name: "双生守护者",
      desc: "增加 2 枚环绕战机的极性僚机，协同射击并自动拦截触碰的异色弹幕。",
      maxLevel: 3,
      apply(stats) {
        stats.drones += 2;
      },
    },
    {
      id: "singularity",
      tag: "引力奇点",
      name: "微型黑洞",
      desc: "击杀敌人有概率生成坍缩奇点，牵引周围敌人并持续造成引力撕裂。",
      maxLevel: 3,
      apply(stats) {
        stats.singularityChance += 0.18;
      },
    },
    {
      id: "orbital_beam",
      tag: "轨道打击",
      name: "卫星聚能炮",
      desc: "每隔数秒自动锁定场内高威胁目标，降下高能轨道光柱轰炸。",
      maxLevel: 3,
      apply(stats) {
        stats.orbitalStrike += 1;
      },
    },
    {
      id: "siphon_shield",
      tag: "生存矩阵",
      name: "虹吸护甲",
      desc: "最大生命 +1 并立即回复 2 点生命；吸收同色弹幕额外获得脉冲能量。",
      maxLevel: 3,
      apply(stats, player) {
        player.maxHp += 1;
        player.hp = Math.min(player.maxHp, player.hp + 2);
        stats.absorbEnergyBonus += 3;
      },
    },
    {
      id: "pierce_crit",
      tag: "穿透破甲",
      name: "相变穿甲弹",
      desc: "主炮基础伤害 +25%，并获得 +1 次穿透敌人能力。",
      maxLevel: 3,
      apply(stats) {
        stats.damageMult += 0.25;
        stats.pierce += 1;
      },
    },
  ],

  pickChoices(ownedMap, count = 3) {
    const available = this.POOL.filter((u) => (ownedMap[u.id] || 0) < u.maxLevel);
    const shuffled = available.slice().sort(() => Math.random() - 0.5);
    return shuffled.slice(0, count);
  },
};
