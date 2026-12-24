'use strict';
/* Blockwake core: block types, textures, ship meshing, flotation, starter ships, ship codes */
const W = 13, H = 24, L = 33, OLD_N = 13 * 20 * 33, // ships were 20 high once; layers are stored bottom up, so old codes just stop early
  N = W * H * L, CX = 6;
const ix = (x, y, z) => x + W * (z + L * y);
const inB = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < W && y < H && z < L;
// rot 0..3 faces +z, +x, -z, -x. The bow is +z, starboard is -x.
const DIR = [[0, 1], [1, 0], [0, -1], [-1, 0]];

const COLORS = [
  ['Oak', '#b98148'], ['Walnut', '#70452a'], ['Birch', '#e0c48c'], ['White', '#f6f2e6'], ['Black', '#2b2b33'],
  ['Red', '#c8322f'], ['Orange', '#ec7a24'], ['Yellow', '#f9c535'], ['Green', '#4f9a3c'], ['Teal', '#1c9a98'],
  ['Blue', '#2c62c4'], ['Purple', '#7a45b0'], ['Pink', '#ee86ab'], ['Grey', '#8b9298']];
const RGB = COLORS.map(c => { const n = parseInt(c[1].slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255] });
const WHITE = [1, 1, 1];

// full: solid cube for culling and walking. tight: keeps water out.
const B = [null,
  { n: 'Plank', fee: 1, m: .55, hp: 1, full: 1, tight: 1, tint: 1, tile: 0, d: 'The basic hull block. Takes any paint.' },
  { n: 'Log', fee: 1.5, m: .6, hp: 1.6, full: 1, tight: 1, tint: 1, tile: 1, d: 'Tougher than plank, a little heavier.' },
  { n: 'Slope', fee: 1, m: .3, hp: 1, tight: 1, tint: 1, rot: 1, d: 'Ramp you can walk up. Good for stairs and roofs.' },
  { n: 'Keel slope', fee: 1, m: .3, hp: 1, tight: 1, tint: 1, rot: 1, d: 'Upside-down slope for bows and bellies.' },
  { n: 'Half slab', fee: .5, m: .28, hp: 1, tight: 1, tint: 1, d: 'Half-height deck.' },
  { n: 'Iron plate', m: 1.5, hp: 4, full: 1, tight: 1, tint: 0, tile: 3, cost: 8, d: 'Shrugs off cannonballs, but it is heavy.' },
  { n: 'Window', fee: 2, m: .35, hp: .6, tight: 1, glass: 1, full: 0, solid: 1, d: 'Glass. Keeps the sea out until it is hit.' },
  { n: 'Mast', fee: 2, m: .3, hp: 1.6, tint: 1, d: 'Holds sails up. Shoot one out and what it carries falls.' },
  { n: 'Sail', fee: 1, m: .04, hp: .5, tint: 1, rot: 1, d: 'More sail, more speed. Paint pixel art on it.' },
  { n: 'Railing', fee: .5, m: .1, hp: .6, tint: 1, d: 'Fence that joins up with its neighbours.' },
  { n: 'Ladder', fee: 1, m: .05, hp: .6, tint: 1, rot: 1, d: 'Climb it by walking into it.' },
  { n: 'Cannon', m: 1.8, hp: 2, rot: 1, cost: 60, gun: 1, d: 'Faces outboard on its own. R turns it.' },
  { n: 'Long gun', m: 2.8, hp: 2, rot: 1, cost: 150, gun: 2, d: 'Longer range, and it punches bigger holes.' },
  { n: 'Helm', m: .4, hp: 99, rot: 1, tint: 1, d: 'You steer from here. One per ship.' },
  { n: 'Lantern', fee: 3, m: .1, hp: .6, d: 'Lights the deck after dark.' },
  { n: 'Cargo crate', fee: 10, m: .4, hp: 1, full: 1, tile: 6, d: 'Each one stows two more pieces of loot.' },
  { n: 'Flag', fee: 5, m: .05, hp: .5, tint: 1, d: 'Flies your own flag, once you draw one under Flag in the port shop.' },
  { n: 'Steam engine', m: 5, hp: 3, rot: 1, full: 0, solid: 1, tight: 1, cost: 220, d: 'Pushes the ship whatever the wind does.' },
  { n: 'Gold block', m: 1.4, hp: 2, full: 1, tight: 1, tile: 7, cost: 12, d: 'Pure showing off.' },
  { n: 'Figurehead', fee: 25, m: .5, hp: 1.5, rot: 1, tint: 1, d: 'Sea dragon for the bow.' },
  { n: 'Glow crystal', fee: 6, m: .3, hp: 1, full: 1, tight: 1, tint: 1, glow: 1, tile: 8, d: 'Shines in whatever colour you paint it.' },
  { n: 'Cork', fee: 3, m: .1, hp: .5, full: 1, tight: 1, tile: 9, d: 'Very light. Floats even when the hull is full of holes.' },
  { n: 'Carronade', m: 2.2, hp: 2, rot: 1, cost: 260, gun: 3, d: 'Short and brutal. Smashes hulls up close, but drops shot in the sea past 100 m.' },
  { n: 'Swivel gun', m: .5, hp: 1, rot: 1, cost: 140, gun: 4, d: 'Small shot, loaded in about a second. Swings wider than other guns.' },
  { n: 'Mortar', m: 3.4, hp: 2, rot: 1, cost: 650, gun: 5, d: 'Lobs bombs high over walls and waves. Slow to load, and they burst when they land.' },
  { n: 'Chain gun', m: 2, hp: 2, rot: 1, cost: 320, gun: 6, d: 'Fires two balls on a chain. Shreds sails and masts so a ship can’t run.' },
  { n: 'Copper plate', m: .9, hp: 2.4, full: 1, tight: 1, tint: 0, tile: 16, cost: 5, d: 'Tougher than wood and lighter than iron.' },
  { n: 'Fish barrel', m: .5, hp: 1, full: 1, tight: 1, tint: 1, tile: 1, cost: 15, d: 'Keeps 12 more fish fresh. Sell them at the fishmonger.' }];
// How each kind of gun shoots. sp: speed, pow: damage, cd: seconds to load, arc: how far it swings
const GUNS = [null, { sp: 56, pow: 1.05, cd: 4, arc: .62 }, { sp: 72, pow: 1.7, cd: 5.5, arc: .62 }, { sp: 40, pow: 2.6, cd: 5.5, arc: .62, s: 1.35 }, { sp: 62, pow: .42, cd: 1.15, arc: 1.05, s: .55 }, { sp: 41, pow: 2.7, cd: 9, arc: .8, lob: 1, s: 1.6 }, { sp: 54, pow: .4, cd: 5, arc: .62, chain: 1, s: .8 }];
const T = { plank: 1, log: 2, slope: 3, keel: 4, slab: 5, iron: 6, glass: 7, mast: 8, sail: 9, rail: 10, ladder: 11, cannon: 12, long: 13, helm: 14, lantern: 15, crate: 16, flag: 17, engine: 18, gold: 19, figure: 20, crystal: 21, cork: 22, carro: 23, swivel: 24, mortar: 25, chain: 26, copper: 27, barrel: 28 };
const gunOf = k => GUNS[(B[k] && B[k].gun) || 1];

