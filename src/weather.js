// Camp weather, drawn on its own canvas above the party cards: rain, snow or a sandstorm.
// Everything is particles with depth (near ones bigger, faster, blurrier) plus a soft haze, so it reads
// as weather seen through a lens rather than cartoon drops. Each kind fades in and out over a few seconds.

const rand = (a, b) => a + Math.random() * (b - a);

// tileable value noise, for the drifting dust clouds of the sandstorm
function noiseTile(size, seed) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const x = c.getContext("2d");
  const img = x.createImageData(size, size);
  const lat = (p) => { const g = new Float32Array(p * p); for (let i = 0; i < g.length; i++) g[i] = hash(i * 1.37 + seed * 91.1 + p); return g; };
  function hash(n) { const h = Math.sin(n * 127.1 + 311.7) * 43758.5453; return h - Math.floor(h); }
  const octs = [[4, 0.5], [8, 0.27], [16, 0.15], [32, 0.08]].map(([p, w]) => ({ p, w, g: lat(p) }));
  for (let yy = 0; yy < size; yy++) for (let xx = 0; xx < size; xx++) {
    let v = 0;
    for (const o of octs) {
      const fx = (xx / size) * o.p, fy = (yy / size) * o.p;
      const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const u = tx * tx * (3 - 2 * tx), w = ty * ty * (3 - 2 * ty);
      const at = (a, b) => o.g[((b % o.p) * o.p) + (a % o.p)];
      const a = at(x0, y0), b = at(x0 + 1, y0), c2 = at(x0, y0 + 1), d = at(x0 + 1, y0 + 1);
      v += (a + (b - a) * u + (c2 - a) * w + (a - b - c2 + d) * u * w) * o.w;
    }
    const k = Math.max(0, Math.min(1, (v - 0.28) * 1.5));
    const i = (yy * size + xx) * 4;
    img.data[i] = 196; img.data[i + 1] = 146; img.data[i + 2] = 88; img.data[i + 3] = Math.round(235 * k);
  }
  x.putImageData(img, 0, 0);
  return c;
}

function softSprite(r, core, rgb) {
  const c = document.createElement("canvas");
  c.width = c.height = r * 2;
  const x = c.getContext("2d"), g = x.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(core, `rgba(${rgb},.85)`); g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g; x.fillRect(0, 0, r * 2, r * 2);
  return c;
}

