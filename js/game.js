(function () {
  const C = window.AetherConfig;
  const Audio = window.AetherAudio;
  const Upgrades = window.AetherUpgrades;

  const rootEl = document.getElementById("app");
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const ui = {
    hud: document.getElementById("hud"),
    touchHint: document.getElementById("touchHint"),
    hpBars: document.getElementById("hpBars"),
    polarityBadge: document.getElementById("polarityBadge"),
    energyFill: document.getElementById("energyFill"),
    energyPct: document.getElementById("energyPct"),
    dashStatus: document.getElementById("dashStatus"),
    burstStatus: document.getElementById("burstStatus"),
    waveNum: document.getElementById("waveNum"),
    waveEnemyCount: document.getElementById("waveEnemyCount"),
    bossBarWrap: document.getElementById("bossBarWrap"),
    bossName: document.getElementById("bossName"),
    bossHpText: document.getElementById("bossHpText"),
    bossHpFill: document.getElementById("bossHpFill"),
    scoreNum: document.getElementById("scoreNum"),
    comboBadge: document.getElementById("comboBadge"),
    absorbCount: document.getElementById("absorbCount"),
    relicBar: document.getElementById("relicBar"),
    mobileControls: document.getElementById("mobileControls"),
    btnAutoFire: document.getElementById("btnAutoFire"),
    btnAimMode: document.getElementById("btnAimMode"),
    btnSound: document.getElementById("btnSound"),
    btnPause: document.getElementById("btnPause"),
    btnPolarity: document.getElementById("btnPolarity"),
    btnDash: document.getElementById("btnDash"),
    btnBurst: document.getElementById("btnBurst"),
    startScreen: document.getElementById("startScreen"),
    upgradeScreen: document.getElementById("upgradeScreen"),
    upgradeCards: document.getElementById("upgradeCards"),
    pauseScreen: document.getElementById("pauseScreen"),
    gameOverScreen: document.getElementById("gameOverScreen"),
    bestScore: document.getElementById("bestScore"),
    bestWave: document.getElementById("bestWave"),
    bestCombo: document.getElementById("bestCombo"),
    finalScore: document.getElementById("finalScore"),
    finalWave: document.getElementById("finalWave"),
    finalCombo: document.getElementById("finalCombo"),
    finalAbsorb: document.getElementById("finalAbsorb"),
    newRecordBanner: document.getElementById("newRecordBanner"),
    btnStart: document.getElementById("btnStart"),
    btnResume: document.getElementById("btnResume"),
    btnRestartFromPause: document.getElementById("btnRestartFromPause"),
    btnRetry: document.getElementById("btnRetry"),
    btnBackMenu: document.getElementById("btnBackMenu"),
  };

  let W = 1280;
  let H = 720;
  let dpr = 1;

  function resize() {
    // 手机端限制渲染分辨率，显著降低填充率压力（掉帧主因），画质损失在手机上几乎不可感
    dpr = Math.min(window.devicePixelRatio || 1, isTouchDevice ? 1.5 : 2);
    vw = Math.max(320, canvas.clientWidth || window.innerWidth);
    vh = Math.max(320, canvas.clientHeight || window.innerHeight);
    canvas.width = Math.floor(vw * dpr);
    canvas.height = Math.floor(vh * dpr);
    // 世界尺寸按镜头缩放放大，同屏显示更多地图
    W = Math.max(320, Math.floor(vw / viewZoom));
    H = Math.max(320, Math.floor(vh / viewZoom));
    if (state && state.player) {
      state.player.x = clamp(state.player.x, 28, W - 28);
      state.player.y = clamp(state.player.y, 64, H - 28);
    }
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function dist(x1, y1, x2, y2) {
    return Math.hypot(x2 - x1, y2 - y1);
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function loadRecords() {
    try {
      const raw = localStorage.getItem(C.STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return { bestScore: 0, bestWave: 0, bestCombo: 1 };
  }

  function saveRecords(rec) {
    try {
      localStorage.setItem(C.STORAGE_KEY, JSON.stringify(rec));
    } catch (_) {}
  }

  let records = loadRecords();

  const keys = Object.create(null);
  const mouse = { x: W / 2, y: H / 2, down: false, active: false };
  const joystick = {
    active: false,
    touchId: null,
    baseX: 0,
    baseY: 0,
    curX: 0,
    curY: 0,
    dx: 0,
    dy: 0,
    maxR: 52,
  };
  const aimTouch = {
    active: false,
    touchId: null,
    baseX: 0,
    baseY: 0,
    curX: 0,
    curY: 0,
    dx: 0,
    dy: 0,
    maxR: 66,
    hasDir: false,
  };
  let mobileAimMode = "twinstick"; // "twinstick" | "assist"
  let isTouchDevice =
    typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;

  // 手机端镜头拉远：世界坐标 = 屏幕坐标 / viewZoom，同屏可见范围更大、机体更小
  const viewZoom = isTouchDevice ? 0.78 : 1;
  let vw = 0; // 视口 CSS 尺寸（输入分区与屏幕空间 UI 使用）
  let vh = 0;

  function enableTouchMode() {
    if (!isTouchDevice) isTouchDevice = true;
    rootEl.classList.add("is-touch");
  }

  if (isTouchDevice) {
    rootEl.classList.add("is-touch");
  }

  function haptic(ms) {
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      try {
        navigator.vibrate(ms);
      } catch (_) {}
    }
  }

  function resetTouchInputs() {
    joystick.active = false;
    joystick.touchId = null;
    joystick.dx = 0;
    joystick.dy = 0;
    aimTouch.active = false;
    aimTouch.touchId = null;
    aimTouch.dx = 0;
    aimTouch.dy = 0;
    aimTouch.hasDir = false;
  }

  const stars = Array.from({ length: 85 }, () => ({
    x: Math.random(),
    y: Math.random(),
    z: rand(0.25, 1),
    size: rand(0.8, 2.2),
    phase: rand(0, Math.PI * 2),
  }));

  let state = null;
  let lastTs = 0;

  function createInitialState() {
    return {
      mode: "menu", // menu | playing | paused | upgrade | gameover
      time: 0,
      timeScale: 1,
      bulletTimeTimer: 0,
      hitstop: 0,
      shake: 0,
      shakeX: 0,
      shakeY: 0,
      autoFire: true,
      score: 0,
      combo: 1,
      comboTimer: 0,
      maxCombo: 1,
      absorbedTotal: 0,
      wave: 1,
      waveClearDelay: 0,
      spawnQueue: [],
      spawnTimer: 0,
      orbitalTimer: 2.5,
      player: {
        x: W / 2,
        y: H / 2,
        vx: 0,
        vy: 0,
        angle: -Math.PI / 2,
        radius: C.PLAYER.RADIUS,
        hp: C.PLAYER.BASE_MAX_HP,
        maxHp: C.PLAYER.BASE_MAX_HP,
        polarity: C.POLARITY.SOLAR,
        energy: 35,
        invuln: 0,
        fireCd: 0,
        dashCd: 0,
        dashTimer: 0,
        dashDirX: 0,
        dashDirY: -1,
        droneAngle: 0,
      },
      stats: {
        extraShots: 0,
        fireRateMult: 1,
        bulletSpeedMult: 1,
        damageMult: 1,
        pierce: 0,
        polarityShockwave: 0,
        chainArc: 0,
        dashCdMult: 1,
        dashTurret: 0,
        drones: 0,
        singularityChance: 0,
        orbitalStrike: 0,
        absorbEnergyBonus: 0,
      },
      ownedUpgrades: {},
      playerBullets: [],
      enemyBullets: [],
      enemies: [],
      particles: [],
      rings: [],
      slashes: [],
      arcs: [],
      turrets: [],
      singularities: [],
      orbitalBeams: [],
      floatTexts: [],
      afterimages: [],
      gridImpulses: [],
    };
  }

  function updateRecordsUI() {
    ui.bestScore.textContent = records.bestScore.toLocaleString();
    ui.bestWave.textContent = records.bestWave;
    ui.bestCombo.textContent = "x" + records.bestCombo.toFixed(1);
  }

  function addFloatText(x, y, text, color, scale = 1) {
    if (state.floatTexts.length >= C.MAX_FLOAT_TEXTS) {
      state.floatTexts.shift();
    }
    state.floatTexts.push({
      x,
      y,
      vy: -38 - Math.random() * 16,
      text,
      color,
      scale,
      life: 0.72,
      maxLife: 0.72,
    });
  }

  const particleCap = isTouchDevice ? Math.round(C.MAX_PARTICLES * 0.55) : C.MAX_PARTICLES;

  function spawnParticles(x, y, color, count, speedMin = 40, speedMax = 240, size = 3) {
    for (let i = 0; i < count; i++) {
      if (state.particles.length >= particleCap) {
        state.particles.shift();
      }
      const ang = Math.random() * Math.PI * 2;
      const spd = rand(speedMin, speedMax);
      state.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color,
        size: rand(size * 0.6, size * 1.4),
        life: rand(0.24, 0.6),
        maxLife: 0.6,
      });
    }
  }

  function addRing(x, y, maxR, color, lineWidth = 3, duration = 0.35) {
    state.rings.push({ x, y, r: 8, maxR, color, lineWidth, life: duration, maxLife: duration });
    state.gridImpulses.push({ x, y, r: 10, maxR: maxR * 1.35, strength: 16, life: 0.45, maxLife: 0.45 });
  }

  function addShake(amount) {
    state.shake = Math.min(20, Math.max(state.shake, amount));
  }

  function startWave(waveNum) {
    state.wave = waveNum;
    state.spawnQueue = [];
    const isBossWave = waveNum % 3 === 0;

    if (isBossWave) {
      const bossNames = ["双极观测者 · BIFROST", "裂隙泰坦 · HYPERION", "超维仲裁者 · NEXUS"];
      const name = bossNames[(Math.floor(waveNum / 3) - 1) % bossNames.length];
      state.spawnQueue.push({ type: "boss", name });
      const escortCount = 3 + Math.min(6, waveNum);
      for (let i = 0; i < escortCount; i++) {
        state.spawnQueue.push({ type: i % 2 === 0 ? "drifter" : "turret" });
      }
      Audio.bossWarning();
      addFloatText(W / 2, H * 0.34, "警告：高能首领接近！", C.COLORS.danger, 1.45);
    } else {
      const total = 6 + waveNum * 3;
      for (let i = 0; i < total; i++) {
        const roll = Math.random();
        let type = "drifter";
        if (waveNum >= 2 && roll > 0.56 && roll <= 0.82) type = "turret";
        else if (waveNum >= 2 && roll > 0.82 && roll <= 0.94) type = "lancer";
        else if (waveNum >= 4 && roll > 0.94) type = "carrier";
        state.spawnQueue.push({ type });
      }
      addFloatText(W / 2, H * 0.34, `第 ${waveNum} 波来袭`, C.COLORS.cyan, 1.25);
    }
    state.spawnTimer = 0.35;
    syncHUD();
  }

  function spawnEnemy(spec) {
    const p = state.player;
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 10; tries++) {
      const edge = Math.floor(Math.random() * 4);
      if (edge === 0) {
        x = rand(60, W - 60);
        y = rand(76, 120);
      } else if (edge === 1) {
        x = rand(W - 110, W - 50);
        y = rand(90, H - 70);
      } else if (edge === 2) {
        x = rand(60, W - 60);
        y = rand(H - 110, H - 55);
      } else {
        x = rand(50, 110);
        y = rand(90, H - 70);
      }
      if (dist(x, y, p.x, p.y) > 190) break;
    }

    const waveScale = 1 + (state.wave - 1) * 0.22;
    const polarity = Math.random() < 0.5 ? C.POLARITY.SOLAR : C.POLARITY.VOID;

    if (spec.type === "boss") {
      x = W / 2;
      y = Math.max(130, H * 0.22);
      const maxHp = Math.round(1150 * (1 + (state.wave / 3 - 1) * 0.65));
      state.enemies.push({
        type: "boss",
        name: spec.name,
        x,
        y,
        vx: 0,
        vy: 0,
        radius: 36,
        hp: maxHp,
        maxHp,
        polarity,
        spawnWarmup: 0.9,
        phaseTimer: 1.6,
        patternIdx: 0,
        spiralAngle: 0,
        laserAngle: 0,
        laserCharge: 0,
        laserFiring: 0,
        hitFlash: 0,
        scoreVal: 1200,
      });
      return;
    }

    const baseStats = {
      drifter: { r: 14, hp: 38, spd: 165, score: 50 },
      turret: { r: 17, hp: 72, spd: 78, score: 95 },
      lancer: { r: 15, hp: 62, spd: 110, score: 110 },
      carrier: { r: 24, hp: 165, spd: 56, score: 200 },
    }[spec.type];

    state.enemies.push({
      type: spec.type,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: baseStats.r,
      hp: Math.round(baseStats.hp * waveScale),
      maxHp: Math.round(baseStats.hp * waveScale),
      speed: baseStats.spd * (1 + Math.min(0.45, state.wave * 0.03)),
      polarity,
      spawnWarmup: 0.55,
      shootTimer: rand(0.7, 1.6),
      chargeTimer: 0,
      lungeTimer: 0,
      lungeDirX: 0,
      lungeDirY: 0,
      spiralOffset: rand(0, Math.PI * 2),
      hitFlash: 0,
      scoreVal: baseStats.score,
    });
  }

  function fireEnemyBullet(x, y, vx, vy, polarity, radius = 5.5) {
    state.enemyBullets.push({ x, y, vx, vy, polarity, radius, life: 7 });
  }

  function togglePolarity() {
    if (!state || state.mode !== "playing") return;
    const p = state.player;
    p.polarity = p.polarity === C.POLARITY.SOLAR ? C.POLARITY.VOID : C.POLARITY.SOLAR;
    const col = C.COLORS[p.polarity].main;
    Audio.polaritySwitch(p.polarity);
    haptic(10);
    addRing(p.x, p.y, 70 + state.stats.polarityShockwave * 45, col, 3, 0.28);
    spawnParticles(p.x, p.y, col, 14, 60, 190, 2.8);

    if (state.stats.polarityShockwave > 0) {
      const shockR = 115 + state.stats.polarityShockwave * 35;
      const dmg = 26 * state.stats.polarityShockwave * state.stats.damageMult;
      for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
        const b = state.enemyBullets[i];
        if (b.polarity !== p.polarity && dist(p.x, p.y, b.x, b.y) <= shockR) {
          spawnParticles(b.x, b.y, col, 4, 30, 110, 2);
          state.enemyBullets.splice(i, 1);
        }
      }
      for (let i = state.enemies.length - 1; i >= 0; i--) {
        const e = state.enemies[i];
        if (e.spawnWarmup > 0) continue;
        const d = dist(p.x, p.y, e.x, e.y);
        if (d <= shockR + e.radius) {
          const nx = d > 0 ? (e.x - p.x) / d : 1;
          const ny = d > 0 ? (e.y - p.y) / d : 0;
          if (e.type !== "boss") {
            e.x = clamp(e.x + nx * 36, e.radius, W - e.radius);
            e.y = clamp(e.y + ny * 36, e.radius + 45, H - e.radius);
          }
          damageEnemy(e, dmg, p.polarity, true);
        }
      }
    }
    syncHUD();
  }

  function triggerDash() {
    if (!state || state.mode !== "playing") return;
    const p = state.player;
    if (p.dashCd > 0 || p.dashTimer > 0) return;

    let dx = 0;
    let dy = 0;
    if (keys["KeyW"] || keys["ArrowUp"]) dy -= 1;
    if (keys["KeyS"] || keys["ArrowDown"]) dy += 1;
    if (keys["KeyA"] || keys["ArrowLeft"]) dx -= 1;
    if (keys["KeyD"] || keys["ArrowRight"]) dx += 1;
    if (dx === 0 && dy === 0 && joystick.active && (joystick.dx !== 0 || joystick.dy !== 0)) {
      dx = joystick.dx;
      dy = joystick.dy;
    }
    if (dx === 0 && dy === 0) {
      dx = Math.cos(p.angle);
      dy = Math.sin(p.angle);
    } else {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
    }

    p.dashDirX = dx;
    p.dashDirY = dy;
    p.dashTimer = C.PLAYER.DASH_DURATION;
    p.dashCd = C.PLAYER.DASH_COOLDOWN * state.stats.dashCdMult;
    p.invuln = Math.max(p.invuln, C.PLAYER.DASH_DURATION + 0.12);
    p.dashStartX = p.x;
    p.dashStartY = p.y;

    state.bulletTimeTimer = 0.22;
    state.timeScale = 0.42;
    Audio.dash();
    haptic(18);
    addRing(p.x, p.y, 85, C.COLORS.cyan, 2.5, 0.26);
    spawnParticles(p.x, p.y, C.COLORS.cyan, 16, 80, 260, 2.6);
  }

  function triggerBurst() {
    if (!state || state.mode !== "playing") return;
    const p = state.player;
    if (p.energy < 100) return;
    p.energy = 0;
    p.invuln = Math.max(p.invuln, 0.75);
    state.hitstop = 0.055;
    addShake(15);
    Audio.burst();
    haptic([20, 30, 35]);
    addRing(p.x, p.y, Math.max(W, H) * 0.52, C.COLORS.cyan, 6, 0.55);
    addRing(p.x, p.y, Math.max(W, H) * 0.36, C.COLORS[p.polarity].main, 4, 0.42);
    addFloatText(p.x, p.y - 26, "星轨脉冲爆发！", C.COLORS.cyan, 1.35);

    // 将全屏敌方弹幕转化为追踪反击飞弹
    const convertedMax = Math.min(state.enemyBullets.length, 60);
    for (let i = 0; i < convertedMax; i++) {
      const b = state.enemyBullets[i];
      state.playerBullets.push({
        x: b.x,
        y: b.y,
        vx: (b.x - p.x) * 1.4,
        vy: (b.y - p.y) * 1.4,
        polarity: p.polarity,
        damage: 24 * state.stats.damageMult,
        pierce: 0,
        homing: true,
        radius: 5.5,
        life: 2.4,
        hitIds: new Set(),
      });
    }
    state.enemyBullets.length = 0;

    // 范围冲击伤害
    const burstDmg = 135 * state.stats.damageMult;
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      if (e.spawnWarmup > 0) continue;
      if (dist(p.x, p.y, e.x, e.y) <= 360 + e.radius) {
        damageEnemy(e, burstDmg, p.polarity, true);
      }
    }
    syncHUD();
  }

  function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    if (l2 === 0) return dist(px, py, x1, y1);
    let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
    t = clamp(t, 0, 1);
    return dist(px, py, x1 + t * (x2 - x1), y1 + t * (y2 - y1));
  }

  function damageEnemy(enemy, rawDmg, atkPolarity, allowChain = false) {
    if (!enemy || enemy.hp <= 0) return;
    const isCrit = enemy.polarity !== atkPolarity;
    const dmg = Math.round(rawDmg * (isCrit ? 1.75 : 0.85));
    enemy.hp -= dmg;
    enemy.hitFlash = 0.11;

    const col = isCrit ? C.COLORS[atkPolarity].main : "#dce7ff";
    if (dmg >= 18 || isCrit) {
      addFloatText(
        enemy.x + rand(-10, 10),
        enemy.y - enemy.radius - 4,
        isCrit ? `${dmg}!` : `${dmg}`,
        col,
        isCrit ? 1.08 : 0.88
      );
    }
    Audio.hit(isCrit);
    spawnParticles(enemy.x, enemy.y, col, isCrit ? 6 : 3, 50, 170, 2.2);

    // 连锁电弧
    if (allowChain && state.stats.chainArc > 0 && Math.random() < 0.32 + state.stats.chainArc * 0.1) {
      let chains = 0;
      const maxChains = 1 + state.stats.chainArc;
      for (let i = 0; i < state.enemies.length && chains < maxChains; i++) {
        const other = state.enemies[i];
        if (other !== enemy && other.hp > 0 && other.spawnWarmup <= 0) {
          if (dist(enemy.x, enemy.y, other.x, other.y) <= 175) {
            chains++;
            state.arcs.push({
              x1: enemy.x,
              y1: enemy.y,
              x2: other.x,
              y2: other.y,
              color: C.COLORS.cyan,
              life: 0.15,
            });
            other.hp -= Math.round(dmg * 0.55);
            other.hitFlash = 0.08;
            if (other.hp <= 0) handleEnemyKilled(other);
          }
        }
      }
    }

    if (enemy.hp <= 0) {
      handleEnemyKilled(enemy);
    }
  }

  function handleEnemyKilled(enemy) {
    if (enemy._dead) return;
    enemy._dead = true;
    const isBoss = enemy.type === "boss";
    const col = C.COLORS[enemy.polarity].main;

    Audio.kill(isBoss);
    addShake(isBoss ? 18 : 6);
    if (isBoss) state.hitstop = 0.07;

    addRing(enemy.x, enemy.y, isBoss ? 220 : 65, col, isBoss ? 5 : 2.5, isBoss ? 0.5 : 0.28);
    spawnParticles(enemy.x, enemy.y, col, isBoss ? 56 : 20, 60, isBoss ? 420 : 250, isBoss ? 4.2 : 3);
    spawnParticles(enemy.x, enemy.y, "#ffffff", isBoss ? 22 : 6, 40, 220, 2);

    state.combo = Math.min(8, +(state.combo + (isBoss ? 1.5 : 0.15)).toFixed(2));
    state.comboTimer = 3.4;
    state.maxCombo = Math.max(state.maxCombo, state.combo);

    const gained = Math.round(enemy.scoreVal * state.combo);
    state.score += gained;
    state.player.energy = Math.min(100, state.player.energy + (isBoss ? 50 : 6));

    if (isBoss) {
      addFloatText(enemy.x, enemy.y - 20, `首领击破 +${gained}`, C.COLORS.solar, 1.45);
      // 首领死亡清空其弹幕
      state.enemyBullets.length = 0;
    }

    // 引力奇点升级效果
    if (!isBoss && state.stats.singularityChance > 0 && Math.random() < state.stats.singularityChance) {
      state.singularities.push({
        x: enemy.x,
        y: enemy.y,
        r: 135,
        life: 2.6,
        tick: 0,
      });
    }
  }

  function hurtPlayer() {
    const p = state.player;
    if (p.invuln > 0 || state.mode !== "playing") return;
    p.hp -= 1;
    p.invuln = isTouchDevice ? Math.max(C.PLAYER.INVULN_HIT, 1.25) : C.PLAYER.INVULN_HIT;
    state.combo = 1;
    state.comboTimer = 0;
    state.hitstop = 0.05;
    addShake(14);
    Audio.hurt();
    haptic(45);
    addRing(p.x, p.y, 120, C.COLORS.danger, 4, 0.35);
    spawnParticles(p.x, p.y, C.COLORS.danger, 24, 90, 310, 3.2);
    addFloatText(p.x, p.y - 22, "护甲受损 -1", C.COLORS.danger, 1.15);

    // 受击清除贴脸弹幕避免连环瞬秒
    for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
      if (dist(p.x, p.y, state.enemyBullets[i].x, state.enemyBullets[i].y) < 110) {
        state.enemyBullets.splice(i, 1);
      }
    }

    if (p.hp <= 0) {
      p.hp = 0;
      endGame();
    }
    syncHUD();
  }

  function shootPlayerWeapon() {
    const p = state.player;
    const total = 1 + state.stats.extraShots;
    const spread = 0.11;
    const spd = C.PLAYER.BULLET_SPEED * state.stats.bulletSpeedMult;
    const dmg = C.PLAYER.BULLET_DAMAGE * state.stats.damageMult;
    const col = C.COLORS[p.polarity].main;

    for (let i = 0; i < total; i++) {
      const offset = (i - (total - 1) / 2) * spread;
      const ang = p.angle + offset;
      state.playerBullets.push({
        x: p.x + Math.cos(ang) * 16,
        y: p.y + Math.sin(ang) * 16,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        polarity: p.polarity,
        damage: dmg,
        pierce: state.stats.pierce,
        homing: false,
        radius: 4.5,
        life: 1.5,
        hitIds: new Set(),
      });
    }
    Audio.shoot(p.polarity);
    spawnParticles(
      p.x + Math.cos(p.angle) * 16,
      p.y + Math.sin(p.angle) * 16,
      col,
      2,
      50,
      120,
      1.8
    );
  }

  function update(dt) {
    if (state.mode === "menu") {
      state.time += dt;
      return;
    }
    if (state.mode !== "playing") return;

    if (state.hitstop > 0) {
      state.hitstop -= dt;
      return;
    }

    if (state.bulletTimeTimer > 0) {
      state.bulletTimeTimer -= dt;
      if (state.bulletTimeTimer <= 0) {
        state.timeScale = 1;
      }
    }

    const worldDt = dt * state.timeScale;
    state.time += dt;

    if (state.shake > 0) {
      state.shake = Math.max(0, state.shake - dt * 42);
      state.shakeX = rand(-state.shake, state.shake);
      state.shakeY = rand(-state.shake, state.shake);
    } else {
      state.shakeX = 0;
      state.shakeY = 0;
    }

    // 连击衰减
    if (state.combo > 1) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = Math.max(1, +(state.combo - dt * 0.7).toFixed(2));
      }
    }

    const p = state.player;
    if (p.invuln > 0) p.invuln -= dt;
    if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
    if (p.fireCd > 0) p.fireCd = Math.max(0, p.fireCd - dt);

    // 移动与冲刺
    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.x += p.dashDirX * C.PLAYER.DASH_SPEED * dt;
      p.y += p.dashDirY * C.PLAYER.DASH_SPEED * dt;
      state.afterimages.push({
        x: p.x,
        y: p.y,
        angle: p.angle,
        color: C.COLORS[p.polarity].main,
        life: 0.24,
        maxLife: 0.24,
      });
      if (p.dashTimer <= 0) {
        // 冲刺结束生成裂隙斩击线
        state.slashes.push({
          x1: p.dashStartX,
          y1: p.dashStartY,
          x2: p.x,
          y2: p.y,
          timer: 0.16,
          color: C.COLORS.cyan,
        });
        if (state.stats.dashTurret > 0) {
          state.turrets.push({
            x: p.x,
            y: p.y,
            polarity: p.polarity,
            life: 4.5 + state.stats.dashTurret * 1.2,
            fireCd: 0.15,
          });
        }
      }
    } else {
      let mx = 0;
      let my = 0;
      if (keys["KeyW"] || keys["ArrowUp"]) my -= 1;
      if (keys["KeyS"] || keys["ArrowDown"]) my += 1;
      if (keys["KeyA"] || keys["ArrowLeft"]) mx -= 1;
      if (keys["KeyD"] || keys["ArrowRight"]) mx += 1;
      if (mx !== 0 || my !== 0) {
        const len = Math.hypot(mx, my);
        mx /= len;
        my /= len;
      } else if (joystick.active) {
        mx = joystick.dx;
        my = joystick.dy;
      }
      const targetVx = mx * C.PLAYER.SPEED;
      const targetVy = my * C.PLAYER.SPEED;
      p.vx += (targetVx - p.vx) * Math.min(1, dt * 16);
      p.vy += (targetVy - p.vy) * Math.min(1, dt * 16);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    p.x = clamp(p.x, 24, W - 24);
    p.y = clamp(p.y, 68, H - 24);

    // 瞄准方向：
    // 1) 手机右摇杆拖动时精准双摇杆瞄准
    // 2) 桌面端鼠标瞄准
    // 3) 手机未拉右摇杆时：默认“双摇杆/航向模式”仅沿移动航向射击（带正前方 ±14° 窄角微修正，不再360°自动回头秒杀）；若手动切到“辅瞄”则温和锁最近敌
    if (aimTouch.active && aimTouch.hasDir) {
      p.angle = Math.atan2(aimTouch.dy, aimTouch.dx);
    } else if (mouse.active && !isTouchDevice) {
      p.angle = Math.atan2(mouse.y - p.y, mouse.x - p.x);
    } else if (isTouchDevice && mobileAimMode === "twinstick") {
      if (joystick.active && (joystick.dx !== 0 || joystick.dy !== 0)) {
        const moveAng = Math.atan2(joystick.dy, joystick.dx);
        let targetAng = moveAng;
        let bestConeDist = 340;
        for (const e of state.enemies) {
          if (e.spawnWarmup > 0) continue;
          const d = dist(p.x, p.y, e.x, e.y);
          if (d > bestConeDist) continue;
          const ea = Math.atan2(e.y - p.y, e.x - p.x);
          let diff = ea - moveAng;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) <= 0.24) {
            bestConeDist = d;
            targetAng = moveAng + diff * 0.65;
          }
        }
        p.angle = targetAng;
      }
    } else if (state.enemies.length > 0) {
      let nearest = null;
      let minD = Infinity;
      for (const e of state.enemies) {
        const d = dist(p.x, p.y, e.x, e.y);
        if (d < minD) {
          minD = d;
          nearest = e;
        }
      }
      if (nearest) p.angle = Math.atan2(nearest.y - p.y, nearest.x - p.x);
    } else if (joystick.active && (joystick.dx !== 0 || joystick.dy !== 0)) {
      p.angle = Math.atan2(joystick.dy, joystick.dx);
    }

    // 射击：双摇杆主动拉右摇杆时即开火；否则跟随自动火或鼠标左键
    const wantsFire = state.autoFire || mouse.down || (aimTouch.active && aimTouch.hasDir);
    if (wantsFire && p.fireCd <= 0 && p.dashTimer <= 0) {
      shootPlayerWeapon();
      p.fireCd = C.PLAYER.FIRE_RATE * state.stats.fireRateMult;
    }

    // 环绕僚机更新
    if (state.stats.drones > 0) {
      p.droneAngle += dt * 2.6;
      const count = state.stats.drones;
      for (let i = 0; i < count; i++) {
        const ang = p.droneAngle + (i * Math.PI * 2) / count;
        const dx = p.x + Math.cos(ang) * 44;
        const dy = p.y + Math.sin(ang) * 44;
        // 僚机拦截异色弹幕
        for (let bi = state.enemyBullets.length - 1; bi >= 0; bi--) {
          const b = state.enemyBullets[bi];
          if (dist(dx, dy, b.x, b.y) < 13 + b.radius) {
            spawnParticles(b.x, b.y, C.COLORS.cyan, 4, 30, 90, 2);
            state.enemyBullets.splice(bi, 1);
          }
        }
        // 僚机协同射击
        if (Math.floor((state.time + i * 0.17) * 3.2) !== Math.floor((state.time - dt + i * 0.17) * 3.2)) {
          const target = state.enemies[i % Math.max(1, state.enemies.length)];
          if (target && target.spawnWarmup <= 0) {
            const ta = Math.atan2(target.y - dy, target.x - dx);
            state.playerBullets.push({
              x: dx,
              y: dy,
              vx: Math.cos(ta) * 760,
              vy: Math.sin(ta) * 760,
              polarity: p.polarity,
              damage: 11 * state.stats.damageMult,
              pierce: 0,
              homing: false,
              radius: 3.2,
              life: 1.1,
              hitIds: new Set(),
            });
          }
        }
      }
    }

    // 轨道聚能炮升级
    if (state.stats.orbitalStrike > 0 && state.enemies.length > 0) {
      state.orbitalTimer -= worldDt;
      if (state.orbitalTimer <= 0) {
        state.orbitalTimer = Math.max(1.8, 4.4 - state.stats.orbitalStrike * 0.7);
        const valid = state.enemies.filter((e) => e.spawnWarmup <= 0);
        if (valid.length > 0) {
          const target = valid[Math.floor(Math.random() * valid.length)];
          state.orbitalBeams.push({
            x: target.x,
            y: target.y,
            r: 58 + state.stats.orbitalStrike * 14,
            delay: 0.55,
            hit: false,
            life: 0.9,
          });
        }
      }
    }

    // 波次生成队列
    if (state.spawnQueue.length > 0) {
      state.spawnTimer -= worldDt;
      if (state.spawnTimer <= 0) {
        const nextSpec = state.spawnQueue.shift();
        spawnEnemy(nextSpec);
        state.spawnTimer = nextSpec.type === "boss" ? 1.2 : Math.max(0.28, 0.9 - state.wave * 0.05);
      }
    }

    // 裂隙斩击引爆
    for (let i = state.slashes.length - 1; i >= 0; i--) {
      const s = state.slashes[i];
      s.timer -= dt;
      if (s.timer <= 0) {
        Audio.slashDetonate();
        addShake(7);
        const slashDmg = 68 * state.stats.damageMult;
        for (let ei = state.enemies.length - 1; ei >= 0; ei--) {
          const e = state.enemies[ei];
          if (e.spawnWarmup > 0) continue;
          if (pointToSegmentDist(e.x, e.y, s.x1, s.y1, s.x2, s.y2) <= e.radius + 26) {
            damageEnemy(e, slashDmg, p.polarity, true);
          }
        }
        for (let k = 0; k <= 6; k++) {
          const t = k / 6;
          spawnParticles(s.x1 + (s.x2 - s.x1) * t, s.y1 + (s.y2 - s.y1) * t, C.COLORS.cyan, 4, 40, 180, 2.5);
        }
        state.slashes.splice(i, 1);
      }
    }

    // 浮游炮台更新
    for (let i = state.turrets.length - 1; i >= 0; i--) {
      const t = state.turrets[i];
      t.life -= worldDt;
      t.fireCd -= worldDt;
      if (t.fireCd <= 0 && state.enemies.length > 0) {
        let best = null;
        let minD = Infinity;
        for (const e of state.enemies) {
          if (e.spawnWarmup > 0) continue;
          const d = dist(t.x, t.y, e.x, e.y);
          if (d < minD) {
            minD = d;
            best = e;
          }
        }
        if (best) {
          const a = Math.atan2(best.y - t.y, best.x - t.x);
          state.playerBullets.push({
            x: t.x,
            y: t.y,
            vx: Math.cos(a) * 820,
            vy: Math.sin(a) * 820,
            polarity: p.polarity,
            damage: 16 * state.stats.damageMult,
            pierce: 0,
            homing: false,
            radius: 3.6,
            life: 1.2,
            hitIds: new Set(),
          });
          t.fireCd = 0.24;
        }
      }
      if (t.life <= 0) state.turrets.splice(i, 1);
    }

    // 引力奇点更新
    for (let i = state.singularities.length - 1; i >= 0; i--) {
      const sg = state.singularities[i];
      sg.life -= worldDt;
      sg.tick += worldDt;
      for (const e of state.enemies) {
        if (e.type === "boss" || e.spawnWarmup > 0) continue;
        const d = dist(sg.x, sg.y, e.x, e.y);
        if (d < sg.r && d > 8) {
          e.x += ((sg.x - e.x) / d) * 140 * worldDt;
          e.y += ((sg.y - e.y) / d) * 140 * worldDt;
        }
      }
      if (sg.tick >= 0.32) {
        sg.tick = 0;
        for (let ei = state.enemies.length - 1; ei >= 0; ei--) {
          const e = state.enemies[ei];
          if (e.spawnWarmup <= 0 && dist(sg.x, sg.y, e.x, e.y) < sg.r) {
            damageEnemy(e, 14 * state.stats.damageMult, p.polarity, false);
          }
        }
      }
      if (sg.life <= 0) state.singularities.splice(i, 1);
    }

    // 轨道光柱更新
    for (let i = state.orbitalBeams.length - 1; i >= 0; i--) {
      const ob = state.orbitalBeams[i];
      ob.life -= worldDt;
      ob.delay -= worldDt;
      if (!ob.hit && ob.delay <= 0) {
        ob.hit = true;
        addShake(9);
        addRing(ob.x, ob.y, ob.r * 1.4, C.COLORS.cyan, 4, 0.32);
        spawnParticles(ob.x, ob.y, C.COLORS.cyan, 22, 70, 290, 3);
        for (let ei = state.enemies.length - 1; ei >= 0; ei--) {
          const e = state.enemies[ei];
          if (e.spawnWarmup <= 0 && dist(ob.x, ob.y, e.x, e.y) <= ob.r + e.radius) {
            damageEnemy(e, (80 + state.stats.orbitalStrike * 28) * state.stats.damageMult, p.polarity, true);
          }
        }
      }
      if (ob.life <= 0) state.orbitalBeams.splice(i, 1);
    }

    // 玩家子弹更新
    for (let i = state.playerBullets.length - 1; i >= 0; i--) {
      const b = state.playerBullets[i];
      b.life -= dt;
      if (b.homing && state.enemies.length > 0) {
        let best = null;
        let minD = Infinity;
        for (const e of state.enemies) {
          if (e.spawnWarmup > 0) continue;
          const d = dist(b.x, b.y, e.x, e.y);
          if (d < minD) {
            minD = d;
            best = e;
          }
        }
        if (best) {
          const ta = Math.atan2(best.y - b.y, best.x - b.x);
          const curSpd = Math.max(460, Math.hypot(b.vx, b.vy));
          b.vx += (Math.cos(ta) * curSpd - b.vx) * Math.min(1, dt * 8);
          b.vy += (Math.sin(ta) * curSpd - b.vy) * Math.min(1, dt * 8);
        }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      let removed = b.life <= 0 || b.x < -30 || b.x > W + 30 || b.y < -30 || b.y > H + 30;
      if (!removed) {
        for (let ei = state.enemies.length - 1; ei >= 0; ei--) {
          const e = state.enemies[ei];
          if (e.spawnWarmup > 0 || b.hitIds.has(e)) continue;
          if (dist(b.x, b.y, e.x, e.y) <= b.radius + e.radius) {
            b.hitIds.add(e);
            damageEnemy(e, b.damage, b.polarity, true);
            if (b.pierce > 0) {
              b.pierce--;
            } else {
              removed = true;
              break;
            }
          }
        }
      }
      if (removed) state.playerBullets.splice(i, 1);
    }

    // 敌人更新与 AI
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      if (e._dead || e.hp <= 0) {
        state.enemies.splice(i, 1);
        continue;
      }
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.spawnWarmup > 0) {
        e.spawnWarmup -= worldDt;
        continue;
      }

      const angToP = Math.atan2(p.y - e.y, p.x - e.x);
      const dToP = dist(e.x, e.y, p.x, p.y);

      if (e.type === "drifter") {
        e.x += Math.cos(angToP) * e.speed * worldDt;
        e.y += Math.sin(angToP) * e.speed * worldDt;
      } else if (e.type === "turret") {
        if (dToP > 260) {
          e.x += Math.cos(angToP) * e.speed * worldDt;
          e.y += Math.sin(angToP) * e.speed * worldDt;
        } else if (dToP < 165) {
          e.x -= Math.cos(angToP) * e.speed * worldDt;
          e.y -= Math.sin(angToP) * e.speed * worldDt;
        } else {
          e.x += Math.cos(angToP + Math.PI / 2) * e.speed * 0.7 * worldDt;
          e.y += Math.sin(angToP + Math.PI / 2) * e.speed * 0.7 * worldDt;
        }
        e.shootTimer -= worldDt;
        if (e.shootTimer <= 0) {
          e.shootTimer = 1.65;
          e.spiralOffset += 0.45;
          const bPol = e.polarity;
          for (let k = 0; k < 5; k++) {
            const a = angToP + (k - 2) * 0.24;
            fireEnemyBullet(e.x, e.y, Math.cos(a) * 210, Math.sin(a) * 210, bPol, 5.5);
          }
        }
      } else if (e.type === "lancer") {
        if (e.lungeTimer > 0) {
          e.lungeTimer -= worldDt;
          e.x += e.lungeDirX * 540 * worldDt;
          e.y += e.lungeDirY * 540 * worldDt;
        } else if (e.chargeTimer > 0) {
          e.chargeTimer -= worldDt;
          if (e.chargeTimer <= 0) {
            e.lungeTimer = 0.48;
            spawnParticles(e.x, e.y, C.COLORS[e.polarity].main, 10, 60, 200, 2.5);
          }
        } else {
          e.x += Math.cos(angToP) * e.speed * worldDt;
          e.y += Math.sin(angToP) * e.speed * worldDt;
          e.shootTimer -= worldDt;
          if (e.shootTimer <= 0 && dToP < 420) {
            e.chargeTimer = 0.85;
            e.lungeDirX = Math.cos(angToP);
            e.lungeDirY = Math.sin(angToP);
            e.shootTimer = 2.6;
          }
        }
      } else if (e.type === "carrier") {
        e.x += Math.cos(angToP) * e.speed * worldDt;
        e.y += Math.sin(angToP) * e.speed * worldDt;
        e.shootTimer -= worldDt;
        if (e.shootTimer <= 0) {
          e.shootTimer = 2.4;
          const count = 10;
          for (let k = 0; k < count; k++) {
            const a = (k * Math.PI * 2) / count + state.time;
            const bPol = k % 2 === 0 ? C.POLARITY.SOLAR : C.POLARITY.VOID;
            fireEnemyBullet(e.x, e.y, Math.cos(a) * 165, Math.sin(a) * 165, bPol, 6);
          }
        }
      } else if (e.type === "boss") {
        // Boss 横向漂移与阶段行为
        const targetX = W / 2 + Math.sin(state.time * 0.75) * Math.min(240, W * 0.28);
        const targetY = Math.max(125, H * 0.22) + Math.cos(state.time * 0.55) * 32;
        e.x += (targetX - e.x) * Math.min(1, worldDt * 2.2);
        e.y += (targetY - e.y) * Math.min(1, worldDt * 2.2);

        e.phaseTimer -= worldDt;
        if (e.laserCharge > 0) {
          e.laserCharge -= worldDt;
          if (e.laserCharge <= 0) {
            e.laserFiring = 1.15;
            addShake(8);
          }
        } else if (e.laserFiring > 0) {
          e.laserFiring -= worldDt;
          e.laserAngle += worldDt * 0.58;
          // 判定4向旋转激光碰撞
          for (let b = 0; b < 4; b++) {
            const la = e.laserAngle + (b * Math.PI) / 2;
            const lx2 = e.x + Math.cos(la) * 1200;
            const ly2 = e.y + Math.sin(la) * 1200;
            if (pointToSegmentDist(p.x, p.y, e.x, e.y, lx2, ly2) <= p.radius + 7) {
              hurtPlayer();
            }
          }
        } else if (e.phaseTimer <= 0) {
          e.patternIdx = (e.patternIdx + 1) % 3;
          if (e.patternIdx === 0) {
            // 极性切换 + 双色螺旋弹幕
            e.polarity = e.polarity === C.POLARITY.SOLAR ? C.POLARITY.VOID : C.POLARITY.SOLAR;
            e.phaseTimer = 3.2;
          } else if (e.patternIdx === 1) {
            // 扇形爆发
            e.phaseTimer = 2.4;
            for (let wave = 0; wave < 2; wave++) {
              const pol = wave === 0 ? C.POLARITY.SOLAR : C.POLARITY.VOID;
              for (let k = -4; k <= 4; k++) {
                const a = angToP + k * 0.16 + wave * 0.08;
                const spd = 210 + wave * 45;
                fireEnemyBullet(e.x, e.y, Math.cos(a) * spd, Math.sin(a) * spd, pol, 6.5);
              }
            }
          } else {
            // 十字激光预警
            e.laserAngle = angToP - 0.35;
            e.laserCharge = 0.95;
            e.phaseTimer = 2.8;
          }
        }

        // Boss 阶段0持续旋转双色螺旋弹幕
        if (e.patternIdx === 0 && e.laserCharge <= 0 && e.laserFiring <= 0) {
          e.spiralAngle += worldDt * 3.4;
          if (Math.floor((state.time) * 8) !== Math.floor((state.time - worldDt) * 8)) {
            for (let arm = 0; arm < 4; arm++) {
              const a = e.spiralAngle + (arm * Math.PI) / 2;
              const pol = arm % 2 === 0 ? C.POLARITY.SOLAR : C.POLARITY.VOID;
              fireEnemyBullet(e.x, e.y, Math.cos(a) * 195, Math.sin(a) * 195, pol, 5.5);
            }
          }
        }
      }

      e.x = clamp(e.x, e.radius + 10, W - e.radius - 10);
      e.y = clamp(e.y, e.radius + 54, H - e.radius - 10);

      // 与玩家碰撞
      if (dist(e.x, e.y, p.x, p.y) <= e.radius + p.radius - 2) {
        if (p.dashTimer <= 0) {
          hurtPlayer();
        }
      }
    }

    // 敌方弹幕更新与极性吸收判定
    for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
      const b = state.enemyBullets[i];
      b.life -= worldDt;
      b.x += b.vx * worldDt;
      b.y += b.vy * worldDt;

      if (b.life <= 0 || b.x < -30 || b.x > W + 30 || b.y < -30 || b.y > H + 30) {
        state.enemyBullets.splice(i, 1);
        continue;
      }

      const d = dist(b.x, b.y, p.x, p.y);
      const isSamePolarity = b.polarity === p.polarity;
      const absorbRadius = p.radius + b.radius + 10;
      const hitRadius = p.radius + b.radius - 3;

      if (isSamePolarity && d <= absorbRadius) {
        // 同色吸收！
        state.enemyBullets.splice(i, 1);
        state.absorbedTotal += 1;
        state.combo = Math.min(8, +(state.combo + 0.08).toFixed(2));
        state.comboTimer = 3.2;
        state.maxCombo = Math.max(state.maxCombo, state.combo);
        p.energy = Math.min(100, p.energy + 7 + state.stats.absorbEnergyBonus);
        state.score += Math.round(18 * state.combo);

        Audio.absorb(state.combo);
        spawnParticles(b.x, b.y, C.COLORS[p.polarity].main, 5, 30, 120, 2.2);

        if (state.absorbedTotal % 25 === 0 && p.hp < p.maxHp) {
          p.hp += 1;
          addFloatText(p.x, p.y - 26, "吸收共鸣 +1 装甲", C.COLORS.success, 1.1);
        }
      } else if (!isSamePolarity && d <= hitRadius) {
        state.enemyBullets.splice(i, 1);
        hurtPlayer();
      }
    }

    // 视觉效果更新
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }

    for (let i = state.rings.length - 1; i >= 0; i--) {
      const r = state.rings[i];
      r.life -= dt;
      const progress = 1 - r.life / r.maxLife;
      r.r = 8 + (r.maxR - 8) * (1 - (1 - progress) ** 2);
      if (r.life <= 0) state.rings.splice(i, 1);
    }

    for (let i = state.gridImpulses.length - 1; i >= 0; i--) {
      const g = state.gridImpulses[i];
      g.life -= dt;
      const t = 1 - g.life / g.maxLife;
      g.r = g.maxR * t;
      if (g.life <= 0) state.gridImpulses.splice(i, 1);
    }

    for (let i = state.arcs.length - 1; i >= 0; i--) {
      state.arcs[i].life -= dt;
      if (state.arcs[i].life <= 0) state.arcs.splice(i, 1);
    }

    for (let i = state.afterimages.length - 1; i >= 0; i--) {
      state.afterimages[i].life -= dt;
      if (state.afterimages[i].life <= 0) state.afterimages.splice(i, 1);
    }

    for (let i = state.floatTexts.length - 1; i >= 0; i--) {
      const ft = state.floatTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) state.floatTexts.splice(i, 1);
    }

    // 波次结束检测
    if (state.spawnQueue.length === 0 && state.enemies.length === 0) {
      state.waveClearDelay += dt;
      if (state.waveClearDelay >= 0.85) {
        state.waveClearDelay = 0;
        openUpgradeScreen();
      }
    }

    syncHUD();
  }

  function render() {
    // 每帧应用镜头缩放（世界坐标 → 屏幕坐标）
    ctx.setTransform(dpr * viewZoom, 0, 0, dpr * viewZoom, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (state && state.shake > 0) {
      ctx.translate(state.shakeX, state.shakeY);
    }

    drawBackground();

    if (state && state.mode !== "menu") {
      drawGridImpulses();
      drawSingularities();
      drawOrbitalBeams();
      drawSlashes();
      drawAfterimages();
      drawTurrets();
      drawEnemies();
      drawPlayer();
      drawBullets();
      drawArcs();
      drawRings();
      drawParticles();
      drawFloatTexts();
      drawJoystick();
    }

    ctx.restore();
  }

  function drawJoystick() {
    if (!state || state.mode !== "playing") return;

    // 激光准星跟随玩家（世界空间，随镜头缩放）
    if (aimTouch.active && aimTouch.hasDir) {
      const p = state.player;
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = C.COLORS.cyan;
      ctx.setLineDash([6, 8]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(p.angle) * 20, p.y + Math.sin(p.angle) * 20);
      ctx.lineTo(p.x + Math.cos(p.angle) * 210, p.y + Math.sin(p.angle) * 210);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 摇杆基座与旋钮（屏幕空间，尺寸不随镜头缩放变化）
    ctx.save();
    ctx.scale(1 / viewZoom, 1 / viewZoom);

    if (joystick.active) {
      const col = C.COLORS[state.player.polarity].main;
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(joystick.baseX, joystick.baseY, joystick.maxR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = 0.14;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(joystick.baseX, joystick.baseY, joystick.maxR, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.85;
      ctx.fillStyle = col;
      ctx.shadowBlur = 14;
      ctx.shadowColor = col;
      ctx.beginPath();
      ctx.arc(joystick.curX, joystick.curY, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (aimTouch.active) {
      const col = C.COLORS.cyan;
      ctx.save();
      ctx.globalAlpha = 0.48;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(aimTouch.baseX, aimTouch.baseY, aimTouch.maxR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = 0.14;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(aimTouch.baseX, aimTouch.baseY, aimTouch.maxR, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.88;
      ctx.fillStyle = col;
      ctx.shadowBlur = 14;
      ctx.shadowColor = col;
      ctx.beginPath();
      ctx.arc(aimTouch.curX, aimTouch.curY, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  function drawBackground() {
    const p = state ? state.player : { x: W / 2, y: H / 2 };
    const px = (p.x - W / 2) * 0.04;
    const py = (p.y - H / 2) * 0.04;

    // 星空
    for (const s of stars) {
      const x = ((s.x * W - px * s.z) % W + W) % W;
      const y = ((s.y * H - py * s.z) % H + H) % H;
      const alpha = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin((state ? state.time : 0) * 2 + s.phase));
      ctx.fillStyle = `rgba(185, 212, 255, ${alpha.toFixed(2)})`;
      ctx.fillRect(x, y, s.size, s.size);
    }

    // 响应式网格
    const step = 54;
    ctx.strokeStyle = "rgba(74, 112, 204, 0.11)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = (-(px * 0.6) % step + step) % step; x < W; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
    }
    for (let y = (-(py * 0.6) % step + step) % step; y < H; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();
  }

  function drawGridImpulses() {
    for (const g of state.gridImpulses) {
      const alpha = (g.life / g.maxLife) * 0.24;
      ctx.strokeStyle = `rgba(62, 232, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawSingularities() {
    for (const sg of state.singularities) {
      const alpha = Math.min(1, sg.life / 0.6);
      const grad = ctx.createRadialGradient(sg.x, sg.y, 4, sg.x, sg.y, sg.r);
      grad.addColorStop(0, `rgba(194, 109, 255, ${0.55 * alpha})`);
      grad.addColorStop(0.45, `rgba(62, 232, 255, ${0.18 * alpha})`);
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sg.x, sg.y, sg.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#080412";
      ctx.beginPath();
      ctx.arc(sg.x, sg.y, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawOrbitalBeams() {
    for (const ob of state.orbitalBeams) {
      if (ob.delay > 0) {
        ctx.strokeStyle = "rgba(62, 232, 255, 0.65)";
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ob.x, ob.y, ob.r * (0.4 + 0.6 * (1 - ob.delay / 0.55)), 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        const a = Math.max(0, ob.life / 0.35);
        const grad = ctx.createLinearGradient(ob.x - ob.r, 0, ob.x + ob.r, 0);
        grad.addColorStop(0, "rgba(62, 232, 255, 0)");
        grad.addColorStop(0.5, `rgba(155, 248, 255, ${0.75 * a})`);
        grad.addColorStop(1, "rgba(62, 232, 255, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(ob.x - ob.r, 0, ob.r * 2, ob.y);
      }
    }
  }

  function drawSlashes() {
    for (const s of state.slashes) {
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawAfterimages() {
    for (const im of state.afterimages) {
      const a = (im.life / im.maxLife) * 0.48;
      ctx.save();
      ctx.translate(im.x, im.y);
      ctx.rotate(im.angle);
      ctx.globalAlpha = a;
      ctx.fillStyle = im.color;
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-11, -10);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-11, 10);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawTurrets() {
    for (const t of state.turrets) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(state.time * 2.5);
      ctx.strokeStyle = C.COLORS.cyan;
      ctx.lineWidth = 2;
      ctx.strokeRect(-7, -7, 14, 14);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPlayer() {
    const p = state.player;
    const polCol = C.COLORS[p.polarity];

    // 极性护盾吸收光环
    ctx.save();
    ctx.strokeStyle = polCol.glow;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius + 9 + Math.sin(state.time * 7) * 1.5, 0, Math.PI * 2);
    ctx.stroke();

    // 僚机
    if (state.stats.drones > 0) {
      for (let i = 0; i < state.stats.drones; i++) {
        const ang = p.droneAngle + (i * Math.PI * 2) / state.stats.drones;
        const dx = p.x + Math.cos(ang) * 44;
        const dy = p.y + Math.sin(ang) * 44;
        ctx.fillStyle = C.COLORS.cyan;
        ctx.shadowBlur = 10;
        ctx.shadowColor = C.COLORS.cyan;
        ctx.beginPath();
        ctx.arc(dx, dy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    }

    if (p.invuln > 0 && Math.floor(state.time * 24) % 2 === 0 && p.dashTimer <= 0) {
      ctx.globalAlpha = 0.45;
    }

    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.shadowBlur = 18;
    ctx.shadowColor = polCol.main;

    // 战机主体
    ctx.fillStyle = polCol.main;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, -12);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-12, 12);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = polCol.core;
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-5, -5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawEnemies() {
    for (const e of state.enemies) {
      const col = e.hitFlash > 0 ? "#ffffff" : C.COLORS[e.polarity].main;
      ctx.save();

      if (e.spawnWarmup > 0) {
        const prog = 1 - e.spawnWarmup / (e.type === "boss" ? 0.9 : 0.55);
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.7;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius * (2.1 - prog), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      // Lancer 冲锋预警线
      if (e.type === "lancer" && e.chargeTimer > 0) {
        ctx.strokeStyle = "rgba(255, 79, 121, 0.75)";
        ctx.setLineDash([7, 5]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + e.lungeDirX * 260, e.y + e.lungeDirY * 260);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Boss 旋转激光预警与发射
      if (e.type === "boss") {
        if (e.laserCharge > 0) {
          ctx.strokeStyle = "rgba(255, 79, 121, 0.6)";
          ctx.setLineDash([10, 8]);
          ctx.lineWidth = 2.5;
          for (let b = 0; b < 4; b++) {
            const la = e.laserAngle + (b * Math.PI) / 2;
            ctx.beginPath();
            ctx.moveTo(e.x, e.y);
            ctx.lineTo(e.x + Math.cos(la) * 1200, e.y + Math.sin(la) * 1200);
            ctx.stroke();
          }
          ctx.setLineDash([]);
        } else if (e.laserFiring > 0) {
          ctx.shadowBlur = 18;
          ctx.shadowColor = C.COLORS.danger;
          for (let b = 0; b < 4; b++) {
            const la = e.laserAngle + (b * Math.PI) / 2;
            ctx.strokeStyle = C.COLORS.danger;
            ctx.lineWidth = 10;
            ctx.beginPath();
            ctx.moveTo(e.x, e.y);
            ctx.lineTo(e.x + Math.cos(la) * 1200, e.y + Math.sin(la) * 1200);
            ctx.stroke();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 3;
            ctx.stroke();
          }
          ctx.shadowBlur = 0;
        }
      }

      ctx.translate(e.x, e.y);
      ctx.strokeStyle = col;
      ctx.fillStyle = "rgba(10, 14, 30, 0.88)";
      ctx.lineWidth = e.type === "boss" ? 3.5 : 2.3;

      const sides = e.type === "drifter" ? 3 : e.type === "lancer" ? 4 : e.type === "turret" ? 6 : 8;
      const rot = e.type === "drifter"
        ? Math.atan2(state.player.y - e.y, state.player.x - e.x)
        : state.time * (e.type === "boss" ? 0.9 : 1.3);

      ctx.rotate(rot);
      ctx.beginPath();
      for (let s = 0; s < sides; s++) {
        const a = (s * Math.PI * 2) / sides;
        const r = s % 2 === 0 && e.type === "boss" ? e.radius * 1.12 : e.radius;
        if (s === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(0, 0, e.type === "boss" ? 11 : 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // 普通敌人血条
      if (e.type !== "boss" && e.hp < e.maxHp) {
        const bw = e.radius * 2;
        ctx.fillStyle = "rgba(0,0,0,0.55)";
        ctx.fillRect(e.x - bw / 2, e.y + e.radius + 6, bw, 4);
        ctx.fillStyle = col;
        ctx.fillRect(e.x - bw / 2, e.y + e.radius + 6, bw * Math.max(0, e.hp / e.maxHp), 4);
      }
    }
  }

  function drawBullets() {
    ctx.save();
    // 用双层圆替代 shadowBlur 发光：视觉近似但渲染开销大幅降低（手机帧率关键优化）
    for (const b of state.playerBullets) {
      const col = C.COLORS[b.polarity].main;
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    for (const b of state.enemyBullets) {
      const col = C.COLORS[b.polarity].main;
      const same = b.polarity === state.player.polarity;
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = same ? "#0d1328" : col;
      ctx.strokeStyle = col;
      ctx.lineWidth = same ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawArcs() {
    ctx.save();
    ctx.strokeStyle = C.COLORS.cyan;
    ctx.lineWidth = 2.2;
    for (const a of state.arcs) {
      const mx = (a.x1 + a.x2) / 2 + rand(-16, 16);
      const my = (a.y1 + a.y2) / 2 + rand(-16, 16);
      ctx.beginPath();
      ctx.moveTo(a.x1, a.y1);
      ctx.lineTo(mx, my);
      ctx.lineTo(a.x2, a.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawRings() {
    for (const r of state.rings) {
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawParticles() {
    // 小尺寸粒子用矩形直绘并省去 save/restore，手机端批量渲染更快
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      const s = pt.size;
      ctx.fillRect(pt.x - s, pt.y - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawFloatTexts() {
    ctx.save();
    ctx.textAlign = "center";
    for (const ft of state.floatTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = `700 ${Math.round(13 * ft.scale)}px "Inter", "Microsoft YaHei", sans-serif`;
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  function syncHUD() {
    if (!state) return;
    const p = state.player;

    // 生命条
    if (ui.hpBars.childElementCount !== p.maxHp) {
      ui.hpBars.innerHTML = "";
      for (let i = 0; i < p.maxHp; i++) {
        const pip = document.createElement("div");
        pip.className = "hp-pip";
        ui.hpBars.appendChild(pip);
      }
    }
    const pips = ui.hpBars.children;
    for (let i = 0; i < pips.length; i++) {
      pips[i].className = "hp-pip";
      if (i < p.hp) {
        pips[i].classList.add(p.hp <= 2 ? "low" : "active");
      }
    }

    // 极性显示
    const isSolar = p.polarity === C.POLARITY.SOLAR;
    const compactBtn = isTouchDevice || W <= 720;
    ui.polarityBadge.textContent = C.COLORS[p.polarity].label;
    ui.polarityBadge.className = "polarity-badge " + p.polarity;
    ui.btnPolarity.className = "dock-btn " + p.polarity;
    ui.btnPolarity.textContent = compactBtn
      ? (isSolar ? "极性：阳炎" : "极性：暗蚀")
      : (isSolar ? "极性：阳炎 [Space/右键]" : "极性：暗蚀 [Space/右键]");

    // 能量与冲刺
    const pct = Math.floor(p.energy);
    ui.energyFill.style.width = `${pct}%`;
    ui.energyFill.classList.toggle("full", pct >= 100);
    ui.energyPct.textContent = `${pct}%`;

    if (p.dashCd <= 0) {
      ui.dashStatus.textContent = "折跃就绪 [Shift]";
      ui.dashStatus.className = "ready";
      ui.btnDash.textContent = compactBtn ? "折跃冲刺" : "折跃冲刺 [就绪]";
    } else {
      ui.dashStatus.textContent = `折跃冷却 ${p.dashCd.toFixed(1)}s`;
      ui.dashStatus.className = "";
      ui.btnDash.textContent = `折跃 ${p.dashCd.toFixed(1)}s`;
    }

    ui.burstStatus.className = pct >= 100 ? "ready" : "";
    ui.btnBurst.classList.toggle("ready", pct >= 100);
    ui.btnBurst.textContent = compactBtn ? `星轨脉冲 (${pct}%)` : "星轨脉冲 [E]";

    // 波次与 Boss
    ui.waveNum.textContent = state.wave;
    ui.waveEnemyCount.textContent = `剩余 ${state.enemies.length + state.spawnQueue.length}`;

    const boss = state.enemies.find((e) => e.type === "boss");
    if (boss) {
      ui.bossBarWrap.classList.remove("hidden");
      ui.bossName.textContent = boss.name;
      const bpct = Math.max(0, Math.round((boss.hp / boss.maxHp) * 100));
      ui.bossHpText.textContent = `${bpct}%`;
      ui.bossHpFill.style.width = `${bpct}%`;
    } else {
      ui.bossBarWrap.classList.add("hidden");
    }

    // 分数与连击
    ui.scoreNum.textContent = state.score.toLocaleString();
    ui.comboBadge.textContent = `x${state.combo.toFixed(1)}`;
    ui.absorbCount.textContent = `吸收 ${state.absorbedTotal}`;

    if (ui.touchHint) {
      ui.touchHint.textContent =
        mobileAimMode === "twinstick"
          ? "左屏移动 · 右屏拖动摇杆精准瞄准"
          : "左屏移动 · 右屏拖动瞄准（闲置时自动锁敌）";
      ui.touchHint.classList.toggle(
        "hidden",
        !isTouchDevice || state.mode !== "playing" || joystick.active || aimTouch.active
      );
    }
    if (ui.btnAimMode) {
      ui.btnAimMode.textContent = mobileAimMode === "twinstick" ? "双摇杆" : "辅锁敌";
      ui.btnAimMode.classList.toggle("active", mobileAimMode === "twinstick");
    }
  }

  function renderRelicsBar() {
    ui.relicBar.innerHTML = "";
    for (const u of Upgrades.POOL) {
      const lv = state.ownedUpgrades[u.id] || 0;
      if (lv > 0) {
        const chip = document.createElement("div");
        chip.className = "relic-chip";
        chip.innerHTML = `<span>${u.name}</span><b>Lv.${lv}</b>`;
        ui.relicBar.appendChild(chip);
      }
    }
  }

  function openUpgradeScreen() {
    const choices = Upgrades.pickChoices(state.ownedUpgrades, 3);
    if (choices.length === 0) {
      // 全模块满级后直接回复1点生命并进入下一波
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + 1);
      startWave(state.wave + 1);
      return;
    }

    resetTouchInputs();
    state.mode = "upgrade";
    ui.upgradeCards.innerHTML = "";
    for (const upg of choices) {
      const curLv = state.ownedUpgrades[upg.id] || 0;
      const card = document.createElement("button");
      card.className = "upgrade-card";
      card.innerHTML = `
        <span class="upgrade-tag">${upg.tag}</span>
        <div class="upgrade-name">${upg.name}</div>
        <div class="upgrade-desc">${upg.desc}</div>
        <div class="upgrade-lv">Lv.${curLv} → Lv.${curLv + 1}（上限 ${upg.maxLevel}）</div>
      `;
      card.addEventListener("click", () => {
        Audio.upgrade();
        state.ownedUpgrades[upg.id] = curLv + 1;
        upg.apply(state.stats, state.player);
        renderRelicsBar();
        ui.upgradeScreen.classList.add("hidden");
        state.mode = "playing";
        startWave(state.wave + 1);
      });
      ui.upgradeCards.appendChild(card);
    }
    ui.upgradeScreen.classList.remove("hidden");
  }

  function startGame() {
    Audio.unlock();
    state = createInitialState();
    resetTouchInputs();
    state.mode = "playing";
    ui.startScreen.classList.add("hidden");
    ui.upgradeScreen.classList.add("hidden");
    ui.pauseScreen.classList.add("hidden");
    ui.gameOverScreen.classList.add("hidden");
    ui.hud.classList.remove("hidden");
    ui.relicBar.classList.remove("hidden");
    ui.mobileControls.classList.remove("hidden");
    ui.btnAutoFire.classList.toggle("active", state.autoFire);
    ui.btnAutoFire.textContent = state.autoFire ? "自动火" : "手动火";
    renderRelicsBar();
    startWave(1);
    Audio.startPulse(() => (state && state.mode === "playing" ? 0.45 : 0));
    canvas.focus();
  }

  function togglePause() {
    if (!state) return;
    if (state.mode === "playing") {
      resetTouchInputs();
      state.mode = "paused";
      ui.pauseScreen.classList.remove("hidden");
    } else if (state.mode === "paused") {
      state.mode = "playing";
      ui.pauseScreen.classList.add("hidden");
      canvas.focus();
    }
  }

  function endGame() {
    resetTouchInputs();
    state.mode = "gameover";
    Audio.stopPulse();

    let isNewRecord = false;
    if (state.score > records.bestScore) {
      records.bestScore = state.score;
      isNewRecord = true;
    }
    if (state.wave > records.bestWave) {
      records.bestWave = state.wave;
      isNewRecord = true;
    }
    if (state.maxCombo > records.bestCombo) {
      records.bestCombo = state.maxCombo;
    }
    saveRecords(records);
    updateRecordsUI();

    ui.finalScore.textContent = state.score.toLocaleString();
    ui.finalWave.textContent = state.wave;
    ui.finalCombo.textContent = `x${state.maxCombo.toFixed(1)}`;
    ui.finalAbsorb.textContent = state.absorbedTotal;
    ui.newRecordBanner.classList.toggle("hidden", !isNewRecord);
    ui.gameOverScreen.classList.remove("hidden");
  }

  function returnToMenu() {
    Audio.stopPulse();
    resetTouchInputs();
    state = createInitialState();
    ui.hud.classList.add("hidden");
    ui.relicBar.classList.add("hidden");
    ui.mobileControls.classList.add("hidden");
    if (ui.touchHint) ui.touchHint.classList.add("hidden");
    ui.pauseScreen.classList.add("hidden");
    ui.gameOverScreen.classList.add("hidden");
    ui.upgradeScreen.classList.add("hidden");
    ui.startScreen.classList.remove("hidden");
    updateRecordsUI();
  }

  function toggleAutoFire() {
    if (!state) return;
    state.autoFire = !state.autoFire;
    ui.btnAutoFire.classList.toggle("active", state.autoFire);
    ui.btnAutoFire.textContent = state.autoFire ? "自动火" : "手动火";
  }

  function toggleMobileAimMode() {
    mobileAimMode = mobileAimMode === "twinstick" ? "assist" : "twinstick";
    if (state && state.mode === "playing") {
      addFloatText(
        state.player.x,
        state.player.y - 26,
        mobileAimMode === "twinstick" ? "双摇杆手动瞄准（高挑战）" : "智能辅助锁敌模式",
        C.COLORS.cyan,
        1.05
      );
      syncHUD();
    }
  }

  function toggleSound() {
    const on = Audio.toggle();
    ui.btnSound.textContent = on ? "音效 开" : "音效 关";
    ui.btnSound.classList.toggle("active", on);
    if (on && state && state.mode === "playing") {
      Audio.startPulse(() => (state && state.mode === "playing" ? 0.45 : 0));
    }
  }

  // 事件绑定
  document.addEventListener("touchend", () => Audio.unlock(), { passive: true, once: true });
  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", () => setTimeout(resize, 120));
  // iOS 内存压力下画布上下文可能被系统回收，导致画面静默冻结
  canvas.addEventListener("contextlost", (e) => {
    e.preventDefault(); // 请求自动恢复
    console.error("[AetherRift] 画布上下文丢失，等待恢复");
  });
  canvas.addEventListener("contextrestored", () => {
    resize(); // 重建变换矩阵，下一帧自动重绘
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state && state.mode === "playing") {
      togglePause();
    }
  });
  window.addEventListener("blur", () => {
    mouse.down = false;
    resetTouchInputs();
  });
  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (!state) return;
    if (e.code === "Space") {
      e.preventDefault();
      togglePolarity();
    } else if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
      e.preventDefault();
      triggerDash();
    } else if (e.code === "KeyE" || e.code === "KeyQ") {
      triggerBurst();
    } else if (e.code === "KeyF") {
      toggleAutoFire();
    } else if (e.code === "KeyM") {
      toggleSound();
    } else if (e.code === "Escape" || e.code === "KeyP") {
      togglePause();
    }
  });
  window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
  });

  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) / viewZoom;
    mouse.y = (e.clientY - rect.top) / viewZoom;
    mouse.active = true;
  });
  canvas.addEventListener("mousedown", (e) => {
    Audio.unlock();
    if (e.button === 0) mouse.down = true;
    if (e.button === 2) togglePolarity();
  });
  window.addEventListener("mouseup", (e) => {
    if (e.button === 0) mouse.down = false;
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // 移动端双摇杆：左半屏移动摇杆 + 右半屏瞄准摇杆
  canvas.addEventListener(
    "touchstart",
    (e) => {
      e.preventDefault();
      Audio.unlock();
      enableTouchMode();
      if (!state || state.mode !== "playing") return;
      const rect = canvas.getBoundingClientRect();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        const lx = t.clientX - rect.left;
        const ly = t.clientY - rect.top;
        if (lx < vw * 0.5 && !joystick.active) {
          joystick.active = true;
          joystick.touchId = t.identifier;
          joystick.baseX = clamp(lx, joystick.maxR + 12, vw * 0.48);
          joystick.baseY = clamp(ly, 90, vh - joystick.maxR - 14);
          joystick.curX = joystick.baseX;
          joystick.curY = joystick.baseY;
          joystick.dx = 0;
          joystick.dy = 0;
        } else if (lx >= vw * 0.5 && !aimTouch.active) {
          aimTouch.active = true;
          aimTouch.touchId = t.identifier;
          aimTouch.baseX = clamp(lx, vw * 0.52, vw - aimTouch.maxR - 12);
          aimTouch.baseY = clamp(ly, 90, vh - aimTouch.maxR - 14);
          aimTouch.curX = aimTouch.baseX;
          aimTouch.curY = aimTouch.baseY;
          aimTouch.dx = 0;
          aimTouch.dy = 0;
          aimTouch.hasDir = false;
        }
      }
      syncHUD();
    },
    { passive: false }
  );

  window.addEventListener(
    "touchmove",
    (e) => {
      if (state && state.mode === "playing") {
        e.preventDefault();
      }
      const rect = canvas.getBoundingClientRect();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        const lx = t.clientX - rect.left;
        const ly = t.clientY - rect.top;
        if (joystick.active && t.identifier === joystick.touchId) {
          const vx = lx - joystick.baseX;
          const vy = ly - joystick.baseY;
          const d = Math.hypot(vx, vy);
          if (d > joystick.maxR) {
            joystick.curX = joystick.baseX + (vx / d) * joystick.maxR;
            joystick.curY = joystick.baseY + (vy / d) * joystick.maxR;
          } else {
            joystick.curX = lx;
            joystick.curY = ly;
          }
          const norm = Math.min(1, d / joystick.maxR);
          if (norm < 0.08) {
            joystick.dx = 0;
            joystick.dy = 0;
          } else {
            joystick.dx = (joystick.curX - joystick.baseX) / joystick.maxR;
            joystick.dy = (joystick.curY - joystick.baseY) / joystick.maxR;
          }
        } else if (aimTouch.active && t.identifier === aimTouch.touchId) {
          const vx = lx - aimTouch.baseX;
          const vy = ly - aimTouch.baseY;
          const d = Math.hypot(vx, vy);
          if (d > aimTouch.maxR) {
            aimTouch.curX = aimTouch.baseX + (vx / d) * aimTouch.maxR;
            aimTouch.curY = aimTouch.baseY + (vy / d) * aimTouch.maxR;
          } else {
            aimTouch.curX = lx;
            aimTouch.curY = ly;
          }
          if (d >= 8) {
            aimTouch.dx = vx / d;
            aimTouch.dy = vy / d;
            aimTouch.hasDir = true;
          }
        }
      }
    },
    { passive: false }
  );

  function handleTouchRelease(e) {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (joystick.active && t.identifier === joystick.touchId) {
        joystick.active = false;
        joystick.touchId = null;
        joystick.dx = 0;
        joystick.dy = 0;
      }
      if (aimTouch.active && t.identifier === aimTouch.touchId) {
        aimTouch.active = false;
        aimTouch.touchId = null;
        aimTouch.dx = 0;
        aimTouch.dy = 0;
        aimTouch.hasDir = false;
      }
    }
    if (state && state.mode === "playing") syncHUD();
  }

  window.addEventListener("touchend", handleTouchRelease, { passive: true });
  window.addEventListener("touchcancel", handleTouchRelease, { passive: true });

  function bindActionButton(btn, fn) {
    let lastTouchTime = 0;
    btn.addEventListener(
      "touchstart",
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        lastTouchTime = Date.now();
        Audio.unlock();
        enableTouchMode();
        fn();
      },
      { passive: false }
    );
    btn.addEventListener("click", (e) => {
      if (Date.now() - lastTouchTime < 450) return;
      Audio.unlock();
      fn();
    });
  }

  ui.btnStart.addEventListener("click", startGame);
  ui.btnRetry.addEventListener("click", startGame);
  ui.btnRestartFromPause.addEventListener("click", startGame);
  ui.btnResume.addEventListener("click", togglePause);
  ui.btnBackMenu.addEventListener("click", returnToMenu);
  ui.btnPause.addEventListener("click", togglePause);
  ui.btnAutoFire.addEventListener("click", toggleAutoFire);
  if (ui.btnAimMode) ui.btnAimMode.addEventListener("click", toggleMobileAimMode);
  ui.btnSound.addEventListener("click", toggleSound);
  bindActionButton(ui.btnPolarity, togglePolarity);
  bindActionButton(ui.btnDash, triggerDash);
  bindActionButton(ui.btnBurst, triggerBurst);

  function loop(ts) {
    // 先排下一帧：即使单帧逻辑异常，主循环也不会永久停摆（画面卡死）
    requestAnimationFrame(loop);
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    try {
      update(dt);
      render();
    } catch (err) {
      // 单帧异常只跳过该帧，不终止渲染；同时打印原因便于排查
      console.error("[AetherRift] 主循环异常:", err);
    }
  }

  state = createInitialState();
  resize();
  updateRecordsUI();
  ui.btnSound.classList.add("active");
  requestAnimationFrame(loop);
})();