/* ---------- pixel textures ---------- */
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const TILES = 8;
function makeAtlas() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  const px = (t, f) => { const ox = t % 8 * 16, oy = (t >> 3) * 16; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = f(x, y, rnd()); g.fillStyle = Array.isArray(v) ? `rgb(${v.map(a => a | 0)})` : `rgb(${v | 0},${v | 0},${v | 0})`; g.fillRect(ox + x, oy + y, 1, 1) } };
  const m = (c, k) => c.map(a => Math.min(255, a * k));
  px(0, (x, y, r) => { const row = y >> 2, e = y % 4 === 3, j = (x + row * 7) % 16 === 0; return e || j ? 168 : 226 + r * 26 - (y % 4 === 0 ? 0 : 6) });
  px(1, (x, y, r) => x % 4 === 0 ? 165 + r * 20 : 212 + r * 34);
  px(2, (x, y, r) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)) | 0; return d > 6 ? 150 : d % 2 ? 235 : 200 + r * 12 });
  px(3, (x, y, r) => { const e = x === 0 || y === 0, s = x === 15 || y === 15, rv = (x === 3 || x === 12) && (y === 3 || y === 12); return m([126, 138, 148], rv ? 1.45 : e ? 1.22 : s ? .7 : .95 + r * .08) });
  px(4, (x, y, r) => x < 1 || y < 1 || x > 14 || y > 14 ? [120, 84, 52] : (x + y) % 11 < 2 ? [235, 252, 255] : [160, 216, 226]);
  px(5, (x, y, r) => x % 8 === 0 || y === 15 ? 214 : 240 + r * 14);
  px(6, (x, y, r) => x < 2 || y < 2 || x > 13 || y > 13 || Math.abs(x - y) < 2 ? [150 + r * 14, 100, 56] : [196 + r * 14, 144, 88]);
  px(7, (x, y, r) => x < 1 || y < 1 ? [255, 244, 170] : x > 14 || y > 14 ? [190, 124, 24] : [246, 194 + r * 22, 60]);
  px(8, (x, y, r) => (x * 3 + y * 5) % 13 < 3 ? 255 : 205 + r * 30);
  px(9, (x, y, r) => r > .86 ? [140, 96, 58] : [206, 164 + r * 14, 112]);
  px(10, (x, y, r) => m([110, 178, 74], .86 + r * .24));
  px(11, (x, y, r) => m([240, 216, 156], .92 + r * .12));
  px(12, (x, y, r) => m([136, 134, 138], (y % 5 === 0 ? .76 : .9) + r * .2));
  px(13, (x, y, r) => y < 4 + r * 2 ? m([104, 170, 70], .88 + r * .2) : m([150, 108, 72], .84 + r * .24));
  px(14, (x, y, r) => m([240, 248, 255], .94 + r * .07));
  px(15, (x, y, r) => r > .8 ? [52, 120, 52] : m([84, 168, 70], .8 + r * .3));
  px(16, () => 255);
  px(17, (x, y, r) => y % 4 === 3 || (x + (y >> 2) * 4) % 8 === 0 ? [150, 56, 44] : [206 + r * 18, 84, 62]);
  px(18, (x, y, r) => r > .88 ? [255, 130, 40] : m([62, 54, 62], .8 + r * .4));
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t;
}

/* ---------- geometry buckets ---------- */
const bucket = () => ({ p: [], n: [], u: [], c: [] });
// Faces are wound automatically to point away from (rx,ry,rz).
function poly(b, pts, tile, col, rx, ry, rz, sh) {
  const [a, d, e] = pts;
  let ux = d[0] - a[0], uy = d[1] - a[1], uz = d[2] - a[2], vx = e[0] - a[0], vy = e[1] - a[1], vz = e[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  let gx = 0, gy = 0, gz = 0; const k = pts.length; for (let t = 0; t < k; t++) { const q = pts[t]; gx += q[0]; gy += q[1]; gz += q[2] }
  const flip = nx * (gx / k - rx) + ny * (gy / k - ry) + nz * (gz / k - rz) < 0; if (flip) { nx = -nx; ny = -ny; nz = -nz }
  const tx = tile % 8, ty = tile >> 3, e1 = .03, u0 = (tx + e1 + 0 * (1 - 2 * e1)) / 8, u1 = (tx + e1 + 1 * (1 - 2 * e1)) / 8, v0 = 1 - (ty + 1 - e1 - 0 * (1 - 2 * e1)) / 4, v1 = 1 - (ty + 1 - e1 - 1 * (1 - 2 * e1)) / 4;
  const tri = k === 3 ? TRI[flip ? 1 : 0] : (sh && sh[0] + sh[2] < sh[1] + sh[3]) ? TRI[flip ? 3 : 2] : TRI[flip ? 5 : 4], P = b.p, N_ = b.n, C = b.c, UV = b.u;
  for (let t = 0; t < tri.length; t++) { const i = tri[t], q = pts[i], s = sh ? sh[i] : 1; P.push(q[0], q[1], q[2]); N_.push(nx, ny, nz); C.push(col[0] * s, col[1] * s, col[2] * s); UV.push(i === 1 || i === 2 ? u1 : u0, i >= 2 ? v1 : v0) }
}
const TRI = [[0, 1, 2], [2, 1, 0], [1, 2, 3, 1, 3, 0], [0, 3, 1, 3, 2, 1], [0, 1, 2, 0, 2, 3], [3, 2, 0, 2, 1, 0]];
const rotP = (p, r, o) => { const x = p[0] - .5, z = p[2] - .5, q = r & 3; const a = q === 0 ? [x, z] : q === 1 ? [z, -x] : q === 2 ? [-x, -z] : [-z, x]; return [o[0] + a[0] + .5, o[1] + p[1], o[2] + a[1] + .5] };
function box(b, x0, y0, z0, x1, y1, z1, tile, col, o = [0, 0, 0], r = 0) {
  const P = (x, y, z) => rotP([x, y, z], r, o), c = P((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const q = (...a) => poly(b, a, tile, col, c[0], c[1], c[2]);
  q(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)); q(P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0));
  q(P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0)); q(P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0));
  q(P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)); q(P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1));
}
const geo = b => { const g = new THREE.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', b.p, 3); f('normal', b.n, 3); f('uv', b.u, 2); f('color', b.c, 3); return g };
const ONE4 = [1, 1, 1, 1];
const FACES = [ // normal, then corners: bottom-left, bottom-right, top-right, top-left
  [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]], [[0, 0, -1], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]],
  [[1, 0, 0], [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]]], [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]],
  [[0, 1, 0], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]], [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]]];