export function createWeather(cv) {
  const cx = cv.getContext("2d");
  let W = 0, H = 0, S = 1;
  let kind = "", want = "", amt = 0; // what is falling now, what the GM asked for, how strong (0..1)
  let t = 0, accum = 0;
  const drops = [], splashes = [], flakes = [], grit = [];
  let sprites = null, dust = null;

  function resize(w, h, s, dpr) {
    W = w; H = h; S = s;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    cv.style.width = w + "px"; cv.style.height = h + "px";
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function set(k) { want = k || ""; if (!kind && want) { kind = want; seed(); } }
  function seed() {
    drops.length = splashes.length = flakes.length = grit.length = 0;
    accum = 0;
    if (kind === "snow" && !sprites) sprites = { sharp: softSprite(8, 0.35, "255,255,255"), soft: softSprite(16, 0.15, "245,248,255"), warm: softSprite(10, 0.3, "255,214,170") };
    if (kind === "sand" && !dust) dust = [noiseTile(128, 1), noiseTile(128, 7)];
  }

  const wind = () => Math.sin(t * 0.23) * 0.6 + Math.sin(t * 0.61 + 1.3) * 0.3 + Math.sin(t * 1.7) * 0.1; // -1..1, slow gusts

  // ---------- rain ----------
  function newDrop(top) {
    const z = Math.pow(Math.random(), 1.6) * 0.85 + 0.15; // most drops are far away
    return { x: rand(-W * 0.2, W * 1.1), y: top ? rand(-H, H) : rand(-120, -10) * S, z, ground: H * (0.62 + 0.38 * z) + rand(-20, 20) * S };
  }
  function rain(dt, light) {
    const n = Math.round(700 * amt * Math.min(1.4, W / 1400));
    while (drops.length < n) drops.push(newDrop(true));
    if (drops.length > n) drops.length = n;
    const wd = 0.12 + wind() * 0.07;
    // the air goes grey and a little darker
    cx.fillStyle = `rgba(70,82,104,${0.16 * amt})`; cx.fillRect(0, 0, W, H);
    cx.lineCap = "round";
    for (const d of drops) {
      const sp = (900 + 1300 * d.z) * S;
      d.y += sp * dt; d.x += sp * wd * dt;
      if (d.y > d.ground) {
        if (d.z > 0.55 && Math.random() < 0.7) for (let i = 0; i < 2; i++) splashes.push({ x: d.x, y: d.ground, vx: rand(-60, 60) * S * d.z, vy: -rand(60, 150) * S * d.z, age: 0, life: rand(0.18, 0.32), z: d.z });
        Object.assign(d, newDrop(false));
        continue;
      }
      const len = sp * 0.022, a = (0.07 + 0.26 * d.z * d.z) * amt;
      // drops near the fire catch its warm light
      const fd = Math.hypot(d.x - W / 2, (d.y - H) * 1.4) / (H * 0.85);
      const warm = Math.max(0, 1 - fd) * light;
      const r = Math.round(185 + 70 * warm), g = Math.round(198 + 10 * warm), b = Math.round(220 - 90 * warm);
      cx.strokeStyle = `rgba(${r},${g},${b},${a + warm * 0.15 * amt})`;
      cx.lineWidth = (0.5 + 1.4 * d.z) * S;
      cx.beginPath(); cx.moveTo(d.x, d.y); cx.lineTo(d.x - len * wd, d.y - len); cx.stroke();
    }
    for (let i = splashes.length - 1; i >= 0; i--) {
      const s = splashes[i];
      s.age += dt; s.vy += 900 * S * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.age > s.life) { splashes.splice(i, 1); continue; }
      cx.fillStyle = `rgba(200,212,230,${(1 - s.age / s.life) * 0.35 * amt})`;
      cx.fillRect(s.x, s.y, 1.3 * S * s.z, 1.3 * S * s.z);
    }
    // a low mist where the rain hits the ground
    const mg = cx.createLinearGradient(0, H * 0.7, 0, H);
    mg.addColorStop(0, "rgba(150,160,180,0)"); mg.addColorStop(1, `rgba(150,160,180,${0.13 * amt})`);
    cx.fillStyle = mg; cx.fillRect(0, H * 0.7, W, H * 0.3);
  }

  // ---------- snow ----------
  function newFlake(top) {
    const z = Math.pow(Math.random(), 2) * 0.95 + 0.05;
    return { x: rand(-W * 0.1, W * 1.1), y: top ? rand(-20, H) : rand(-60, -10) * S, z, ph: rand(0, 6.28), fq: rand(0.6, 1.6), spin: rand(0.5, 1.5) };
  }
  function snow(dt, light) {
    accum = Math.min(1, accum + dt / 90);
    const n = Math.round(650 * amt * Math.min(1.4, W / 1400));
    while (flakes.length < n) flakes.push(newFlake(true)); // new flakes fade in anywhere, not all at the top
    if (flakes.length > n) flakes.length = n;
    cx.fillStyle = `rgba(200,212,232,${0.09 * amt})`; cx.fillRect(0, 0, W, H);
    const wd = wind();
    for (const f of flakes) {
      const fall = (18 + 75 * f.z) * S;
      f.y += fall * dt;
      f.x += (Math.sin(t * f.fq + f.ph) * 22 * f.z + wd * 40 * f.z) * S * dt;
      if (f.y > H + 20 || f.x < -W * 0.15 || f.x > W * 1.15) { Object.assign(f, newFlake(false)); continue; }
      const near = f.z > 0.8;
      const size = (near ? 7 + 10 * (f.z - 0.8) * 5 : 1.6 + 4.5 * f.z) * S;
      const fd = Math.hypot(f.x - W / 2, (f.y - H) * 1.4) / (H * 0.8);
      const warm = Math.max(0, 1 - fd) * light;
      cx.globalAlpha = (near ? 0.32 : 0.12 + 0.62 * f.z) * amt * (0.85 + 0.15 * Math.sin(t * f.spin * 3 + f.ph));
      cx.drawImage(warm > 0.35 ? sprites.warm : near ? sprites.soft : sprites.sharp, f.x - size, f.y - size, size * 2, size * 2);
    }
    cx.globalAlpha = 1;
    // it settles on the ground the longer it falls
    const gg = cx.createLinearGradient(0, H * 0.82, 0, H);
    gg.addColorStop(0, "rgba(230,236,248,0)"); gg.addColorStop(1, `rgba(230,236,248,${0.22 * amt * accum})`);
    cx.fillStyle = gg; cx.fillRect(0, H * 0.82, W, H * 0.18);
  }

  // ---------- sandstorm ----------
  function newGrit(fromSide, dir) {
    const z = Math.pow(Math.random(), 1.5) * 0.9 + 0.1;
    return { x: fromSide ? (dir > 0 ? rand(-80, -10) : W + rand(10, 80)) * 1 : rand(0, W), y: rand(-20, H), z, wob: rand(0, 6.28) };
  }
  function sand(dt, light) {
    const gust = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(t * 0.37) * Math.sin(t * 0.83 + 0.6));
    const dir = 1; // blowing left to right
    // thick, warm air, worse in the gusts
    cx.fillStyle = `rgba(150,102,56,${(0.1 + 0.08 * gust) * amt})`; cx.fillRect(0, 0, W, H);
    // rolling clouds of dust at two depths
    const tile = 128 * 7 * S;
    // stretched along the wind, so they read as sheets of blowing dust, not blobs
    [[dust[0], 150, 0.24, 1], [dust[1], 300, 0.17, 0.6]].forEach(([img, sp, al, sc]) => {
      const sw = tile * sc * 2.6, sh = tile * sc * 0.7;
      const ox = ((t * sp * S * dir) % sw + sw) % sw, oy = ((t * sp * 0.05 * S) % sh + sh) % sh;
      cx.globalAlpha = al * amt * gust;
      for (let x = -sw + ox - sw; x < W + sw; x += sw) for (let y = -sh + oy; y < H + sh; y += sh) cx.drawImage(img, x, y, sw, sh);
    });
    cx.globalAlpha = 1;
    // grit streaking past
    const n = Math.round(550 * amt * Math.min(1.4, W / 1400));
    while (grit.length < n) grit.push(newGrit(false, dir));
    if (grit.length > n) grit.length = n;
    cx.lineCap = "round";
    for (const g of grit) {
      const sp = (500 + 1500 * g.z) * S * gust;
      g.x += sp * dir * dt; g.y += (40 + Math.sin(t * 3 + g.wob) * 60) * S * g.z * dt;
      if (g.x > W + 90 || g.x < -90 || g.y > H + 20) { Object.assign(g, newGrit(true, dir)); continue; }
      const len = sp * 0.012 * (0.4 + g.z);
      cx.strokeStyle = `rgba(${Math.round(196 + 30 * light)},${Math.round(150 + 10 * light)},100,${(0.05 + 0.24 * g.z * g.z) * amt})`;
      cx.lineWidth = (0.5 + 1.2 * g.z * g.z) * S;
      cx.beginPath(); cx.moveTo(g.x, g.y); cx.lineTo(g.x - len * dir, g.y - len * 0.05); cx.stroke();
    }
    // the edges of the world disappear
    const vg = cx.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.25, W / 2, H * 0.55, Math.max(W, H) * 0.75);
    vg.addColorStop(0, "rgba(160,112,62,0)"); vg.addColorStop(1, `rgba(160,112,62,${0.28 * amt * gust})`);
    cx.fillStyle = vg; cx.fillRect(0, 0, W, H);
  }

  // dt in seconds; light = how much the fire lights things up (0..1); dim = how dark the camp is (0..1)
  function frame(dt, light, dim) {
    t += dt;
    if (want !== kind) { amt = Math.max(0, amt - dt / 3); if (amt <= 0) { kind = want; if (kind) seed(); } }
    else if (kind) amt = Math.min(1, amt + dt / 4);
    cx.clearRect(0, 0, W, H);
    if (!kind || amt <= 0) return;
    cx.save();
    cx.globalAlpha = 1;
    const k0 = amt;
    amt = k0 * (1 - 0.55 * dim);
    if (kind === "rain") rain(dt, light);
    else if (kind === "snow") snow(dt, light);
    else if (kind === "sand") sand(dt, light);
    amt = k0;
    cx.restore();
  }

  return { resize, set, frame, get kind() { return want; }, get raining() { return kind === "rain" && amt > 0.3; } };
}
