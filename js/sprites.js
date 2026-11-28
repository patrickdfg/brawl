// 12수호신 브롤 4방향 멀티프레임 걷기 애니메이션 스프라이트 로더 (v5)
// 앞/뒤: [idle, w1(왼발), w2(오른발)] 3프레임 -> 걷기 시 w1 -> idle -> w2 -> idle 순환
// 좌/우: [w1(보폭A), w2(보폭B)] 2프레임 (왼쪽은 자동 좌우 반전) -> 걷기 시 w1 -> w2 교차
window.Sprites = {
  ready: false,
  usingRasterSheets: false,
  // id -> { default: { front: [idle, w1, w2], back: [idle, w1, w2], right: [w1, w2], left: [w1, w2] }, golden: ... }
  guardians: {},
  env: {},
  proj: {},

  loadImageWithFallback(basePath) {
    const exts = ['.png', '.jpg', '.jpeg', '.webp'];
    return new Promise((resolve) => {
      let idx = 0;
      const tryNext = () => {
        if (idx >= exts.length) return resolve(null);
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => { idx++; tryNext(); };
        img.src = basePath + exts[idx];
      };
      tryNext();
    });
  },

  extractCell(sheetImg, col, row, options = {}) {
    const {
      cols = 3, rows = 2,
      outSize = 192,
      removeBg = true,
      isTile = false,
      goldenTint = false,
      flipX = false,
      hueShift = 0
    } = options;

    const cw = Math.floor(sheetImg.naturalWidth / cols);
    const ch = Math.floor(sheetImg.naturalHeight / rows);
    const padX = Math.floor(cw * 0.018);
    const padY = Math.floor(ch * 0.018);
    const sx = col * cw + padX;
    const sy = row * ch + padY;
    const sw = cw - padX * 2;
    const sh = ch - padY * 2;

    const tmp = document.createElement('canvas');
    tmp.width = sw;
    tmp.height = sh;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    tctx.drawImage(sheetImg, sx, sy, sw, sh, 0, 0, sw, sh);

    const imgData = tctx.getImageData(0, 0, sw, sh);
    const d = imgData.data;

    const isWhiteBg = (i) => {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const minC = Math.min(r, g, b);
      const maxC = Math.max(r, g, b);
      return minC > 224 && (maxC - minC) < 28;
    };

    if (removeBg) {
      const visited = new Uint8Array(sw * sh);
      const queue = new Int32Array(sw * sh);
      let head = 0, tail = 0;

      const enqueue = (x, y) => {
        const idx = y * sw + x;
        if (visited[idx]) return;
        if (isWhiteBg(idx * 4)) {
          visited[idx] = 1;
          queue[tail++] = idx;
        }
      };

      for (let x = 0; x < sw; x++) { enqueue(x, 0); enqueue(x, sh - 1); }
      for (let y = 0; y < sh; y++) { enqueue(0, y); enqueue(sw - 1, y); }

      while (head < tail) {
        const idx = queue[head++];
        const x = idx % sw;
        const y = (idx - x) / sw;
        d[idx * 4 + 3] = 0;
        if (x > 0) enqueue(x - 1, y);
        if (x < sw - 1) enqueue(x + 1, y);
        if (y > 0) enqueue(x, y - 1);
        if (y < sh - 1) enqueue(x, y + 1);
      }

      for (let y = 1; y < sh - 1; y++) {
        for (let x = 1; x < sw - 1; x++) {
          const idx = y * sw + x;
          const p = idx * 4;
          if (d[p + 3] === 0) continue;
          const hasTransNeighbor =
            d[(idx - 1) * 4 + 3] === 0 || d[(idx + 1) * 4 + 3] === 0 ||
            d[(idx - sw) * 4 + 3] === 0 || d[(idx + sw) * 4 + 3] === 0;
          if (hasTransNeighbor && Math.min(d[p], d[p + 1], d[p + 2]) > 205) {
            d[p + 3] = 90;
          }
        }
      }
    }

    if (goldenTint) {
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 20) continue;
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        if (lum > 45) {
          d[i] = Math.min(255, Math.round(lum * 1.18 + 38));
          d[i + 1] = Math.min(255, Math.round(lum * 0.94 + 14));
          d[i + 2] = Math.min(255, Math.round(lum * 0.32));
        }
      }
    }

    tctx.putImageData(imgData, 0, 0);

    let minX = sw, minY = sh, maxX = 0, maxY = 0;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const p = (y * sw + x) * 4;
        const visible = removeBg ? (d[p + 3] > 30) : (!isWhiteBg(p));
        if (visible) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX <= minX || maxY <= minY) {
      minX = 0; minY = 0; maxX = sw - 1; maxY = sh - 1;
    }

    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;

    const out = document.createElement('canvas');
    out.width = outSize;
    out.height = outSize;
    const octx = out.getContext('2d');

    if (isTile) {
      const inset = Math.floor(Math.min(bw, bh) * 0.04);
      octx.drawImage(tmp, minX + inset, minY + inset, bw - inset * 2, bh - inset * 2, 0, 0, outSize, outSize);
    } else {
      const margin = goldenTint ? outSize * 0.08 : outSize * 0.05;
      const avail = outSize - margin * 2;
      const scale = Math.min(avail / bw, avail / bh);
      const dw = bw * scale;
      const dh = bh * scale;
      const dx = (outSize - dw) / 2;
      const dy = (outSize - dh) / 2;
      octx.save();
      if (flipX) {
        octx.translate(outSize, 0);
        octx.scale(-1, 1);
      }
      if (goldenTint) {
        octx.shadowColor = '#fde047';
        octx.shadowBlur = 14;
      }
      if (hueShift) {
        octx.filter = `hue-rotate(${hueShift}deg) saturate(1.25)`;
      }
      octx.drawImage(tmp, minX, minY, bw, bh, dx, dy, dw, dh);
      octx.restore();
    }

    const finalImg = new Image();
    finalImg.src = out.toDataURL('image/png');
    return finalImg;
  },

  makeDarkerTile(tileCanvasOrImg, outSize = 128) {
    const c = document.createElement('canvas');
    c.width = outSize;
    c.height = outSize;
    const ctx = c.getContext('2d');
    ctx.drawImage(tileCanvasOrImg, 0, 0, outSize, outSize);
    ctx.fillStyle = 'rgba(10, 18, 36, 0.22)';
    ctx.fillRect(0, 0, outSize, outSize);
    const img = new Image();
    img.src = c.toDataURL('image/png');
    return img;
  },

  makePoisonTile(outSize = 128) {
    const c = document.createElement('canvas');
    c.width = outSize;
    c.height = outSize;
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(outSize * 0.5, outSize * 0.5, 10, outSize * 0.5, outSize * 0.5, outSize * 0.65);
    grad.addColorStop(0, 'rgba(34, 197, 94, 0.62)');
    grad.addColorStop(0.6, 'rgba(22, 101, 52, 0.55)');
    grad.addColorStop(1, 'rgba(20, 83, 45, 0.7)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, outSize, outSize);
    const img = new Image();
    img.src = c.toDataURL('image/png');
    return img;
  },

  svgToImg(svgStr) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(img);
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr.trim());
    });
  },

  async initFallbackSVGs() {
    for (const g of window.GUARDIANS) {
      if (!this.guardians[g.id]) this.guardians[g.id] = {};
      for (const skin of ['default', 'golden']) {
        if (!this.guardians[g.id][skin]) this.guardians[g.id][skin] = {};
        const set = this.guardians[g.id][skin];
        if (!set.front || set.front.length === 0) {
          const fill = skin === 'golden' ? '#d97706' : g.primary;
          const stroke = skin === 'golden' ? '#fef08a' : g.accent;
          const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><circle cx="64" cy="64" r="54" fill="${fill}" stroke="${stroke}" stroke-width="6"/><text x="64" y="76" font-size="34" font-weight="900" fill="#fff" text-anchor="middle">${g.zodiac[0]}</text></svg>`;
          set.front = [await this.svgToImg(svg)];
        }
        if (!set.back || set.back.length === 0) set.back = set.front;
        if (!set.right || set.right.length === 0) set.right = set.front;
        if (!set.left || set.left.length === 0) set.left = set.right;
      }
    }
    const ensureEnv = async (k, svg) => { if (!this.env[k]) this.env[k] = await this.svgToImg(svg); };
    await ensureEnv('tile1', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#24334a" stroke="#334155" stroke-width="2"/></svg>`);
    await ensureEnv('tile2', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#1e2a3d" stroke="#2f4059" stroke-width="2"/></svg>`);
    await ensureEnv('wall', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="4" y="4" width="56" height="56" rx="8" fill="#475569" stroke="#f6c453" stroke-width="3"/></svg>`);
    await ensureEnv('bush', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="34" r="24" fill="#15803d" stroke="#86efac" stroke-width="3"/></svg>`);
    await ensureEnv('mine', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="48" cy="48" r="40" fill="#312e81" stroke="#38e5c5" stroke-width="4"/></svg>`);
    await ensureEnv('gem', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><polygon points="20,4 34,20 20,36 6,20" fill="#e879f9" stroke="#fff" stroke-width="2"/></svg>`);
    await ensureEnv('box', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="6" y="6" width="52" height="52" rx="8" fill="#b45309" stroke="#fde68a" stroke-width="3"/></svg>`);
    await ensureEnv('cube', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36"><rect x="5" y="5" width="26" height="26" rx="6" fill="#22c55e" stroke="#fff" stroke-width="2"/></svg>`);
    if (!this.env.poison) this.env.poison = this.makePoisonTile(128);

    const projFallback = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="14" fill="#fbbf24" stroke="#fff" stroke-width="3"/></svg>`;
    for (const k of ['proj_slash', 'proj_fire', 'proj_bolt', 'proj_jade', 'proj_star', 'proj_wind', 'proj_ult']) {
      if (!this.proj[k]) this.proj[k] = await this.svgToImg(projFallback);
    }
  },

  // 방향 + 이동 여부 + walkFrame(0..3)에 따라 정확한 걷기 프레임 이미지를 반환
  getGuardianImg(id, isGolden, dir = 'front', moving = false, walkStep = 0) {
    const g = this.guardians[id];
    if (!g) return null;
    const set = isGolden ? g.golden : g.default;
    const frames = set[dir] || set.front;
    if (!frames || frames.length === 0) return null;
    if (!moving || frames.length === 1) return frames[0];

    if (frames.length >= 3) {
      // 3프레임(idle, w1, w2) -> 4박자 걷기 사이클: w1 -> idle -> w2 -> idle
      const cycle = [1, 0, 2, 0];
      return frames[cycle[walkStep % 4]] || frames[0];
    }
    // 2프레임(w1, w2) -> 교차 보폭
    return frames[walkStep % 2] || frames[0];
  },

  async init() {
    if (this.ready) return;

    const [
      s1, s2,
      s1FrontW1, s1FrontW2, s2FrontW1, s2FrontW2,
      s1Back, s2Back,
      s1BackW1, s1BackW2, s2BackW1, s2BackW2,
      s1Side, s2Side,
      s1SideW2, s2SideW2,
      sEnv, sProj
    ] = await Promise.all([
      this.loadImageWithFallback('images/sheet_guardians_1'),
      this.loadImageWithFallback('images/sheet_guardians_2'),
      this.loadImageWithFallback('images/sheet_guardians_1_front_w1'),
      this.loadImageWithFallback('images/sheet_guardians_1_front_w2'),
      this.loadImageWithFallback('images/sheet_guardians_2_front_w1'),
      this.loadImageWithFallback('images/sheet_guardians_2_front_w2'),
      this.loadImageWithFallback('images/sheet_guardians_1_back'),
      this.loadImageWithFallback('images/sheet_guardians_2_back'),
      this.loadImageWithFallback('images/sheet_guardians_1_back_w1'),
      this.loadImageWithFallback('images/sheet_guardians_1_back_w2'),
      this.loadImageWithFallback('images/sheet_guardians_2_back_w1'),
      this.loadImageWithFallback('images/sheet_guardians_2_back_w2'),
      this.loadImageWithFallback('images/sheet_guardians_1_side'),
      this.loadImageWithFallback('images/sheet_guardians_2_side'),
      this.loadImageWithFallback('images/sheet_guardians_1_side_w2'),
      this.loadImageWithFallback('images/sheet_guardians_2_side_w2'),
      this.loadImageWithFallback('images/sheet_env'),
      this.loadImageWithFallback('images/sheet_proj')
    ]);

    const loadGroup = (order, front0, frontW1, frontW2, back0, backW1, backW2, side1, side2) => {
      order.forEach((id, idx) => {
        const col = idx % 3, row = Math.floor(idx / 3);
        this.guardians[id] = { default: {}, golden: {} };
        for (const isGold of [false, true]) {
          const skinKey = isGold ? 'golden' : 'default';
          const set = this.guardians[id][skinKey];

          // Front frames
          const fFrames = [];
          if (front0) {
            this.usingRasterSheets = true;
            fFrames.push(this.extractCell(front0, col, row, { outSize: 192, removeBg: true, goldenTint: isGold }));
          }
          if (frontW1) fFrames.push(this.extractCell(frontW1, col, row, { outSize: 192, removeBg: true, goldenTint: isGold }));
          if (frontW2) fFrames.push(this.extractCell(frontW2, col, row, { outSize: 192, removeBg: true, goldenTint: isGold }));
          set.front = fFrames;

          // Back frames
          const bFrames = [];
          if (back0) bFrames.push(this.extractCell(back0, col, row, { outSize: 192, removeBg: true, goldenTint: isGold }));
          if (backW1) bFrames.push(this.extractCell(backW1, col, row, { outSize: 192, removeBg: true, goldenTint: isGold }));
          if (backW2) bFrames.push(this.extractCell(backW2, col, row, { outSize: 192, removeBg: true, goldenTint: isGold }));
          set.back = bFrames;

          // Right & Left (flipped) frames
          const rFrames = [];
          const lFrames = [];
          if (side1) {
            rFrames.push(this.extractCell(side1, col, row, { outSize: 192, removeBg: true, goldenTint: isGold, flipX: false }));
            lFrames.push(this.extractCell(side1, col, row, { outSize: 192, removeBg: true, goldenTint: isGold, flipX: true }));
          }
          if (side2) {
            rFrames.push(this.extractCell(side2, col, row, { outSize: 192, removeBg: true, goldenTint: isGold, flipX: false }));
            lFrames.push(this.extractCell(side2, col, row, { outSize: 192, removeBg: true, goldenTint: isGold, flipX: true }));
          }
          set.right = rFrames;
          set.left = lFrames;
        }
      });
    };

    loadGroup(['rat', 'ox', 'tiger', 'rabbit', 'dragon', 'snake'], s1, s1FrontW1, s1FrontW2, s1Back, s1BackW1, s1BackW2, s1Side, s1SideW2);
    loadGroup(['horse', 'goat', 'monkey', 'rooster', 'dog', 'pig'], s2, s2FrontW1, s2FrontW2, s2Back, s2BackW1, s2BackW2, s2Side, s2SideW2);

    if (sEnv) {
      this.usingRasterSheets = true;
      const tile1 = this.extractCell(sEnv, 0, 0, { outSize: 128, removeBg: false, isTile: true });
      this.env.tile1 = tile1;
      await new Promise(r => { tile1.onload = r; tile1.onerror = r; });
      this.env.tile2 = this.makeDarkerTile(tile1, 128);
      this.env.wall = this.extractCell(sEnv, 1, 0, { outSize: 160, removeBg: true });
      this.env.bush = this.extractCell(sEnv, 2, 0, { outSize: 160, removeBg: true });
      this.env.mine = this.extractCell(sEnv, 0, 1, { outSize: 192, removeBg: true });
      this.env.box  = this.extractCell(sEnv, 1, 1, { outSize: 160, removeBg: true });
      this.env.gem  = this.extractCell(sEnv, 2, 1, { outSize: 128, removeBg: true });
      this.env.poison = this.makePoisonTile(128);
    }

    if (sProj) {
      this.usingRasterSheets = true;
      this.proj.proj_slash = this.extractCell(sProj, 0, 0, { outSize: 128, removeBg: true });
      this.proj.proj_fire  = this.extractCell(sProj, 1, 0, { outSize: 128, removeBg: true });
      this.proj.proj_bolt  = this.extractCell(sProj, 2, 0, { outSize: 128, removeBg: true });
      this.proj.proj_jade  = this.extractCell(sProj, 0, 1, { outSize: 128, removeBg: true });
      this.proj.proj_star  = this.extractCell(sProj, 1, 1, { outSize: 128, removeBg: true });
      this.env.cube        = this.extractCell(sProj, 2, 1, { outSize: 128, removeBg: true });
      this.proj.proj_wind  = this.extractCell(sProj, 0, 0, { outSize: 128, removeBg: true, hueShift: -55 });
      this.proj.proj_ult   = this.extractCell(sProj, 1, 0, { outSize: 160, removeBg: true, goldenTint: true });
    }

    await this.initFallbackSVGs();

    const allImgs = [
      ...Object.values(this.guardians).flatMap(o => [
        ...o.default.front, ...o.default.back, ...o.default.right, ...o.default.left,
        ...o.golden.front, ...o.golden.back, ...o.golden.right, ...o.golden.left
      ]),
      ...Object.values(this.env),
      ...Object.values(this.proj)
    ].filter(Boolean);

    await Promise.all(allImgs.map(img => (
      img.complete ? Promise.resolve() : new Promise(r => { img.onload = r; img.onerror = r; })
    )));

    this.ready = true;
  }
};