const AOF = FACES.map(([n, v]) => { const ax = n[0] ? 0 : n[1] ? 1 : 2, a1 = (ax + 1) % 3, a2 = (ax + 2) % 3; return v.map(p => { const o = [0, 0, 0, 0, 0, 0]; o[a1] = p[a1] * 2 - 1; o[3 + a2] = p[a2] * 2 - 1; return o }) });
const IRON = [.62, .66, .7], DARK = [.3, .3, .34], BROWN = RGB[1];

// Build ship geometry. set = how much of each sail is let out, 0..1
function meshShip(d, set = 1, yMax = H) {
  const { t, r, c } = d, out = { solid: bucket(), glow: bucket(), glass: bucket(), sail: bucket() };
  const get = (x, y, z) => inB(x, y, z) && y < yMax ? t[ix(x, y, z)] : 0;
  const full = (x, y, z) => { const k = get(x, y, z); return k && B[k].full ? 1 : 0 };
  const FB = new Uint8Array(N); for (let i = 0; i < N; i++) { const k = t[i]; FB[i] = k && B[k].full && (i / (W * L) | 0) < yMax ? 1 : 0 } const fullI = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < W && y < H && z < L ? FB[x + W * (z + L * y)] : 0;
  for (let y = 0; y < yMax; y++) for (let z = 0; z < L; z++) for (let x = 0; x < W; x++) {
    const i = ix(x, y, z), k = t[i]; if (!k) continue;
    const b = B[k], col = b.tint ? RGB[c[i]] : WHITE, o = [x, y, z], R = r[i], S = out.solid, bx = (...a) => box(S, ...a, o, R);
    if (b.full || k === T.glass) {
      const dst = k === T.glass ? out.glass : b.glow ? out.glow : S;
      for (let fi = 0; fi < 6; fi++) { const [n, v] = FACES[fi];
        const nk = get(x + n[0], y + n[1], z + n[2]); if (nk && (B[nk].full || nk === k)) continue;
        let sh; if (b.glow) sh = ONE4; else { sh = [0, 0, 0, 0]; const bx_ = x + n[0], by_ = y + n[1], bz_ = z + n[2], O = AOF[fi]; for (let vi = 0; vi < 4; vi++) { const o_ = O[vi], A = fullI(bx_ + o_[0], by_ + o_[1], bz_ + o_[2]), C = fullI(bx_ + o_[3], by_ + o_[4], bz_ + o_[5]), D = fullI(bx_ + o_[0] + o_[3], by_ + o_[1] + o_[4], bz_ + o_[2] + o_[5]); sh[vi] = 1 - (A && C ? 3 : A + C + D) * .14 } }
        poly(dst, v.map(p => [x + p[0], y + p[1], z + p[2]]), k === T.log && n[1] ? 2 : k === T.glass ? 4 : b.tile, col, x + .5, y + .5, z + .5, sh);
      }
      continue;
    }
    if (k === T.slope || k === T.keel) {
      const P = (a, e, f) => rotP([a, e, f], R, o), cc = k === T.slope ? P(.5, .33, .66) : P(.5, .66, .33), q = (...a) => poly(S, a, 0, col, ...cc);
      if (k === T.slope) { q(P(0, 0, 0), P(1, 0, 0), P(1, 1, 1), P(0, 1, 1)); q(P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1)); q(P(0, 0, 0), P(1, 0, 0), P(1, 0, 1), P(0, 0, 1)); q(P(0, 0, 0), P(0, 0, 1), P(0, 1, 1)); q(P(1, 0, 0), P(1, 0, 1), P(1, 1, 1)) }
      else { q(P(0, 0, 0), P(1, 0, 0), P(1, 1, 1), P(0, 1, 1)); q(P(0, 0, 0), P(1, 0, 0), P(1, 1, 0), P(0, 1, 0)); q(P(0, 1, 0), P(1, 1, 0), P(1, 1, 1), P(0, 1, 1)); q(P(0, 0, 0), P(0, 1, 1), P(0, 1, 0)); q(P(1, 0, 0), P(1, 1, 1), P(1, 1, 0)) }
    } else if (k === T.slab) box(S, 0, 0, 0, 1, .5, 1, 0, col, o);
    else if (k === T.mast) box(S, .3, 0, .3, .7, 1, .7, 1, col, o);
    else if (k === T.sail) {
      const al = R & 1; let up = y, dn = y; while (get(x, up + 1, z) === k) up++; while (dn > 0 && get(x, dn - 1, z) === k) dn--;
      const n = up - dn + 1, show = Math.max(set > 0 ? 1 : 0, Math.round(n * set)), from = up - y;
      if (from >= show) { if (show === 0 && from === 0) box(out.sail, 0, .62, .34, 1, .96, .66, 5, col, o, al) ; continue }
      const isS = (a, e) => get(al ? x : x + a, y + e, al ? z + a : z) === k && from - e < show;
      const bul = (a, e) => { const p = a ? 1 : -1, q = e ? 1 : -1; return isS(p, 0) && isS(0, q) && isS(p, q) ? .55 : (isS(p, 0) || !e) && isS(0, q) ? .2 : 0 };
      const f = al ? 0 : 1, pt = (a, e, off) => { const w = .5 + (R === 2 || R === 3 ? -1 : 1) * (bul(a, e)) + off; return al ? [x + w, y + e, z + a] : [x + a, y + e, z + w] };
      for (const s of [-.04, .04]) poly(out.sail, [pt(0, 0, s), pt(1, 0, s), pt(1, 1, s), pt(0, 1, s)], 5, col, x + .5 - (al ? s * 400 : 0), y + .5, z + .5 - (al ? 0 : s * 400));
    } else if (k === T.rail) {
      box(S, .38, 0, .38, .62, 1, .62, 1, col, o); const j = (a, e) => { const q = get(x + a, y, z + e); return q && (q === k || B[q].full || B[q].solid) };
      [[0, 1, 0], [1, 0, 1], [0, -1, 2], [-1, 0, 3]].forEach(([a, e, q]) => { if (j(a, e)) { box(S, .42, .74, .5, .58, .92, 1, 1, col, o, q); box(S, .44, .3, .5, .56, .42, 1, 1, col, o, q) } });
    } else if (k === T.ladder) { bx(.1, 0, .84, .22, 1, .96, 1, col); bx(.78, 0, .84, .9, 1, .96, 1, col); for (const h of [.1, .43, .76]) bx(.22, h, .86, .78, h + .12, .95, 1, col) }
    else if (k === T.cannon || k === T.long) {
      const f = k === T.long ? 1.75 : 1.3, w = k === T.long ? .02 : 0, g = k === T.long ? [.82, .6, .32] : DARK;
      bx(.16, 0, .08, .84, .34, .8, 1, BROWN); for (const a of [.04, .82]) for (const e of [.1, .58]) bx(a, 0, e, a + .14, .24, e + .24, 16, DARK);
      bx(.32 - w, .34, -.06, .68 + w, .7, .5, 16, g); bx(.37 - w, .38, .5, .63 + w, .66, f, 16, g); bx(.33 - w, .34, f, .67 + w, .7, f + .12, 16, g);
    } else if (k === T.carro) {
      const g = [.36, .34, .36]; bx(.12, 0, .05, .88, .3, .85, 1, BROWN); for (const a of [0, .84]) for (const e of [.08, .58]) bx(a, 0, e, a + .16, .26, e + .26, 16, DARK); bx(.2, .3, -.05, .8, .88, .55, 16, g); bx(.24, .34, .55, .76, .84, 1.02, 16, g); bx(.18, .28, 1.02, .82, .9, 1.16, 16, [.5, .46, .42]); bx(.34, .44, 1.14, .66, .74, 1.18, 16, [.06, .06, .07]);
    } else if (k === T.swivel) {
      bx(.4, 0, .4, .6, .62, .6, 1, BROWN); bx(.34, .62, .4, .66, .72, .6, 16, DARK); bx(.4, .7, .1, .6, .9, 1.05, 16, [.82, .6, .32]); bx(.37, .67, 1.05, .63, .93, 1.15, 16, [.9, .7, .4]); bx(.46, .76, -.25, .54, .84, .1, 1, RGB[0]);
    } else if (k === T.mortar) {
      bx(.06, 0, .06, .94, .26, .94, 1, BROWN); bx(.1, .26, .28, .26, .7, .72, 16, DARK); bx(.74, .26, .28, .9, .7, .72, 16, DARK); for (let q = 0; q < 4; q++) bx(.22 - q * .01, .24 + q * .22, .2 + q * .09, .78 + q * .01, .5 + q * .22, .7 + q * .09, 16, [.34 + q * .03, .33 + q * .03, .36 + q * .03]); bx(.18, 1.12, .52, .82, 1.24, 1.1, 16, [.82, .6, .32]); bx(.34, 1.22, .66, .66, 1.26, .96, 16, [.06, .06, .07]);
    } else if (k === T.chain) {
      bx(.1, 0, .08, .9, .34, .8, 1, BROWN); for (const a of [-.02, .86]) for (const e of [.1, .58]) bx(a, 0, e, a + .16, .24, e + .24, 16, DARK); for (const a of [.14, .54]) { bx(a, .34, -.02, a + .32, .66, .5, 16, [.82, .6, .32]); bx(a + .04, .38, .5, a + .28, .62, 1.25, 16, [.82, .6, .32]); bx(a, .34, 1.25, a + .32, .66, 1.36, 16, DARK) }
    } else if (k === T.helm) {
      bx(.36, 0, .4, .64, .95, .68, 1, col); const g = RGB[7];
      for (const a of [[.1, .6, .9, .72], [.1, 1.28, .9, 1.4], [.1, .6, .22, 1.4], [.78, .6, .9, 1.4], [0, .95, 1, 1.05], [.45, .5, .55, 1.5]]) bx(a[0], a[1], .24, a[2], a[3], .34, 1, col);
      bx(.42, .92, .18, .58, 1.08, .4, 16, g);
    } else if (k === T.lantern) { box(S, .28, 0, .28, .72, .1, .72, 16, DARK, o); box(S, .28, .62, .28, .72, .74, .72, 16, DARK, o); box(S, .42, .74, .42, .58, 1, .58, 16, DARK, o); box(out.glow, .33, .1, .33, .67, .62, .67, 16, [1, .82, .42], o) }
    else if (k === T.flag) { box(S, .44, 0, .44, .56, 1, .56, 1, BROWN, o); if (d.flag) box(S, .44, 1, .44, .56, 1.3, .56, 1, BROWN, o); else box(S, .47, .35, -.75, .53, .95, .44, 5, col, o); }
    else if (k === T.engine) { bx(.04, 0, .02, .96, .8, .98, 3, WHITE); bx(.3, .8, .55, .7, 1.7, .95, 16, DARK); bx(.24, 1.6, .49, .76, 1.75, 1.01, 16, RGB[5]); box(out.glow, .3, .18, -.02, .7, .5, .04, 16, [1, .5, .15], o, R) }
    else if (k === T.figure) {
      bx(.25, 0, 0, .75, .8, .5, 1, col); bx(.22, .45, .3, .78, 1.05, 1, 1, col); bx(.28, .5, 1, .72, .82, 1.5, 1, col); bx(.28, .36, .9, .72, .46, 1.4, 1, col);
      bx(.24, 1.05, .3, .36, 1.4, .46, 16, RGB[2]); bx(.64, 1.05, .3, .76, 1.4, .46, 16, RGB[2]); bx(.44, 1.05, .1, .56, 1.25, .8, 16, RGB[5]);
      for (const a of [.18, .72]) box(out.glow, a, .78, .78, a + .1, .92, .92, 16, [1, .85, .2], o, R);
    }
  }
  return out;
}
// collision boxes inside one cell: [x0,y0,z0,x1,y1,z1]
const FULLB = [[0, 0, 0, 1, 1, 1]], SLOPEB = [0, 1, 2, 3].map(r => [0, 1, 2, 3].map(s => { const a = s / 4, b = a + .25, h = b; return r === 0 ? [0, 0, a, 1, h, b] : r === 1 ? [a, 0, 0, b, h, 1] : r === 2 ? [0, 0, 1 - b, 1, h, 1 - a] : [1 - b, 0, 0, 1 - a, h, 1] }));
const colBoxes = (k, r) => !k || k === T.sail || k === T.flag || k === T.ladder || k === T.lantern ? null : k === T.slab ? [[0, 0, 0, 1, .5, 1]] : k === T.slope ? SLOPEB[r] : k === T.mast || k === T.rail ? [[.3, 0, .3, .7, 1, .7]] : k === T.helm ? [[.3, 0, .3, .7, 1, .7]] : B[k].gun ? [[.15, 0, .1, .85, .7, .9]] : FULLB;

