// 12수호신 브롤 (ZODIAC BRAWL) 메인 게임 엔진 & 로비/상점/멀티 UI 컨트롤러
(function () {
  const SAVE_KEY = 'zodiac_brawl_save_v1';
  const TILE = 64;
  const MAP_W = 26;
  const MAP_H = 18;
  const WORLD_W = MAP_W * TILE;
  const WORLD_H = MAP_H * TILE;

  // 사용자 저장 데이터
  const defaultSave = {
    nickname: '수호자',
    gold: 1200,
    jades: 150,
    trophies: 0,
    selectedGuardian: 'tiger',
    useGolden: false,
    unlocked: ['rat', 'ox', 'tiger', 'rabbit'],
    goldenSkins: []
  };

  let save = loadSave();
  let selectedMode = 'gem';

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return { ...defaultSave };
      return { ...defaultSave, ...JSON.parse(raw) };
    } catch (e) {
      return { ...defaultSave };
    }
  }
  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
  }

  function getGuardian(id) {
    return window.GUARDIANS.find(g => g.id === id) || window.GUARDIANS[2];
  }

  // 맵 생성 (0: 바닥, 1: 용문양 돌기둥 벽, 2: 대나무 수풀)
  function buildMap(mode) {
    const grid = Array.from({ length: MAP_H }, () => Array(MAP_W).fill(0));
    // 외곽 벽
    for (let x = 0; x < MAP_W; x++) { grid[0][x] = 1; grid[MAP_H - 1][x] = 1; }
    for (let y = 0; y < MAP_H; y++) { grid[y][0] = 1; grid[y][MAP_W - 1] = 1; }

    // 대칭 장애물 & 대나무 수풀 배치
    const walls = [
      [5, 4], [5, 5], [6, 4],
      [11, 5], [12, 5], [13, 5], [14, 5],
      [8, 8], [8, 9]
    ];
    const bushes = [
      [3, 7], [3, 8], [3, 9], [3, 10],
      [7, 3], [8, 3], [9, 3],
      [11, 8], [11, 9]
    ];

    for (const [x, y] of walls) {
      grid[y][x] = 1;
      grid[y][MAP_W - 1 - x] = 1;
      grid[MAP_H - 1 - y][x] = 1;
      grid[MAP_H - 1 - y][MAP_W - 1 - x] = 1;
    }
    for (const [x, y] of bushes) {
      grid[y][x] = 2;
      grid[y][MAP_W - 1 - x] = 2;
      grid[MAP_H - 1 - y][x] = 2;
      grid[MAP_H - 1 - y][MAP_W - 1 - x] = 2;
    }
    // 중앙 보석 광산 공간 확보
    if (mode === 'gem') {
      for (let y = 7; y <= 10; y++) {
        for (let x = 11; x <= 14; x++) grid[y][x] = 0;
      }
    }
    return grid;
  }

  // 게임 엔진 객체
  const Game = {
    running: false,
    mode: 'gem',
    isMultiHost: false,
    isMultiGuest: false,
    canvas: null,
    ctx: null,
    grid: [],
    fighters: [],
    projectiles: [],
    gems: [],
    boxes: [],
    cubes: [],
    effects: [],
    myFighterId: 'p0',
    gemTimer: 0,
    countdownTeam: -1,
    countdownSec: 15,
    poisonInset: 0,
    netAccum: 0,
    lastTime: 0,
    rafId: null,
    keys: {},
    mouse: { x: 0, y: 0, down: false },
    joyLeft: { active: false, dx: 0, dy: 0 },
    joyRight: { active: false, dx: 0, dy: 0, fired: false, fireAim: 0 },
    guestUltQueue: false,

    initCanvas() {
      this.canvas = document.getElementById('game-canvas');
      this.ctx = this.canvas.getContext('2d');
      const resize = () => {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
      };
      resize();
      window.addEventListener('resize', resize);
      this.bindControls();
    },

    bindControls() {
      window.addEventListener('keydown', (e) => {
        this.keys[e.code] = true;
        if (this.running && e.code === 'Space') {
          e.preventDefault();
          this.triggerLocalUlt();
        }
      });
      window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });

      this.canvas.addEventListener('mousemove', (e) => {
        this.mouse.x = e.clientX;
        this.mouse.y = e.clientY;
      });
      this.canvas.addEventListener('mousedown', (e) => {
        if (!this.running) return;
        window.SoundEngine.ensure();
        if (e.button === 0) { this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.down = true; }
        if (e.button === 2) this.triggerLocalUlt();
      });
      window.addEventListener('mouseup', (e) => {
        if (e.button === 0) this.mouse.down = false;
      });
      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      // 모바일 가상 조이스틱
      const setupJoy = (zoneId, knobId, stateObj, isFire) => {
        const zone = document.getElementById(zoneId);
        const knob = document.getElementById(knobId);
        let touchId = null;
        const maxR = 42;
        const update = (clientX, clientY) => {
          const rect = zone.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          let dx = clientX - cx;
          let dy = clientY - cy;
          const dist = Math.hypot(dx, dy);
          if (dist > maxR) { dx = dx / dist * maxR; dy = dy / dist * maxR; }
          knob.style.transform = `translate(${dx}px, ${dy}px)`;
          stateObj.dx = dx / maxR;
          stateObj.dy = dy / maxR;
        };
        zone.addEventListener('touchstart', (e) => {
          e.preventDefault();
          window.SoundEngine.ensure();
          const t = e.changedTouches[0];
          touchId = t.identifier;
          stateObj.active = true;
          update(t.clientX, t.clientY);
        }, { passive: false });
        zone.addEventListener('touchmove', (e) => {
          e.preventDefault();
          for (const t of e.changedTouches) {
            if (t.identifier === touchId) update(t.clientX, t.clientY);
          }
        }, { passive: false });
        const end = (e) => {
          for (const t of e.changedTouches) {
            if (t.identifier === touchId) {
              if (isFire && Math.hypot(stateObj.dx, stateObj.dy) > 0.25) {
                stateObj.fireAim = Math.atan2(stateObj.dy, stateObj.dx);
                stateObj.fired = true;
              }
              stateObj.active = false;
              stateObj.dx = 0;
              stateObj.dy = 0;
              knob.style.transform = 'translate(0px, 0px)';
              touchId = null;
            }
          }
        };
        zone.addEventListener('touchend', end);
        zone.addEventListener('touchcancel', end);
      };

      setupJoy('joy-left', 'knob-left', this.joyLeft, false);
      setupJoy('joy-right', 'knob-right', this.joyRight, true);

      document.getElementById('btn-mobile-ult').addEventListener('click', () => this.triggerLocalUlt());
      if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
        document.getElementById('mobile-controls').classList.add('show');
      }
    },

    triggerLocalUlt() {
      if (this.isMultiGuest) {
        this.guestUltQueue = true;
        return;
      }
      const me = this.fighters.find(f => f.id === this.myFighterId);
      if (me && me.alive && me.ult >= 100) this.castUlt(me);
    },

    startSolo(mode) {
      this.isMultiHost = false;
      this.isMultiGuest = false;
      const roster = [{
        id: 'local',
        name: save.nickname || '수호자',
        guardianId: save.selectedGuardian,
        golden: save.useGolden && save.goldenSkins.includes(save.selectedGuardian),
        team: 0,
        isAI: false
      }];
      this.launchMatch(mode, roster, 'local');
    },

    startMultiHost() {
      this.isMultiHost = true;
      this.isMultiGuest = false;
      const mode = window.NetManager.mode;
      const roster = window.NetManager.players.map(p => ({
        id: p.id,
        name: p.name,
        guardianId: p.guardianId,
        golden: p.golden,
        team: p.team,
        isAI: false
      }));
      this.launchMatch(mode, roster, window.NetManager.myId);
      window.NetManager.broadcast({
        type: 'start',
        mode,
        grid: this.grid,
        myMapInfo: { w: MAP_W, h: MAP_H }
      });
    },

    startMultiGuest(msg) {
      this.isMultiHost = false;
      this.isMultiGuest = true;
      this.mode = msg.mode;
      this.grid = msg.grid;
      this.myFighterId = window.NetManager.myId;
      this.fighters = [];
      this.projectiles = [];
      this.gems = [];
      this.boxes = [];
      this.cubes = [];
      this.effects = [];
      this.openGameScreen();
    },

    launchMatch(mode, humanRoster, localId) {
      this.mode = mode;
      this.grid = buildMap(mode);
      this.myFighterId = localId;
      this.fighters = [];
      this.projectiles = [];
      this.gems = [];
      this.boxes = [];
      this.cubes = [];
      this.effects = [];
      this.gemTimer = 2.5;
      this.countdownTeam = -1;
      this.countdownSec = 15;
      this.poisonInset = 0;

      const aiNames = ['청운', '백설', '흑풍', '적염', '금강', '벽력', '은하', '태극'];
      const allG = window.GUARDIANS;

      if (mode === 'gem') {
        const blueSpawns = [[2.5, 6], [2.5, 9], [2.5, 12]];
        const redSpawns = [[MAP_W - 2.5, 6], [MAP_W - 2.5, 9], [MAP_W - 2.5, 12]];
        const team0 = humanRoster.filter(p => p.team === 0).slice(0, 3);
        const team1 = humanRoster.filter(p => p.team === 1).slice(0, 3);
        let aiIdx = 0;
        while (team0.length < 3) {
          const g = allG[Math.floor(Math.random() * allG.length)];
          team0.push({ id: 'ai_b_' + aiIdx, name: aiNames[aiIdx++] + '(AI)', guardianId: g.id, golden: Math.random() < 0.25, team: 0, isAI: true });
        }
        while (team1.length < 3) {
          const g = allG[Math.floor(Math.random() * allG.length)];
          team1.push({ id: 'ai_r_' + aiIdx, name: aiNames[aiIdx++] + '(AI)', guardianId: g.id, golden: Math.random() < 0.25, team: 1, isAI: true });
        }
        team0.forEach((p, i) => this.fighters.push(this.makeFighter(p, blueSpawns[i][0] * TILE, blueSpawns[i][1] * TILE)));
        team1.forEach((p, i) => this.fighters.push(this.makeFighter(p, redSpawns[i][0] * TILE, redSpawns[i][1] * TILE)));
      } else {
        const sdSpawns = [
          [2.5, 2.5], [13, 2.5], [MAP_W - 2.5, 2.5],
          [2.5, 9], [MAP_W - 2.5, 9],
          [2.5, MAP_H - 2.5], [13, MAP_H - 2.5], [MAP_W - 2.5, MAP_H - 2.5]
        ];
        const list = humanRoster.slice(0, 8).map((p, i) => ({ ...p, team: i }));
        let aiIdx = 0;
        while (list.length < 8) {
          const g = allG[Math.floor(Math.random() * allG.length)];
          list.push({ id: 'ai_s_' + aiIdx, name: aiNames[aiIdx % aiNames.length] + '(AI)', guardianId: g.id, golden: Math.random() < 0.25, team: list.length, isAI: true });
          aiIdx++;
        }
        list.forEach((p, i) => this.fighters.push(this.makeFighter(p, sdSpawns[i][0] * TILE, sdSpawns[i][1] * TILE)));

        // 쇼다운 파워 큐브 상자 배치
        const boxPos = [[7, 6], [7, 11], [18, 6], [18, 11], [12, 8], [13, 9], [10, 4], [15, 13]];
        boxPos.forEach(([bx, by], i) => {
          this.boxes.push({ id: 'box_' + i, x: bx * TILE + 32, y: by * TILE + 32, hp: 2400, maxHp: 2400 });
        });
      }

      this.openGameScreen();
    },

    makeFighter(p, x, y) {
      const g = getGuardian(p.guardianId);
      return {
        id: p.id,
        name: p.name,
        guardianId: g.id,
        golden: !!p.golden,
        team: p.team,
        isAI: !!p.isAI,
        x, y, spawnX: x, spawnY: y,
        aim: 0,
        hp: g.hp, maxHp: g.hp,
        ammo: 3, reloadTimer: 0,
        ult: 0,
        gems: 0,
        cubes: 0,
        alive: true,
        respawnTimer: 0,
        combatTimer: 0,
        fireCooldown: 0,
        dashTimer: 0, dashVx: 0, dashVy: 0,
        dir: 'front', moving: false, walkPhase: 0, recoil: 0, hitFlash: 0, dustTimer: 0, aiDirTimer: 0, aiDx: 0, aiDy: 0
      };
    },

    convertDisconnectedToAI(peerId) {
      const f = this.fighters.find(x => x.id === peerId);
      if (f) {
        f.isAI = true;
        f.name = f.name + '(AI)';
        this.pushFeed(`${f.name} 연결 종료 → AI 인계`);
      }
    },

    openGameScreen() {
      document.getElementById('lobby-screen').classList.remove('active');
      document.getElementById('game-screen').classList.add('active');
      document.getElementById('multi-modal').classList.remove('open');
      document.getElementById('result-overlay').classList.add('hidden');
      document.getElementById('respawn-overlay').classList.add('hidden');
      document.getElementById('kill-feed').innerHTML = '';
      this.running = true;
      window.SoundEngine.startBgm('battle');
      this.lastTime = performance.now();
      cancelAnimationFrame(this.rafId);
      this.loop(this.lastTime);
    },

    exitToLobby() {
      this.running = false;
      cancelAnimationFrame(this.rafId);
      document.getElementById('game-screen').classList.remove('active');
      document.getElementById('lobby-screen').classList.add('active');
      window.SoundEngine.startBgm('lobby');
      refreshLobbyUI();
    },

    pushFeed(text) {
      const el = document.getElementById('kill-feed');
      const item = document.createElement('div');
      item.className = 'kill-item';
      item.textContent = text;
      el.prepend(item);
      setTimeout(() => item.remove(), 3500);
    },

    angleToDir(ang) {
      const deg = ((ang * 180 / Math.PI) + 360) % 360;
      if (deg >= 45 && deg < 135) return 'front';
      if (deg >= 225 && deg < 315) return 'back';
      if (deg >= 135 && deg < 225) return 'left';
      return 'right';
    },

    isWallAt(x, y, radius = 18) {
      const pts = [
        [x - radius, y - radius], [x + radius, y - radius],
        [x - radius, y + radius], [x + radius, y + radius]
      ];
      for (const [px, py] of pts) {
        const tx = Math.floor(px / TILE);
        const ty = Math.floor(py / TILE);
        if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return true;
        if (this.grid[ty][tx] === 1) return true;
      }
      return false;
    },

    inBush(x, y) {
      const tx = Math.floor(x / TILE);
      const ty = Math.floor(y / TILE);
      if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return false;
      return this.grid[ty][tx] === 2;
    },

    getLocalInput(me) {
      let mx = 0, my = 0;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) my -= 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) my += 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) mx -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) mx += 1;
      if (this.joyLeft.active) { mx = this.joyLeft.dx; my = this.joyLeft.dy; }
      const len = Math.hypot(mx, my);
      if (len > 1) { mx /= len; my /= len; }

      let aim = me ? me.aim : 0;
      let fire = false;
      if (this.joyRight.active || this.joyRight.fired) {
        if (Math.hypot(this.joyRight.dx, this.joyRight.dy) > 0.15) {
          aim = Math.atan2(this.joyRight.dy, this.joyRight.dx);
        }
        if (this.joyRight.fired) { aim = this.joyRight.fireAim; fire = true; this.joyRight.fired = false; }
      } else if (me) {
        const camX = Math.max(0, Math.min(WORLD_W - this.canvas.width, me.x - this.canvas.width / 2));
        const camY = Math.max(0, Math.min(WORLD_H - this.canvas.height, me.y - this.canvas.height / 2));
        aim = Math.atan2((this.mouse.y + camY) - me.y, (this.mouse.x + camX) - me.x);
        if (this.mouse.down) fire = true;
      }
      const ult = this.guestUltQueue;
      this.guestUltQueue = false;
      return { mx, my, aim, fire, ult };
    },

    fireWeapon(f) {
      if (f.ammo < 1 || f.fireCooldown > 0) return;
      const g = getGuardian(f.guardianId);
      f.ammo -= 1;
      f.fireCooldown = 0.24;
      f.recoil = 1.0;
      f.dir = this.angleToDir(f.aim);
      f.combatTimer = 3.2;
      const dmg = Math.round(g.damage * (1 + f.cubes * 0.12));
      const half = (g.projCount - 1) / 2;
      for (let i = 0; i < g.projCount; i++) {
        const ang = f.aim + (i - half) * g.spread;
        this.projectiles.push({
          ownerId: f.id,
          team: f.team,
          x: f.x + Math.cos(ang) * 24,
          y: f.y + Math.sin(ang) * 24,
          vx: Math.cos(ang) * g.projSpeed,
          vy: Math.sin(ang) * g.projSpeed,
          dist: 0,
          range: g.range,
          dmg,
          sprite: g.projType,
          ang
        });
      }
      if (f.id === this.myFighterId) window.SoundEngine.sfxShoot();
    },

    castUlt(f) {
      const g = getGuardian(f.guardianId);
      f.ult = 0;
      f.combatTimer = 3.2;
      f.recoil = 1.4;
      f.dir = this.angleToDir(f.aim);
      window.SoundEngine.sfxUlt();
      const dmg = Math.round(g.damage * 1.35 * (1 + f.cubes * 0.12));

      if (g.ultType === 'dash') {
        f.dashTimer = 0.28;
        f.dashVx = Math.cos(f.aim) * 760;
        f.dashVy = Math.sin(f.aim) * 760;
        for (let i = -1; i <= 1; i++) {
          const ang = f.aim + i * 0.25;
          this.projectiles.push({
            ownerId: f.id, team: f.team, x: f.x, y: f.y,
            vx: Math.cos(ang) * 680, vy: Math.sin(ang) * 680,
            dist: 0, range: 360, dmg, sprite: 'proj_ult', ang
          });
        }
      } else if (g.ultType === 'heal') {
        this.fighters.forEach(ally => {
          if (ally.alive && ally.team === f.team && Math.hypot(ally.x - f.x, ally.y - f.y) < 320) {
            ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * 0.45));
          }
        });
        this.effects.push({ x: f.x, y: f.y, r: 160, t: 0.45, color: 'rgba(52,211,153,0.45)' });
      } else {
        const count = g.ultType === 'nova' ? 8 : 5;
        for (let i = 0; i < count; i++) {
          const ang = g.ultType === 'nova'
            ? (Math.PI * 2 * i) / count
            : f.aim + (i - 2) * 0.16;
          this.projectiles.push({
            ownerId: f.id, team: f.team, x: f.x, y: f.y,
            vx: Math.cos(ang) * 680, vy: Math.sin(ang) * 680,
            dist: 0, range: 480, dmg, sprite: 'proj_ult', ang
          });
        }
      }
    },

    updateAI(f, dt) {
      const g = getGuardian(f.guardianId);
      // 가장 가까운 적 탐색
      let target = null, bestD = 9999;
      for (const other of this.fighters) {
        if (!other.alive || other.id === f.id || other.team === f.team) continue;
        if (this.inBush(other.x, other.y) && Math.hypot(other.x - f.x, other.y - f.y) > 150) continue;
        const d = Math.hypot(other.x - f.x, other.y - f.y);
        if (d < bestD) { bestD = d; target = other; }
      }

      // 목표 이동 지점 결정
      let gx = WORLD_W / 2, gy = WORLD_H / 2;
      if (this.mode === 'gem') {
        if (f.gems >= 5) { gx = f.spawnX; gy = f.spawnY; }
        else if (this.gems.length > 0) { gx = this.gems[0].x; gy = this.gems[0].y; }
      } else {
        if (this.cubes.length > 0) { gx = this.cubes[0].x; gy = this.cubes[0].y; }
        else if (this.boxes.length > 0 && bestD > 320) { gx = this.boxes[0].x; gy = this.boxes[0].y; }
        else if (target) { gx = target.x; gy = target.y; }
      }

      f.aiDirTimer -= dt;
      if (f.aiDirTimer <= 0) {
        f.aiDirTimer = 0.45 + Math.random() * 0.35;
        const ang = Math.atan2(gy - f.y, gx - f.x) + (Math.random() - 0.5) * 0.6;
        f.aiDx = Math.cos(ang);
        f.aiDy = Math.sin(ang);
      }

      let mx = f.aiDx, my = f.aiDy;
      if (target && bestD < g.range * 0.65) { mx = -mx * 0.5; my = -my * 0.5; }

      let aim = f.aim, fire = false, ult = false;
      if (target && bestD < g.range * 1.15) {
        aim = Math.atan2(target.y - f.y, target.x - f.x);
        if (f.ammo >= 1 && Math.random() < 0.08) fire = true;
        if (f.ult >= 100 && bestD < 360) ult = true;
      } else if (this.mode === 'showdown' && this.boxes.length > 0) {
        const b = this.boxes[0];
        if (Math.hypot(b.x - f.x, b.y - f.y) < g.range) {
          aim = Math.atan2(b.y - f.y, b.x - f.x);
          if (f.ammo >= 1 && Math.random() < 0.1) fire = true;
        }
      }
      return { mx, my, aim, fire, ult };
    },

    stepSimulation(dt) {
      // 모드별 오브젝트 업데이트
      if (this.mode === 'gem') {
        this.gemTimer -= dt;
        if (this.gemTimer <= 0 && this.gems.length < 12) {
          this.gemTimer = 6.5;
          const ang = Math.random() * Math.PI * 2;
          this.gems.push({
            x: WORLD_W / 2 + Math.cos(ang) * 45,
            y: WORLD_H / 2 + Math.sin(ang) * 45
          });
        }
      } else {
        this.poisonInset = Math.min(WORLD_H * 0.42, this.poisonInset + dt * 13);
      }

      // 수호신 업데이트
      for (const f of this.fighters) {
        const g = getGuardian(f.guardianId);
        if (!f.alive) {
          if (this.mode === 'gem') {
            f.respawnTimer -= dt;
            if (f.respawnTimer <= 0) {
              f.alive = true;
              f.hp = f.maxHp;
              f.ammo = 3;
              f.x = f.spawnX;
              f.y = f.spawnY;
            }
          }
          continue;
        }

        if (f.fireCooldown > 0) f.fireCooldown -= dt;
        if (f.combatTimer > 0) f.combatTimer -= dt;
        if (f.ammo < 3) {
          f.reloadTimer += dt;
          if (f.reloadTimer >= g.reload) {
            f.reloadTimer = 0;
            f.ammo = Math.min(3, f.ammo + 1);
          }
        }
        // 3초 비전투 자동 회복
        if (f.combatTimer <= 0 && f.hp < f.maxHp) {
          f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.13 * dt);
        }

        // 입력 결정
        let inp;
        if (f.id === this.myFighterId) inp = this.getLocalInput(f);
        else if (!f.isAI && this.isMultiHost) {
          inp = window.NetManager.remoteInputs[f.id] || { mx: 0, my: 0, aim: f.aim, fire: false, ult: false };
          if (window.NetManager.remoteInputs[f.id]) window.NetManager.remoteInputs[f.id].ult = false;
        } else {
          inp = this.updateAI(f, dt);
        }

        f.aim = inp.aim;
        let vx = inp.mx * g.speed;
        let vy = inp.my * g.speed;
        if (f.dashTimer > 0) {
          f.dashTimer -= dt;
          vx = f.dashVx;
          vy = f.dashVy;
        }

        const oldX = f.x, oldY = f.y;
        const nx = f.x + vx * dt;
        const ny = f.y + vy * dt;
        if (!this.isWallAt(nx, f.y)) f.x = nx;
        if (!this.isWallAt(f.x, ny)) f.y = ny;

        const movedDist = Math.hypot(f.x - oldX, f.y - oldY);
        f.moving = movedDist > 0.6;
        if (f.recoil > 0) f.recoil = Math.max(0, f.recoil - dt * 5.5);
        if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt);

        if (f.moving) {
          f.walkPhase += dt * (f.dashTimer > 0 ? 22 : 13);
          if (f.recoil <= 0.15) {
            const dx = f.x - oldX, dy = f.y - oldY;
            if (Math.abs(dx) > Math.abs(dy) * 0.9) f.dir = dx >= 0 ? 'right' : 'left';
            else f.dir = dy >= 0 ? 'front' : 'back';
          }
          f.dustTimer -= dt;
          if (f.dustTimer <= 0) {
            f.dustTimer = 0.14;
            this.effects.push({
              kind: 'dust',
              x: f.x + (Math.random() - 0.5) * 14,
              y: f.y + 24,
              r: 6 + Math.random() * 5,
              t: 0.32,
              maxT: 0.32
            });
          }
        } else {
          f.walkPhase += dt * 3.0; // 대기 숨쉬기
        }

        if (inp.ult && f.ult >= 100) this.castUlt(f);
        if (inp.fire) this.fireWeapon(f);

        // 보석 줍기
        for (let i = this.gems.length - 1; i >= 0; i--) {
          if (Math.hypot(this.gems[i].x - f.x, this.gems[i].y - f.y) < 34) {
            f.gems++;
            this.gems.splice(i, 1);
            if (f.id === this.myFighterId) window.SoundEngine.sfxGem();
          }
        }
        // 파워 큐브 줍기
        for (let i = this.cubes.length - 1; i >= 0; i--) {
          if (Math.hypot(this.cubes[i].x - f.x, this.cubes[i].y - f.y) < 34) {
            f.cubes++;
            f.maxHp += 400;
            f.hp = Math.min(f.maxHp, f.hp + 500);
            this.cubes.splice(i, 1);
            if (f.id === this.myFighterId) window.SoundEngine.sfxGem();
          }
        }

        // 쇼다운 독안개 데미지
        if (this.mode === 'showdown') {
          const inSafe =
            f.x > TILE + this.poisonInset && f.x < WORLD_W - TILE - this.poisonInset &&
            f.y > TILE + this.poisonInset && f.y < WORLD_H - TILE - this.poisonInset;
          if (!inSafe) {
            f.hp -= 550 * dt;
            f.combatTimer = 1.5;
            if (f.hp <= 0) this.killFighter(f, null);
          }
        }
      }

      // 투사체 업데이트
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        const stepX = p.vx * dt;
        const stepY = p.vy * dt;
        p.x += stepX;
        p.y += stepY;
        p.dist += Math.hypot(stepX, stepY);

        if (p.dist >= p.range || this.isWallAt(p.x, p.y, 8)) {
          this.projectiles.splice(i, 1);
          continue;
        }

        // 파워 상자 피격
        let hit = false;
        for (let bIdx = this.boxes.length - 1; bIdx >= 0; bIdx--) {
          const b = this.boxes[bIdx];
          if (Math.hypot(b.x - p.x, b.y - p.y) < 34) {
            b.hp -= p.dmg;
            hit = true;
            if (b.hp <= 0) {
              this.cubes.push({ x: b.x, y: b.y });
              this.boxes.splice(bIdx, 1);
            }
            break;
          }
        }
        if (hit) { this.projectiles.splice(i, 1); continue; }

        // 적 수호신 피격
        for (const f of this.fighters) {
          if (!f.alive || f.team === p.team) continue;
          if (Math.hypot(f.x - p.x, f.y - p.y) < 28) {
            f.hp -= p.dmg;
            f.combatTimer = 3.2;
            f.hitFlash = 0.16;
            const shooter = this.fighters.find(x => x.id === p.ownerId);
            if (shooter) shooter.ult = Math.min(100, shooter.ult + 22);
            if (p.ownerId === this.myFighterId || f.id === this.myFighterId) window.SoundEngine.sfxHit();
            if (f.hp <= 0) this.killFighter(f, shooter);
            hit = true;
            break;
          }
        }
        if (hit) this.projectiles.splice(i, 1);
      }

      // 이펙트 수명
      for (let i = this.effects.length - 1; i >= 0; i--) {
        this.effects[i].t -= dt;
        if (this.effects[i].t <= 0) this.effects.splice(i, 1);
      }

      // 승패 판정
      this.checkWinCondition(dt);
    },

    killFighter(victim, killer) {
      victim.alive = false;
      victim.hp = 0;
      victim.respawnTimer = 3.2;
      if (this.mode === 'gem') {
        for (let i = 0; i < victim.gems; i++) {
          const ang = Math.random() * Math.PI * 2;
          this.gems.push({ x: victim.x + Math.cos(ang) * 26, y: victim.y + Math.sin(ang) * 26 });
        }
        victim.gems = 0;
      } else {
        this.cubes.push({ x: victim.x, y: victim.y });
      }
      this.pushFeed(`${killer ? killer.name : '독안개'} ▶ ${victim.name} 처치!`);
    },

    checkWinCondition(dt) {
      if (this.mode === 'gem') {
        const blue = this.fighters.filter(f => f.team === 0).reduce((s, f) => s + f.gems, 0);
        const red = this.fighters.filter(f => f.team === 1).reduce((s, f) => s + f.gems, 0);
        let leader = -1;
        if (blue >= 10 && blue > red) leader = 0;
        else if (red >= 10 && red > blue) leader = 1;

        if (leader !== -1) {
          if (this.countdownTeam !== leader) {
            this.countdownTeam = leader;
            this.countdownSec = 15;
          } else {
            this.countdownSec -= dt;
            if (this.countdownSec <= 0) {
              this.finishMatch({ mode: 'gem', winnerTeam: leader, blue, red });
            }
          }
        } else {
          this.countdownTeam = -1;
          this.countdownSec = 15;
        }
      } else {
        const alive = this.fighters.filter(f => f.alive);
        if (alive.length <= 1) {
          const winner = alive[0];
          this.finishMatch({ mode: 'showdown', winnerId: winner ? winner.id : null, winnerName: winner ? winner.name : '무승부' });
        }
      }
    },

    finishMatch(result) {
      this.running = false;
      cancelAnimationFrame(this.rafId);
      if (this.isMultiHost) {
        window.NetManager.broadcast({ type: 'end', result });
      }
      this.showResult(result);
    },

    showResult(result) {
      const me = this.fighters.find(f => f.id === this.myFighterId);
      let won = false;
      let subtitle = '';
      if (result.mode === 'gem') {
        won = me && me.team === result.winnerTeam;
        subtitle = `블루 ${result.blue} 💎 : ${result.red} 💎 레드`;
      } else {
        won = me && me.id === result.winnerId;
        subtitle = `최후의 신수: ${result.winnerName}`;
      }
      const rewardGold = won ? 180 : 60;
      const rewardTrophy = won ? 12 : -4;
      save.gold += rewardGold;
      save.trophies = Math.max(0, save.trophies + rewardTrophy);
      persist();

      if (won) window.SoundEngine.sfxWin();
      else window.SoundEngine.sfxLose();

      document.getElementById('result-title').textContent = won ? '🏆 승리!' : '💀 패배';
      document.getElementById('result-subtitle').textContent = subtitle;
      document.getElementById('result-rewards').textContent = `🪙 +${rewardGold} 골드   🏆 ${rewardTrophy >= 0 ? '+' : ''}${rewardTrophy}`;
      document.getElementById('result-overlay').classList.remove('hidden');
    },

    applySnapshot(st) {
      this.fighters = st.fighters;
      this.projectiles = st.projectiles;
      this.gems = st.gems;
      this.boxes = st.boxes;
      this.cubes = st.cubes;
      this.countdownTeam = st.countdownTeam;
      this.countdownSec = st.countdownSec;
      this.poisonInset = st.poisonInset;
    },

    updateHUD() {
      const me = this.fighters.find(f => f.id === this.myFighterId);
      const banner = document.getElementById('hud-center-banner');
      const right = document.getElementById('hud-right-info');
      const resp = document.getElementById('respawn-overlay');

      if (this.mode === 'gem') {
        const blue = this.fighters.filter(f => f.team === 0).reduce((s, f) => s + f.gems, 0);
        const red = this.fighters.filter(f => f.team === 1).reduce((s, f) => s + f.gems, 0);
        let txt = `🔵 ${blue}  💎  ${red} 🔴`;
        if (this.countdownTeam !== -1) {
          txt += `  |  ⏳ ${Math.ceil(this.countdownSec)}초`;
        }
        banner.textContent = txt;
      } else {
        const alive = this.fighters.filter(f => f.alive).length;
        banner.textContent = `☠️ 남은 수호신: ${alive} / ${this.fighters.length}`;
      }

      if (me) {
        right.textContent = `궁극기 ${Math.floor(me.ult)}%  |  탄창 ${Math.floor(me.ammo)}/3`;
        const ultBtn = document.getElementById('btn-mobile-ult');
        ultBtn.disabled = me.ult < 100;
        ultBtn.classList.toggle('ready', me.ult >= 100);
        if (!me.alive && this.mode === 'gem') {
          resp.classList.remove('hidden');
          document.getElementById('respawn-sec').textContent = Math.max(1, Math.ceil(me.respawnTimer));
        } else {
          resp.classList.add('hidden');
        }
      }
    },

    render() {
      const ctx = this.ctx;
      const W = this.canvas.width;
      const H = this.canvas.height;
      ctx.clearRect(0, 0, W, H);

      const me = this.fighters.find(f => f.id === this.myFighterId) || this.fighters[0];
      if (!me) return;

      const camX = Math.max(0, Math.min(WORLD_W - W, me.x - W / 2));
      const camY = Math.max(0, Math.min(WORLD_H - H, me.y - H / 2));

      ctx.save();
      ctx.translate(-camX, -camY);

      // 1. 타일 & 벽 & 수풀 (모두 이미지 스프라이트로 렌더링)
      for (let y = 0; y < MAP_H; y++) {
        for (let x = 0; x < MAP_W; x++) {
          const px = x * TILE, py = y * TILE;
          const tileImg = (x + y) % 2 === 0 ? window.Sprites.env.tile1 : window.Sprites.env.tile2;
          ctx.drawImage(tileImg, px, py, TILE, TILE);
          if (this.grid[y][x] === 1) ctx.drawImage(window.Sprites.env.wall, px, py, TILE, TILE);
        }
      }

      // 중앙 보석 광산
      if (this.mode === 'gem') {
        ctx.drawImage(window.Sprites.env.mine, WORLD_W / 2 - 48, WORLD_H / 2 - 48, 96, 96);
      }

      // 파워 큐브 상자
      for (const b of this.boxes) {
        ctx.drawImage(window.Sprites.env.box, b.x - 30, b.y - 30, 60, 60);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(b.x - 24, b.y - 38, 48, 6);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(b.x - 24, b.y - 38, 48 * Math.max(0, b.hp / b.maxHp), 6);
      }

      // 보석 & 파워 큐브
      for (const g of this.gems) ctx.drawImage(window.Sprites.env.gem, g.x - 16, g.y - 16, 32, 32);
      for (const c of this.cubes) ctx.drawImage(window.Sprites.env.cube, c.x - 16, c.y - 16, 32, 32);

      // 발밑 먼지 & 치유 오라 이펙트
      for (const ef of this.effects) {
        ctx.save();
        if (ef.kind === 'dust') {
          const alpha = Math.max(0, (ef.t / (ef.maxT || 0.32)) * 0.45);
          ctx.fillStyle = `rgba(226, 232, 240, ${alpha})`;
          ctx.beginPath();
          ctx.arc(ef.x, ef.y, ef.r * (1.3 - (ef.t / (ef.maxT || 0.32)) * 0.4), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = ef.color || 'rgba(52,211,153,0.35)';
          ctx.beginPath();
          ctx.arc(ef.x, ef.y, ef.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 수호신 캐릭터들 (4방향 원화 스프라이트 + 걷기 바운스/기울기/공격 반동/그림자)
      for (const f of this.fighters) {
        if (!f.alive) continue;
        const hiddenInBush = this.inBush(f.x, f.y) && f.team !== me.team && Math.hypot(f.x - me.x, f.y - me.y) > 140;
        if (hiddenInBush) continue;

        const bounce = f.moving ? Math.abs(Math.sin(f.walkPhase || 0)) * 1.2 : Math.sin(f.walkPhase || 0) * 0.4;
        const tilt = f.moving ? Math.sin(f.walkPhase || 0) * 0.035 : 0;
        const stretchX = 1 + (f.recoil || 0) * 0.14 - (f.moving ? Math.abs(Math.sin(f.walkPhase || 0)) * 0.01 : 0);
        const stretchY = 1 - (f.recoil || 0) * 0.10 + (f.moving ? Math.abs(Math.sin(f.walkPhase || 0)) * 0.01 : 0);

        ctx.save();
        if (this.inBush(f.x, f.y)) ctx.globalAlpha = 0.55;

        // 발밑 그림자 (바운스 높이에 따라 크기 변화)
        ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        ctx.beginPath();
        ctx.ellipse(f.x, f.y + 26, 22 - bounce * 0.5, 9 - bounce * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();

        const walkStep = Math.floor((f.walkPhase || 0) / 1.8);
        const spr = window.Sprites.getGuardianImg(f.guardianId, f.golden, f.dir || 'front', !!f.moving, walkStep);
        ctx.translate(f.x, f.y - bounce);
        ctx.rotate(tilt);
        ctx.scale(stretchX, stretchY);
        if (f.hitFlash > 0) ctx.filter = 'brightness(1.9) saturate(1.4)';
        ctx.drawImage(spr, -36, -42, 72, 72);
        ctx.restore();

        // 체력바 & 이름 & 보석/큐브 표시
        const barW = 54;
        ctx.fillStyle = 'rgba(15,23,42,0.85)';
        ctx.fillRect(f.x - barW / 2, f.y - 46, barW, 7);
        ctx.fillStyle = f.team === me.team ? '#22c55e' : '#ef4444';
        ctx.fillRect(f.x - barW / 2, f.y - 46, barW * Math.max(0, f.hp / f.maxHp), 7);

        ctx.font = 'bold 12px Pretendard, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        const tag = f.gems > 0 ? ` 💎${f.gems}` : (f.cubes > 0 ? ` ⚡${f.cubes}` : '');
        ctx.fillText(f.name + tag, f.x, f.y - 51);
      }

      // 대나무 수풀 (캐릭터 위에 살짝 겹쳐 은신 느낌)
      for (let y = 0; y < MAP_H; y++) {
        for (let x = 0; x < MAP_W; x++) {
          if (this.grid[y][x] === 2) {
            ctx.drawImage(window.Sprites.env.bush, x * TILE, y * TILE, TILE, TILE);
          }
        }
      }

      // 투사체 (모두 스프라이트 이미지)
      for (const p of this.projectiles) {
        const img = window.Sprites.proj[p.sprite] || window.Sprites.proj.proj_star;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.ang);
        ctx.drawImage(img, -18, -18, 36, 36);
        ctx.restore();
      }

      // 쇼다운 독안개 이미지 타일
      if (this.mode === 'showdown' && this.poisonInset > 4) {
        for (let y = 0; y < MAP_H; y++) {
          for (let x = 0; x < MAP_W; x++) {
            const cx = x * TILE + 32, cy = y * TILE + 32;
            const out =
              cx < TILE + this.poisonInset || cx > WORLD_W - TILE - this.poisonInset ||
              cy < TILE + this.poisonInset || cy > WORLD_H - TILE - this.poisonInset;
            if (out) ctx.drawImage(window.Sprites.env.poison, x * TILE, y * TILE, TILE, TILE);
          }
        }
      }

      ctx.restore();
    },

    loop(now) {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;

      if (!this.isMultiGuest) {
        this.stepSimulation(dt);
        if (this.isMultiHost) {
          this.netAccum += dt;
          if (this.netAccum >= 0.045) {
            this.netAccum = 0;
            window.NetManager.broadcast({
              type: 'state',
              state: {
                fighters: this.fighters,
                projectiles: this.projectiles,
                gems: this.gems,
                boxes: this.boxes,
                cubes: this.cubes,
                countdownTeam: this.countdownTeam,
                countdownSec: this.countdownSec,
                poisonInset: this.poisonInset
              }
            });
          }
        }
      } else {
        const me = this.fighters.find(f => f.id === this.myFighterId);
        this.netAccum += dt;
        if (this.netAccum >= 0.04) {
          this.netAccum = 0;
          window.NetManager.sendInput(this.getLocalInput(me));
        }
      }

      this.render();
      this.updateHUD();
      this.rafId = requestAnimationFrame((t) => this.loop(t));
    }
  };
  window.Game = Game;

  // ================= 로비 & 상점 & 멀티 UI =================
  function refreshLobbyUI() {
    const g = getGuardian(save.selectedGuardian);
    const hasGolden = save.goldenSkins.includes(g.id);
    if (!hasGolden) save.useGolden = false;

    document.getElementById('nickname-input').value = save.nickname;
    document.getElementById('trophy-count').textContent = save.trophies;
    document.getElementById('gold-count').textContent = save.gold;
    document.getElementById('jade-count').textContent = save.jades;
    document.getElementById('unlock-count').textContent = `${save.unlocked.length} / 12 보유`;

    document.getElementById('hero-role').textContent = `${g.role} · ${g.zodiac}`;
    document.getElementById('hero-name').textContent = `${g.zodiac} ${g.name}`;
    document.getElementById('hero-ult').textContent = `궁극기: ${g.ultName}`;

    const imgObj = window.Sprites.getGuardianImg(g.id, save.useGolden, 'front');
    document.getElementById('hero-preview-img').src = imgObj.src;
    document.getElementById('lobby-avatar-mini').innerHTML = `<img src="${imgObj.src}" alt="avatar" />`;

    document.getElementById('hero-stats').innerHTML = `
      <div class="stat-item"><span>체력</span><strong>${g.hp}</strong></div>
      <div class="stat-item"><span>공격력</span><strong>${g.damage}</strong></div>
      <div class="stat-item"><span>이동속도</span><strong>${g.speed}</strong></div>
      <div class="stat-item"><span>사거리</span><strong>${g.range}</strong></div>
    `;

    const btnDef = document.getElementById('btn-skin-default');
    const btnGold = document.getElementById('btn-skin-golden');
    btnDef.classList.toggle('active', !save.useGolden);
    btnGold.classList.toggle('active', save.useGolden);
    btnGold.textContent = hasGolden ? '✨ 황금 신수' : '🔒 황금 신수 (상점)';
  }

  function renderGuardiansModal() {
    const grid = document.getElementById('guardians-grid');
    grid.innerHTML = '';
    window.GUARDIANS.forEach(g => {
      const owned = save.unlocked.includes(g.id);
      const selected = save.selectedGuardian === g.id;
      const card = document.createElement('div');
      card.className = `guardian-card ${selected ? 'selected' : ''} ${owned ? '' : 'locked'}`;
      card.innerHTML = `
        <img src="${window.Sprites.getGuardianImg(g.id, false, 'front').src}" alt="${g.name}" />
        <div class="g-name">${g.zodiac} ${g.name}</div>
        <div class="g-role">${g.role} · HP ${g.hp}</div>
        <button class="g-action ${owned ? 'select' : 'buy'}">
          ${selected ? '선택됨' : (owned ? '출전 선택' : `🪙 ${g.priceGold} 해금`)}
        </button>
      `;
      card.querySelector('button').addEventListener('click', () => {
        if (owned) {
          save.selectedGuardian = g.id;
          persist();
          refreshLobbyUI();
          renderGuardiansModal();
        } else if (save.gold >= g.priceGold) {
          save.gold -= g.priceGold;
          save.unlocked.push(g.id);
          save.selectedGuardian = g.id;
          persist();
          window.SoundEngine.sfxBuy();
          refreshLobbyUI();
          renderGuardiansModal();
        } else {
          alert('골드가 부족합니다! 전투에서 승리하거나 상점을 이용해 주세요.');
        }
      });
      grid.appendChild(card);
    });
  }

  let currentShopTab = 'jades';
  function renderShopModal() {
    const box = document.getElementById('shop-content');
    box.innerHTML = '';

    if (currentShopTab === 'jades') {
      window.SHOP_JADE_PACKS.forEach(pack => {
        const el = document.createElement('div');
        el.className = 'shop-item';
        el.innerHTML = `
          <div class="mode-badge">${pack.badge}</div>
          <div style="font-size:38px">💎</div>
          <div class="g-name">${pack.name}</div>
          <div class="g-role">영옥 +${pack.jades} 지급</div>
          <button class="shop-price-btn">₩${pack.priceKrw.toLocaleString()} 결제</button>
        `;
        el.querySelector('button').addEventListener('click', () => openCheckout(pack));
        box.appendChild(el);
      });
    } else if (currentShopTab === 'skins') {
      window.GUARDIANS.forEach(g => {
        const owned = save.goldenSkins.includes(g.id);
        const el = document.createElement('div');
        el.className = 'shop-item';
        el.innerHTML = `
          <img src="${window.Sprites.getGuardianImg(g.id, true, 'front').src}" alt="${g.name}" />
          <div class="g-name">황금 ${g.name}</div>
          <div class="g-role">전설 황금 신수 스킨</div>
          <button class="shop-price-btn ${owned ? 'owned' : ''}">${owned ? '보유 중' : '💎 120 영옥 구매'}</button>
        `;
        if (!owned) {
          el.querySelector('button').addEventListener('click', () => {
            if (save.jades < 120) return alert('영옥이 부족합니다. 영옥 충전 탭을 이용해 주세요.');
            save.jades -= 120;
            save.goldenSkins.push(g.id);
            if (!save.unlocked.includes(g.id)) save.unlocked.push(g.id);
            save.selectedGuardian = g.id;
            save.useGolden = true;
            persist();
            window.SoundEngine.sfxBuy();
            refreshLobbyUI();
            renderShopModal();
          });
        }
        box.appendChild(el);
      });
    } else {
      const el = document.createElement('div');
      el.className = 'shop-item';
      el.innerHTML = `
        <div style="font-size:38px">🐉</div>
        <div class="g-name">12수호신 전체 해금권</div>
        <div class="g-role">모든 12지신 수호신 즉시 획득</div>
        <button class="shop-price-btn">💎 300 영옥</button>
      `;
      el.querySelector('button').addEventListener('click', () => {
        if (save.jades < 300) return alert('영옥이 부족합니다.');
        save.jades -= 300;
        save.unlocked = window.GUARDIANS.map(g => g.id);
        persist();
        window.SoundEngine.sfxBuy();
        refreshLobbyUI();
        alert('12수호신 전원이 해금되었습니다!');
      });
      box.appendChild(el);
    }
  }

  function openCheckout(pack) {
    const body = document.getElementById('checkout-body');
    body.innerHTML = `
      <div class="checkout-summary">
        <strong>상품명:</strong> ${pack.name} (💎 ${pack.jades})<br/>
        <strong>결제 금액:</strong> ₩${pack.priceKrw.toLocaleString()}<br/>
        <strong>연동 모듈:</strong> ${window.PaymentGateway.provider}
      </div>
      <p class="checkout-note">
        현재는 테스트 결제 모드입니다. 실제 유료 운영 시 <code>js/data.js</code>의
        <code>window.PaymentGateway</code>에 토스페이먼츠/포트원/Stripe 키를 연결하면 즉시 실결제가 동작합니다.
      </p>
      <button id="btn-confirm-pay" class="play-btn small">결제 진행하기</button>
    `;
    document.getElementById('checkout-modal').classList.add('open');
    document.getElementById('btn-confirm-pay').addEventListener('click', async () => {
      const res = await window.PaymentGateway.requestPayment({
        itemId: pack.id,
        itemName: pack.name,
        amountKrw: pack.priceKrw,
        buyerName: save.nickname
      });
      if (res && res.success) {
        save.jades += pack.jades;
        persist();
        window.SoundEngine.sfxBuy();
        refreshLobbyUI();
        document.getElementById('checkout-modal').classList.remove('open');
        alert(`결제 완료! (주문번호: ${res.orderId}) 영옥 +${pack.jades} 지급되었습니다.`);
      }
    });
  }

  function refreshMultiRoomUI() {
    const inRoom = !!window.NetManager.role && window.NetManager.players.length > 0;
    document.getElementById('multi-menu-view').classList.toggle('hidden', inRoom);
    document.getElementById('multi-room-view').classList.toggle('hidden', !inRoom);
    if (!inRoom) return;

    document.getElementById('room-code-display').textContent = window.NetManager.roomCode;
    const isHost = window.NetManager.role === 'host';
    document.getElementById('room-mode-select').disabled = !isHost;
    document.getElementById('room-mode-select').value = window.NetManager.mode;
    document.getElementById('btn-start-multi').classList.toggle('hidden', !isHost);
    document.getElementById('btn-switch-team').classList.toggle('hidden', window.NetManager.mode !== 'gem');

    const list = document.getElementById('room-player-list');
    list.innerHTML = '';
    window.NetManager.players.forEach(p => {
      const g = getGuardian(p.guardianId);
      const row = document.createElement('div');
      row.className = 'room-player-row ' + (p.team === 1 ? 'red' : 'blue');
      row.innerHTML = `
        <span><strong>${p.name}</strong> ${p.isHost ? '👑방장' : ''}</span>
        <span>${g.zodiac} ${g.name} ${window.NetManager.mode === 'gem' ? (p.team === 0 ? '🔵블루' : '🔴레드') : ''}</span>
      `;
      list.appendChild(row);
    });
  }

  // 이벤트 바인딩
  async function boot() {
    await window.Sprites.init();
    Game.initCanvas();
    refreshLobbyUI();

    document.getElementById('nickname-input').addEventListener('change', (e) => {
      save.nickname = e.target.value.trim() || '수호자';
      persist();
    });

    document.getElementById('btn-sound').addEventListener('click', (e) => {
      window.SoundEngine.ensure();
      const muted = window.SoundEngine.toggleMute();
      e.target.textContent = muted ? '🔇' : '🔊';
    });

    document.getElementById('btn-skin-default').addEventListener('click', () => {
      save.useGolden = false; persist(); refreshLobbyUI();
    });
    document.getElementById('btn-skin-golden').addEventListener('click', () => {
      if (!save.goldenSkins.includes(save.selectedGuardian)) {
        document.getElementById('shop-modal').classList.add('open');
        currentShopTab = 'skins';
        document.querySelectorAll('.shop-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === 'skins'));
        renderShopModal();
        return;
      }
      save.useGolden = true; persist(); refreshLobbyUI();
    });

    document.querySelectorAll('.mode-card').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedMode = btn.dataset.mode;
        document.querySelectorAll('.mode-card').forEach(b => b.classList.toggle('active', b === btn));
      });
    });

    document.getElementById('btn-play-solo').addEventListener('click', () => {
      window.SoundEngine.ensure();
      Game.startSolo(selectedMode);
    });

    document.getElementById('btn-guardians').addEventListener('click', () => {
      renderGuardiansModal();
      document.getElementById('guardians-modal').classList.add('open');
    });

    document.getElementById('btn-shop').addEventListener('click', () => {
      renderShopModal();
      document.getElementById('shop-modal').classList.add('open');
    });

    document.querySelectorAll('.shop-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        currentShopTab = tab.dataset.tab;
        document.querySelectorAll('.shop-tab').forEach(t => t.classList.toggle('active', t === tab));
        renderShopModal();
      });
    });

    document.getElementById('btn-multi').addEventListener('click', () => {
      document.getElementById('multi-modal').classList.add('open');
      refreshMultiRoomUI();
    });

    document.querySelectorAll('[data-close]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById(btn.dataset.close).classList.remove('open');
      });
    });

    // 멀티플레이 콜백 연결
    window.NetManager.onStatus = (msg) => { document.getElementById('multi-status').textContent = msg; };
    window.NetManager.onRoomUpdate = refreshMultiRoomUI;
    window.NetManager.onStartMatch = (msg) => Game.startMultiGuest(msg);
    window.NetManager.onSnapshot = (st) => Game.applySnapshot(st);
    window.NetManager.onMatchEnd = (res) => { Game.running = false; Game.showResult(res); };

    document.getElementById('btn-create-room').addEventListener('click', () => {
      window.NetManager.createRoom({
        name: save.nickname,
        guardianId: save.selectedGuardian,
        golden: save.useGolden && save.goldenSkins.includes(save.selectedGuardian),
        mode: selectedMode
      });
    });

    document.getElementById('btn-join-room').addEventListener('click', () => {
      const code = document.getElementById('room-code-input').value;
      window.NetManager.joinRoom(code, {
        name: save.nickname,
        guardianId: save.selectedGuardian,
        golden: save.useGolden && save.goldenSkins.includes(save.selectedGuardian)
      });
    });

    document.getElementById('btn-copy-invite').addEventListener('click', () => {
      const url = `${location.origin}${location.pathname}?room=${window.NetManager.roomCode}`;
      navigator.clipboard?.writeText(url).then(() => alert('초대 링크가 복사되었습니다!\n' + url))
        .catch(() => prompt('아래 초대 링크를 복사해 친구에게 보내세요:', url));
    });

    document.getElementById('room-mode-select').addEventListener('change', (e) => {
      window.NetManager.setMode(e.target.value);
    });
    document.getElementById('btn-switch-team').addEventListener('click', () => window.NetManager.switchMyTeam());
    document.getElementById('btn-leave-room').addEventListener('click', () => window.NetManager.leave());
    document.getElementById('btn-start-multi').addEventListener('click', () => {
      window.SoundEngine.ensure();
      Game.startMultiHost();
    });

    document.getElementById('btn-exit-game').addEventListener('click', () => Game.exitToLobby());
    document.getElementById('btn-return-lobby').addEventListener('click', () => Game.exitToLobby());

    // 초대 링크(?room=XXXX) 자동 입력
    const params = new URLSearchParams(location.search);
    const inviteRoom = params.get('room');
    if (inviteRoom) {
      document.getElementById('room-code-input').value = inviteRoom.toUpperCase().slice(0, 4);
      document.getElementById('multi-modal').classList.add('open');
      document.getElementById('multi-status').textContent = `초대받은 방 코드(${inviteRoom.toUpperCase()})가 입력되었습니다. [입장]을 눌러주세요!`;
    }
  }

  boot();
})();