/* ---------- flotation ---------- */
// The sea is flood-filled into the hull from outside, level by level. Whatever it cannot reach keeps the ship up.
const HL = 13, Q = new Int32Array(N);
function floodAt(t, k, wet) {
  wet.fill(0); let n = 0; const push = i => { if (!wet[i] && !(t[i] && B[t[i]].tight)) { wet[i] = 1; Q[n++] = i } }, A = W * L;
  for (let y = 0; y < k; y++) { for (let x = 0; x < W; x++) { push(ix(x, y, 0)); push(ix(x, y, L - 1)) } for (let z = 0; z < L; z++) { push(ix(0, y, z)); push(ix(W - 1, y, z)) } }
  for (let z = 0; z < L; z++) for (let x = 0; x < W; x++) push(ix(x, 0, z));
  for (let h = 0; h < n; h++) { const i = Q[h], y = i / A | 0, j = i % A, x = j % W, z = j / W | 0; if (x) push(i - 1); if (x < W - 1) push(i + 1); if (z) push(i - W); if (z < L - 1) push(i + W); if (y) push(i - A); if (y < k - 1) push(i + A) }
  let D = 0; for (let i = 0; i < k * A; i++) if (!wet[i]) D++; return D;
}
// enclosed air below level k: what a breach takes away
const airAt = (t, k) => { const w = new Uint8Array(N); floodAt(t, k, w); let n = 0; for (let i = 0; i < k * W * L; i++) if (!w[i] && !(t[i] && B[t[i]].tight)) n++; return n };
const clamp_ = (a, b, c) => Math.max(b, Math.min(c, a));
function hydro(t) {
  let barrels = 0, fee = 0, mass = 0, mx = 0, mz = 0, my = 0, n = 0, sails = 0, eng = 0, crates = 0, helm = -1, guns = [], len0 = L, len1 = 0, w0 = W, w1 = 0, cost = 0, hull = 0; const poles = new Map();
  for (let i = 0; i < N; i++) { const k = t[i]; if (!k) continue; const b = B[k], y = i / (W * L) | 0, j = i % (W * L), x = j % W, z = j / W | 0; n++; mass += b.m; mx += b.m * x; mz += b.m * z; my += b.m * y; fee += b.fee || 0; cost += b.cost || 0; if (b.tight) hull++; if (k === T.sail) sails++; if (k === T.mast) poles.set(j, (poles.get(j) || 0) + 1); if (k === T.engine) eng++; if (k === T.crate) crates++; if (k === T.barrel) barrels++; if (k === T.helm) helm = i; if (b.gun) guns.push(i); if (b.tight && y < 6) { len0 = Math.min(len0, z); len1 = Math.max(len1, z); w0 = Math.min(w0, x); w1 = Math.max(w1, x) } }
  const wet = new Uint8Array(N), D = [0]; let draft = -1, rim = HL, lv = 0;
  for (let k = 1; k <= HL; k++) { D[k] = floodAt(t, k, wet); if (draft < 0 && D[k] >= mass && mass > 0) { draft = k - 1 + (mass - D[k - 1]) / Math.max(.01, D[k] - D[k - 1]); if (D[k] === D[k - 1]) draft = k - 1; lv = k } if (draft >= 0 && D[k] < D[k - 1]) { rim = k - 1; break } }
  const floats = draft >= 0, col = new Uint8Array(W * L * 4); let bx = 0, bz = 0, bn = 0;
  if (floats) {
    const top = Math.min(rim, lv + 2); floodAt(t, top, wet);
    for (let y = 0; y < top; y++) for (let z = 0; z < L; z++) for (let x = 0; x < W; x++) if (!wet[ix(x, y, z)]) { const j = (z * W + x) * 4; if (!col[j + 1]) col[j] = y; col[j + 1] = y + 1; if (y < lv) { bx += x; bz += z; bn++ } }
    // open-topped hulls stay dry up to the rim even when a swell rolls by
    for (let z = 0; z < L; z++) for (let x = 0; x < W; x++) { const j = (z * W + x) * 4; if (col[j + 1] >= top && top === rim) col[j + 1] = rim + 1 }
  }
  const len = Math.max(1, len1 - len0 + 1), wid = Math.max(1, w1 - w0 + 1), dr = floats ? draft : 3;
  // Sail only pulls as hard as the masts can carry, and engines crowd each other out. Masts side by side count as one
  const up_ = []; for (const [j, c] of [...poles].sort((a, b) => b[1] - a[1])) if (c > 2 && !up_.some(q => Math.abs(q[0] % W - j % W) < 2 && Math.abs((q[0] / W | 0) - (j / W | 0)) < 2)) up_.push([j, c]); const carry = up_.reduce((a, q) => a + Math.min(24, q[1]) * 14, 0), push = (Math.min(sails, carry) + Math.max(0, sails - carry) * .25) * .5, steam = (eng <= 4 ? eng : 4 + 8 * (1 - Math.exp((4 - eng) / 14))) * 8, pull = Math.max(push, steam - 32) + Math.min(32, steam) + .35 * Math.min(push, Math.max(0, steam - 32));
  const front = wid * Math.max(.6, dr) * .55 + mass * .022 * Math.pow(Math.max(900, mass) / 900, .8) + len * .05, top = Math.min(19, 2 + 5.2 * Math.sqrt(pull / front));
  return { n, fee: Math.round(fee), masts: up_.length, carry, push, steam, mass, cost, hull, sails, eng, crates, barrels, helm, guns, floats, draft, rim, free: floats ? rim - draft : 0, col, len, wid, front,
    top: sails + eng ? top : 1, turn: .62 * Math.pow(13 / Math.max(7, len), .7) * Math.pow(170 / Math.max(90, mass), .2) * Math.pow(900 / Math.max(900, mass), .35), pick: clamp_(Math.pow(420 / Math.max(90, mass), .35), .55, 1.25), hold: 3 + crates * 2,
    lx: n && bn ? mx / mass - bx / bn : 0, lz: n && bn ? mz / mass - bz / bn : 0 };
}

/* ---------- starter ships ---------- */
const blank = () => ({ t: new Uint8Array(N), r: new Uint8Array(N), c: new Uint8Array(N) });
const put = (d, x, y, z, t, r = 0, c = 0) => { if (inB(x, y, z)) { const i = ix(x, y, z); d.t[i] = t; d.r[i] = r; d.c[i] = c } };
const SKULL = ['.###.', '#.#.#', '#####', '.#.#.'];
function makeShip(o) {
  const d = blank(), { len, half, deck, hullC = 0, trimC = 1, wallC = 5, sailC = 3, deckC = 2, castle = 0, masts = [], guns = [], low = [], skull, iron, gun = T.cannon, crates = 1 } = o;
  const z0 = (L - len) >> 1, top = deck + 1;
  const hw = (y, z) => { const t = (z - z0) / (len - 1), drop = Math.max(0, deck - y), bowEnd = 1 - drop * .035; if (z < z0 || t > bowEnd + .001) return -1; let h = half; const s = bowEnd - .36; if (t > s) h = half * Math.sqrt(Math.max(0, 1 - ((t - s) / (bowEnd - s + .03)) ** 2)); if (t < .1) h -= .6; if (y === 0) h -= 1; return Math.max(0, Math.round(h)) };
  const ins = (x, y, z) => y >= 0 && Math.abs(x - CX) <= hw(Math.min(y, deck), z);
  for (let y = 0; y <= top; y++) for (let z = 0; z < L; z++) for (let x = 0; x < W; x++) {
    if (!ins(x, y, z)) continue; const edge = !ins(x - 1, y, z) || !ins(x + 1, y, z) || !ins(x, y, z - 1) || !ins(x, y, z + 1) || (y < top && !ins(x, y - 1, z));
    if (y === deck) put(d, x, y, z, T.plank, 0, edge ? trimC : deckC); else if (edge) put(d, x, y, z, iron && y >= 1 && y <= deck ? T.iron : T.plank, 0, y === top ? wallC : y === 0 ? trimC : hullC);
  }
  if (low.length) for (let z = 0; z < L; z++) for (let x = 0; x < W; x++) if (ins(x, deck - 3, z) && !d.t[ix(x, deck - 3, z)]) put(d, x, deck - 3, z, T.plank, 0, 1);
  const gunAt = (z, y) => { for (const s of [-1, 1]) { const h = hw(Math.min(y, deck), z); put(d, CX + s * h, y, z, 0); put(d, CX + s * (h - 1), y, z, gun, s > 0 ? 1 : 3) } };
  guns.forEach(z => gunAt(z0 + z, top)); low.forEach(z => gunAt(z0 + z, deck - 2));
  let hy = deck + 1, hz = z0 + 2;
  if (castle) {
    const cy = deck + 3;
    for (let z = z0; z < z0 + castle; z++) for (let x = 0; x < W; x++) {
      if (!ins(x, deck, z)) continue; const side = !ins(x - 1, deck, z) || !ins(x + 1, deck, z), back = z === z0, front = z === z0 + castle - 1;
      for (let y = deck + 1; y < cy; y++) if (side || back || front) { if (d.t[ix(x, y, z)] === T.cannon) continue; const win = (back && Math.abs(x - CX) % 2 === 1 && y === deck + 2) || (side && !back && z % 2 && y === deck + 2); put(d, x, y, z, win ? T.glass : T.plank, 0, wallC) }
      put(d, x, cy, z, T.plank, 0, side || back || front ? trimC : deckC);
      if (side || back) put(d, x, cy + 1, z, T.rail, 0, trimC);
    }
    for (let y = deck + 1; y < deck + 3; y++) put(d, CX, y, z0 + castle - 1, 0);
    for (let y = deck + 1; y <= cy; y++) { put(d, CX + 2, y, z0 + castle, T.ladder, 2, 2) }
    hy = cy + 1; hz = z0 + Math.max(2, castle - 2); put(d, CX - 2, cy + 1, z0 + 1, T.lantern); put(d, CX + 2, cy + 1, z0 + 1, T.lantern);
    put(d, CX - 1, deck + 1, z0 + 1, T.lantern);
  } else { put(d, CX + 1, top + 1, z0, T.lantern) }
  put(d, CX, hy, hz, T.helm, 0, 1);
  masts.forEach(([mz, w, lo, hi, w2], mi) => {
    const z = z0 + mz, peak = deck + hi + 2; for (let y = 1; y <= peak && y < H - 1; y++) put(d, CX, y, z, T.mast, 0, 1);
    const main = mi === (masts.length > 1 ? 1 : 0); let sy0 = deck + lo, sy1 = deck + hi;
    for (let y = sy0; y <= sy1 && y < H - 1; y++) { const ww = w2 && y > sy0 + (sy1 - sy0 + 1) * .55 ? w2 : w; for (let x = CX - ww; x <= CX + ww; x++) { let c = sailC; if (o.stripe && (Math.abs(x - CX) + 1 >> 1) % 2) c = o.stripe; if (skull && main) { const a = SKULL[sy1 - 1 - y], g = a && a[x - CX + 2]; if (g === '#') c = 3 } put(d, x, y, z + 1, T.sail, 0, c) } }
    put(d, CX, Math.min(H - 1, peak + 1), z, T.flag, 0, skull ? 4 : wallC);
  });
  const hz2 = z0 + castle + 3; put(d, CX - 1, deck, hz2, 0); for (let y = 1; y <= deck; y++) { if (d.t[ix(CX - 1, y, hz2)] !== T.ladder) put(d, CX - 1, y, hz2, T.ladder, 2, 2) }
  for (let i = 0; i < crates; i++) { const y = low.length ? deck - 2 : 1, z = hz2 + 2 + (i >> 1), x = CX + (i % 2 ? 1 : -1); if (!d.t[ix(x, y, z)]) put(d, x, y, z, T.crate) }
  const bz = z0 + len; put(d, CX, deck + 1, bz - 1, T.log, 0, trimC); put(d, CX, deck + 1, bz, T.figure, 0, o.figC ?? 7);
  return d;
}
function catamaran() {
  const d = blank(), z0 = 4, len = 25;
  for (const s of [-1, 1]) for (let z = 0; z < len; z++) for (let y = 0; y < 4; y++) for (let a = 4; a <= 6; a++) { const tip = z > len - 3 && (a !== 5 || y < z - len + 3); if (tip) continue; const shell = a !== 5 || y === 0 || y === 3 || z === 0 || z >= len - 3 || z === 12; if (shell) put(d, CX + s * a, y, z0 + z, T.plank, 0, y === 0 ? 10 : y === 3 ? 3 : 9) }
  for (let z = 3; z < 20; z++) for (let x = 3; x <= 9; x++) put(d, x, 3, z0 + z, T.plank, 0, 2);
  for (let z = 4; z < 10; z++) for (let x = 4; x <= 8; x++) { const e = x === 4 || x === 8 || z === 4 || z === 9; if (e && !(z === 9 && x === CX)) for (const y of [4, 5]) put(d, x, y, z0 + z, y === 5 && (x + z) % 2 ? T.glass : T.plank, 0, 3); put(d, x, 6, z0 + z, T.plank, 0, 9) }
  put(d, CX + 1, 4, z0 + 10, T.ladder, 2, 2); put(d, CX + 1, 5, z0 + 10, T.ladder, 2, 2); put(d, CX + 1, 6, z0 + 10, T.ladder, 2, 2); put(d, CX, 7, z0 + 7, T.helm, 0, 1);
  for (const x of [4, 8]) put(d, x, 7, z0 + 4, T.lantern); for (const z of [2, 6, 13, 18]) for (const s of [-1, 1]) put(d, CX + s * 6, 4, z0 + z, T.cannon, s > 0 ? 1 : 3);
  for (let y = 4; y < 18; y++) put(d, CX, y, z0 + 12, T.mast, 0, 3); for (let y = 8; y < 17; y++) { const w = Math.max(1, Math.round((17.5 - y) * .7)); for (let x = -w; x <= w; x++) put(d, CX + x, y, z0 + 13, T.sail, 0, (y >> 1) % 2 ? 9 : 3) } put(d, CX, 18, z0 + 12, T.flag, 0, 9);
  for (const x of [4, 8]) put(d, x, 4, z0 + 17, T.crate); return d
}
function leviathan() {
  const d = makeShip({ len: 32, half: 6, deck: 5, hullC: 4, trimC: 7, wallC: 11, deckC: 2, sailC: 4, castle: 9, masts: [[13, 6, 4, 12, 5], [23, 5, 4, 11, 4]], guns: [5, 12, 16, 20, 24], gun: T.long, skull: 1, figC: 11, crates: 6 });
  for (let i = 0; i < N; i++) { const y = i / (W * L) | 0; if (d.t[i] !== T.plank) continue; if (y === 3 && d.c[i] === 4) d.t[i] = T.iron; else if (y === 5 && d.c[i] === 7) d.t[i] = T.gold }
  for (const x of [-1, 1]) put(d, CX + x * 2, 1, 8, T.engine), put(d, CX + x * 2, 1, 5, T.engine); return d
}
const PRESETS = {
  Cutter: () => makeShip({ len: 17, half: 3, deck: 3, hullC: 0, wallC: 9, masts: [[9, 3, 3, 8, 2]], guns: [5, 10], figC: 7, stripe: 9, crates: 1 }),
  Brigantine: () => makeShip({ len: 23, half: 4, deck: 3, hullC: 1, trimC: 2, wallC: 5, castle: 6, masts: [[10, 4, 4, 11, 3], [17, 3, 4, 9, 2]], guns: [8, 12, 15], figC: 7, stripe: 5, crates: 3 }),
  'Rubber duck': () => {
    const d = blank(), e = (cx, cy, cz, a, b, c2, f) => { for (let y = 0; y < H; y++) for (let z = 0; z < L; z++) for (let x = 0; x < W; x++) { const q = (x - cx) ** 2 / a / a + (y - cy) ** 2 / b / b + (z - cz) ** 2 / c2 / c2; if (q <= 1) f(x, y, z, q) } };
    const inside = (x, y, z) => (x - 6) ** 2 / 33 + (y - 3.4) ** 2 / 16 + (z - 15) ** 2 / 78 <= 1;
    for (let y = 0; y < 8; y++) for (let z = 0; z < L; z++) for (let x = 0; x < W; x++) if (inside(x, y, z) && y <= 6) { const sh = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(n => !inside(x + n[0], y + n[1], z + n[2])); if (y === 4 || sh && y <= 5) put(d, x, y, z, T.plank, 0, 7); if (y === 4 && !sh) put(d, x, y, z, T.plank, 0, 2); if (y > 5) put(d, x, y, z, 0) }
    e(6, 9, 20, 3.6, 3.6, 3.6, (x, y, z, q) => { if (q > .5) put(d, x, y, z, T.cork), put(d, x, y, z, T.plank, 0, 7) });
    for (let x = 4; x <= 8; x++) for (let z = 23; z <= 25; z++) put(d, x, 8, z, T.plank, 0, 6);
    for (const x of [4, 8]) put(d, x, 10, 23, T.plank, 0, 4);
    for (const z of [10, 14]) for (const s of [-1, 1]) { let h = 5; while (h > 1 && !d.t[ix(6 + s * h, 5, z)]) h--; put(d, 6 + s * h, 5, z, 0); put(d, 6 + s * (h - 1), 5, z, T.cannon, s > 0 ? 1 : 3) }
    put(d, 6, 5, 9, T.helm, 0, 1); put(d, 6, 1, 14, T.engine); put(d, 5, 1, 12, T.crate); for (const x of [5, 6, 7]) put(d, x, 6, 6, T.plank, 0, 7), put(d, x, 7, 5, T.plank, 0, 7); put(d, 6, 12, 20, T.flag, 0, 5); put(d, 6, 13, 20, T.flag, 0, 5); return d
  },
  'Bare keel': () => { const d = blank(); for (let z = 8; z < 24; z++) for (let x = 4; x <= 8; x++) { put(d, x, 0, z, T.plank, 0, 1); if (x === 4 || x === 8 || z === 8 || z === 23) put(d, x, 1, z, T.plank) } put(d, 6, 1, 10, T.helm, 0, 1); return d }
};
// Ready-made ships sold in port. The price covers every gun and plate aboard.
const SHOP = [
  { n: 'Longship', price: 900, d: 'Low and fast, with three guns a side.', f: () => makeShip({ len: 25, half: 3, deck: 2, hullC: 1, trimC: 0, wallC: 6, sailC: 3, stripe: 5, deckC: 0, masts: [[12, 5, 3, 11, 5]], guns: [6, 10, 16], figC: 5, crates: 2 }) },
  { n: 'Junk', price: 1700, d: 'Three masts make her the fastest of the lot.', f: () => makeShip({ len: 27, half: 4, deck: 3, hullC: 5, trimC: 4, wallC: 7, deckC: 0, sailC: 6, castle: 7, masts: [[10, 4, 4, 10, 4], [17, 4, 3, 11, 4], [23, 2, 3, 8, 2]], guns: [8, 12, 15, 19], figC: 8, crates: 4 }) },
  { n: 'Catamaran', price: 2600, d: 'Four sealed sections, so one leak won’t sink you.', f: catamaran },
  { n: 'Galleon', price: 4200, d: 'Two gun decks, seven guns a side.', f: () => makeShip({ len: 31, half: 5, deck: 6, hullC: 1, trimC: 7, wallC: 10, castle: 8, masts: [[12, 5, 3, 10, 4], [21, 4, 3, 9, 3]], guns: [11, 16, 20], low: [8, 12, 16, 20], figC: 3, stripe: 10, crates: 4 }) },
  { n: 'Ironclad', price: 7500, d: 'Iron sides and steam power. Ignores the wind.', f: () => { const d = makeShip({ len: 23, half: 4, deck: 4, hullC: 13, trimC: 4, wallC: 13, deckC: 13, iron: 1, guns: [5, 9, 13], masts: [], figC: 5, crates: 2 }); for (const x of [-1, 1]) put(d, CX + x, 1, 9, T.engine, 0), put(d, CX + x, 1, 12, T.engine, 0); return d } },
  { n: 'Leviathan', price: 14000, d: 'Long guns, iron belt, engines and gold trim.', f: leviathan },
  { n: 'Merchantman', price: 6500, d: 'A deep-bellied trader with twenty cargo crates, but only two guns a side. Other captains can see when she’s loaded.', f: () => makeShip({ len: 31, half: 5, deck: 4, hullC: 3, trimC: 5, wallC: 0, deckC: 0, sailC: 0, castle: 7, masts: [[9, 5, 3, 11, 4], [20, 5, 3, 11, 4]], guns: [13, 19], figC: 5, crates: 20 }) }];
// Give every nth gun aboard a different kind
const regun = (d, k, n, o = 0) => { let q = o; for (let i = 0; i < N; i++) if (d.t[i] === T.cannon || d.t[i] === T.long) if ((q++ >> 1) % n === 0) d.t[i] = k };
// Georgian men-of-war: black sides, a yellow band along every gun deck with black ports, coppered below the water, white sails and a gilded stern
function royal(o, g) {
  const d = makeShip({ hullC: 4, trimC: 4, wallC: 7, sailC: 3, deckC: 2, figC: 5, crates: 2, ...o }), { deck, castle = 0, len } = o, z0 = (L - len) >> 1, A = W * L, low = o.low ? deck - 2 : -9, gunZ = new Set(o.guns.map(z => z0 + z)), solid = i => i >= 0 && d.t[i] === T.plank;
  for (let i = 0; i < N; i++) { if (d.t[i] !== T.plank) continue; const y = i / A | 0, z = (i % A) / W | 0, x = i % A % W, out = x === 0 || x === W - 1 || !d.t[i - 1] || !d.t[i + 1] || !d.t[i - W] || !d.t[i + W]; if (!out) continue;
    if (y < 2) { d.t[i] = T.copper; d.c[i] = 0 } else if (y === low || y === deck + 1) d.c[i] = 7; else if (deck > 7 && y === deck - 4) d.c[i] = (z - z0) % 3 === 1 ? 4 : 7; else if (y > deck + 1 && castle && z < z0 + castle + 1) d.c[i] = y === deck + 3 ? 4 : y === deck + 2 ? 7 : 4; else if (y <= deck) d.c[i] = 4 }
  if (castle) for (let y = Math.max(3, deck - 1); y <= deck + 2; y++) for (let x = 1; x < W - 1; x++) { const i = ix(x, y, z0); if (!solid(i) && d.t[i] !== T.glass) continue; const r = y - deck; if (r === -1 || r === 1) { if (Math.abs(x - CX) % 2) { d.t[i] = T.glass; d.c[i] = 0 } else d.t[i] = T.gold } else if (Math.abs(x - CX) >= (o.half - 1)) d.t[i] = T.gold }
  put(d, CX, deck + (castle ? 5 : 3), z0, T.mast, 0, 1); put(d, CX, deck + (castle ? 4 : 2), z0, T.mast, 0, 1); put(d, CX, deck + (castle ? 6 : 4), z0, T.flag, 0, 3); for (let q = 1; q < 4; q++) put(d, CX, deck + 1 + Math.min(2, q), z0 + len - 1 + q, T.log, 0, 1);
  if (g.chain) regun(d, T.chain, g.chain); if (g.long) regun(d, T.long, g.long, 1); if (g.carro) regun(d, T.carro, g.carro, 2); return d
}
const FOES = {
  trader: () => makeShip({ len: 23, half: 4, deck: 3, hullC: 2, trimC: 8, wallC: 3, sailC: 3, stripe: 8, masts: [[8, 4, 3, 10, 3], [16, 3, 3, 8, 2]], guns: [], figC: 8, crates: 4 }),
  raider: () => makeShip({ len: 17, half: 3, deck: 3, hullC: 4, trimC: 1, wallC: 4, sailC: 5, masts: [[9, 3, 3, 8, 2]], guns: [5, 10], figC: 5, skull: 1 }),
  marauder: () => makeShip({ len: 23, half: 4, deck: 3, hullC: 4, trimC: 5, wallC: 4, sailC: 4, castle: 6, masts: [[10, 4, 4, 10, 3], [17, 3, 4, 9, 3]], guns: [8, 12, 15], figC: 5, skull: 1 }),
  hunter: () => { const d = makeShip({ len: 29, half: 4, deck: 5, hullC: 10, trimC: 7, wallC: 3, sailC: 3, stripe: 10, deckC: 0, castle: 8, masts: [[11, 5, 3, 10, 4], [20, 4, 3, 9, 3]], guns: [9, 13, 17, 21], low: [11, 15, 19], figC: 7 }); regun(d, T.chain, 4); return d },
  cutter: () => royal({ len: 21, half: 3, deck: 4, masts: [[11, 4, 3, 11, 3]], guns: [5, 8, 11, 14] }, { [T.cannon]: 1 }),
  frigate: () => royal({ len: 30, half: 4, deck: 6, castle: 8, masts: [[4, 2, 4, 9, 2], [13, 4, 3, 12, 4], [21, 4, 3, 11, 3]], guns: [9, 12, 15, 18, 21], low: [8, 11, 14, 17, 20] }, { chain: 4 }),
  liner: () => royal({ len: 32, half: 5, deck: 6, castle: 9, masts: [[4, 3, 4, 10, 2], [14, 5, 3, 13, 4], [24, 4, 3, 12, 3]], guns: [10, 13, 16, 19, 22, 25], low: [9, 12, 15, 18, 21, 24] }, { long: 5, carro: 2 }),
  flagship: () => royal({ len: 33, half: 6, deck: 8, castle: 10, masts: [[4, 3, 4, 10, 3], [13, 6, 3, 13, 5], [22, 5, 3, 12, 4]], guns: [10, 13, 16, 19, 22, 25, 28], low: [9, 12, 15, 18, 21, 24, 27] }, { long: 7, carro: 6 }),
  warlord: () => { const d = makeShip({ len: 32, half: 5, deck: 6, hullC: 4, trimC: 5, wallC: 5, deckC: 1, sailC: 4, stripe: 5, castle: 9, masts: [[4, 3, 4, 9, 2], [14, 5, 3, 12, 4], [24, 4, 3, 11, 3]], guns: [10, 13, 16, 19, 22, 25], low: [9, 12, 15, 18, 21], figC: 3, skull: 1 }); regun(d, T.carro, 3); regun(d, T.mortar, 5, 2); return d },
  iron: () => { const d = SHOP[4].f(); regun(d, T.carro, 2); return d },
  bounty: () => { const d = makeShip({ len: 30, half: 5, deck: 5, hullC: 11, trimC: 8, wallC: 11, sailC: 11, stripe: 8, deckC: 0, castle: 8, masts: [[10, 5, 3, 11, 4], [20, 4, 3, 10, 3]], guns: [9, 12, 15, 18, 21, 24], low: [11, 14, 17, 20], figC: 8 }); regun(d, T.long, 5); regun(d, T.chain, 3); return d },
  dread: () => { const d = makeShip({ len: 31, half: 5, deck: 6, hullC: 4, trimC: 11, wallC: 11, sailC: 11, castle: 8, masts: [[12, 5, 3, 10, 4], [21, 4, 3, 9, 4]], guns: [11, 16, 20], low: [8, 12, 16, 20], figC: 11, skull: 1 }); regun(d, T.mortar, 4); return d }
};

/* ---------- ship codes ---------- */
function encode(d) {
  const a = []; let i = 0; while (i < N) { const t = d.t[i], r = d.r[i], c = d.c[i]; let n = 1; while (i + n < N && n < 255 && d.t[i + n] === t && (!t || d.r[i + n] === r && d.c[i + n] === c)) n++; a.push(n, t); if (t) a.push(r << 4 | c); i += n }
  return 'BW1.' + btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function decode(s) {
  try {
    s = String(s).trim(); if (!s.startsWith('BW1.')) return null; const a = atob(s.slice(4).replace(/-/g, '+').replace(/_/g, '/')), d = blank(); let i = 0, p = 0;
    while (p < a.length) { const n = a.charCodeAt(p++), t = a.charCodeAt(p++); let q = 0; if (t) q = a.charCodeAt(p++); if (!n || t >= B.length || i + n > N) return null; if (t) for (let k = 0; k < n; k++) { d.t[i + k] = t; d.r[i + k] = q >> 4 & 3; d.c[i + k] = Math.min(13, q & 15) } i += n } return i === N || i === OLD_N ? d : null
  } catch (e) { return null }
}
if (typeof module !== 'undefined') module.exports = { hydro, SHOP, PRESETS, FOES, encode, decode, B, T, N, W, H, L, ix };
