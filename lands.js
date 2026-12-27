'use strict';
/* Blockwake lands: Port Sovereign, seat of the Crown of Valemont, on the mainland past the northern edge of the sea,
   and Blackwater Rookery, the Brethren's haven hidden in a fog bank among the south-eastern reefs.
   Both are islands in the usual sense (a height grid you can sail into, run aground on and walk across),
   with their buildings, lamps, people and notices added on top. */
const Lands = (() => {
  const K = {}, MAIN = 14, ROOK = 15;
  /* extra ground kinds: t/tc the top tile and colour, s/sc the sides, s1/sc1 the top band of the sides */
  Object.assign(LANDK, {
    23: { t: 10, tc: [.62, .86, .5], s: 16, sc: [.95, .94, .88], s1: 13, sc1: [.8, .95, .7], map: [236, 234, 222], band: 1 }, /* chalk cliffs */
    24: { t: 16, tc: [.62, .6, .58], s: 16, sc: [.96, .9, .8], map: [230, 220, 200] }, /* plaster houses */
    25: { t: 12, tc: [.84, .82, .78], s: 12, sc: [.78, .76, .72], map: [196, 192, 184] }, /* cobbles and quays */
    26: { t: 12, tc: [.9, .88, .83], s: 12, sc: [.93, .91, .86], map: [226, 222, 210], band: 1 }, /* castle stone */
    27: { t: 12, tc: [.3, .3, .33], s: 12, sc: [.26, .26, .29], map: [70, 70, 78] }, /* basalt */
    28: { t: 11, tc: [.34, .32, .32], s: 11, sc: [.3, .28, .28], map: [86, 82, 82] }, /* black sand */
    29: { t: 16, tc: [.3, .4, .66], s: 12, sc: [.78, .76, .72], map: [80, 100, 168] }, /* royal paving */
    30: { t: 10, tc: [.45, .72, .4], s: 13, sc: [.42, .66, .36], map: [90, 150, 80] }, /* hedges */
    31: { t: 0, tc: [.5, .42, .34], s: 0, sc: [.42, .34, .27], map: [120, 98, 76] } /* tarred planks */
  });
  const A = genIsland(MAIN, 0, 1330, 215, 'crown'), B = genIsland(ROOK, 760, -1010, 255, 'rookery');
  A.name = 'Port Sovereign'; A.seen = true; B.name = 'Blackwater Rookery';
  for (let i = trees.length - 1; i >= 0; i--) if (trees[i].I === A || trees[i].I === B) trees.splice(i, 1);

  /* ---------- painting the height grid, in metres from the island's centre ---------- */
  const idx = (I, px, pz) => { const i = Math.floor(px / CELL + I.n / 2), j = Math.floor(pz / CELL + I.n / 2); return i < 0 || j < 0 || i >= I.n || j >= I.n ? -1 : j * I.n + i };
  const hAt = (I, px, pz) => { const q = idx(I, px, pz); return q < 0 ? -9 : I.h[q] };
  const rect = (I, x0, z0, x1, z1, h, k, max) => { const n = I.n; for (let j = Math.max(0, Math.floor(z0 / CELL + n / 2)); j < Math.min(n, Math.ceil(z1 / CELL + n / 2)); j++) for (let i = Math.max(0, Math.floor(x0 / CELL + n / 2)); i < Math.min(n, Math.ceil(x1 / CELL + n / 2)); i++) { const q = j * n + i; I.h[q] = max ? Math.max(I.h[q], h) : h; if (k != null) I.k[q] = k } };
  const disc = (I, cx, cz, r, h, k, max) => { const n = I.n; for (let j = Math.max(0, Math.floor((cz - r) / CELL + n / 2)); j < Math.min(n, Math.ceil((cz + r) / CELL + n / 2)); j++) for (let i = Math.max(0, Math.floor((cx - r) / CELL + n / 2)); i < Math.min(n, Math.ceil((cx + r) / CELL + n / 2)); i++) { const px = (i + .5 - n / 2) * CELL, pz = (j + .5 - n / 2) * CELL; if (Math.hypot(px - cx, pz - cz) > r) continue; const q = j * n + i; I.h[q] = max ? Math.max(I.h[q], h) : h; if (k != null) I.k[q] = k } };
  const each = (I, f) => { const n = I.n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) f((i + .5 - n / 2) * CELL, (j + .5 - n / 2) * CELL, j * n + i) };
  /* steps up a terrace edge: one cell per step, so you can walk them */
  const stair = (I, x0, x1, edge, h0, h1) => { for (let s = 1; s < h1 - h0; s++) rect(I, x0, edge - (h1 - h0 - s) * CELL, x1, edge - (h1 - h0 - s - 1) * CELL, h0 + s, 25) };
  /* stone steps down into the water, so a swimmer can climb out */
  const wet = (I, x0, z0, x1, z1, h) => { for (let s = 0; s < h; s++) rect(I, x0, z0 + s * CELL, x1, z0 + (s + 1) * CELL, s, 25) };

  /* ===================== PORT SOVEREIGN ===================== */
  const coast = u => -150 + 6 * Math.sin(u * .045) + 4 * vn(u * .03, 9.1);
  const BEACH = [-128, -78], TERR = [[-84, -62, 3], [-62, -40, 7], [-40, -22, 11]], HILL = 15;
  each(A, (u, v, q) => {
    const R = Math.hypot(u, v), c = coast(u); let h = -8, k = 11;
    if (v > c && R < 212) { const t = v - c; h = 12 + Math.min(5, t * .05) + 4 * vn(u * .03, v * .03); if (v > 60) h += (v - 60) * .3 + 12 * vn(u * .018 + 7, v * .018); if (R > 190) h = Math.min(h, 4 + (212 - R) * 1.2);
      k = h > 46 ? 14 : 10; if (u > BEACH[0] && u < BEACH[1]) { const e = Math.min(u - BEACH[0], BEACH[1] - u) / 25; h = Math.min(h, t * .35 + 1 + e * 6); if (t < 16) k = 11 } }
    A.h[q] = Math.round(clamp(h, -8, 72)); A.k[q] = k
  });
  each(A, (u, v, q) => { if (A.k[q] === 10 && A.h[q] > 8 && [[CELL, 0], [-CELL, 0], [0, CELL], [0, -CELL], [CELL * 2, 0], [-CELL * 2, 0], [0, -CELL * 2]].some(([a, b]) => hAt(A, u + a, v + b) < 0)) A.k[q] = 23 });
  /* the town cut into the hill in three terraces, with the castle on top */
  rect(A, -92, -84, 92, 60, HILL, 10); for (const [z0, z1, h] of TERR) rect(A, -92, z0, 92, z1, h, 25);
  for (const [z0, z1, h] of TERR) { rect(A, -95, z0, -92, z1, h + 4, 26); rect(A, 92, z0, 95, z1, h + 4, 26) }
  /* the harbour: a deep basin, quays all round, two wooden piers, and two moles with a tower fort on each tip */
  rect(A, -46, -210, 46, -92, -8, 11); rect(A, -92, -92, 92, -84, 3, 25); rect(A, -52, -150, -46, -92, 3, 25); rect(A, 46, -150, 52, -92, 3, 25);
  for (const x of [-22, 18]) { rect(A, x, -132, x + 4, -92, 2, 0); wet(A, x, -136.5, x + 4, -132, 2) } wet(A, -8, -95, 8, -92, 2); rect(A, -8, -92, 8, -90.5, 2, 25);
  rect(A, -54, -200, -46, -150, 4, 26); rect(A, 46, -200, 54, -150, 4, 26); rect(A, -54, -206, -13, -198, 4, 26); rect(A, 13, -206, 54, -198, 4, 26);
  disc(A, -17, -202, 6, 28, 26); disc(A, 17, -202, 6, 28, 26);
  /* the Royal Dockyard: a dry dock east of the town with a warship on the stocks */
  rect(A, 56, -116, 100, -84, 3, 25); rect(A, 62, -112, 94, -88, -2, 25); rect(A, 52, -112, 56, -88, -8, 11);
  /* houses along each terrace, leaving the grand stair and two side stairs clear */
  const HOUSES = []; for (const [z0, z1, h] of TERR) { for (let x = -88; x < 86; x += 10) { if (Math.abs(x + 4) < 9 || Math.abs(x + 4 - 60) < 6 || Math.abs(x + 4 + 60) < 6) continue; const hh = h + 5 + Math.round(vn(x * .3, z0) * 2.5); rect(A, x, z1 - 9, x + 8.5, z1, hh, 24); HOUSES.push([x, z1 - 9, x + 8.5, z1, h, hh]) } }
  for (const [z0, z1, h] of TERR) for (const x of [-4, -64, 56]) stair(A, x, x + 8, z1, h, h + 4);
  stair(A, -4, 4, -22, 11, HILL);
  /* the plaza on the middle terrace, with the Queen's statue and a fountain */
  rect(A, -18, -62, 18, -48, 7, 29); disc(A, 0, -55, 4, 8, 26); disc(A, 0, -55, 1.6, 10, 26);
  /* market stalls on the quay */
  const STALLS = [-80, -66, 26, 40, 54].map(x => [x, -88]);
  /* the castle: curtain walls, corner towers, a gatehouse, the keep and its great tower */
  const CW = [-38, -12, 38, 40]; rect(A, -60, -22, 60, 60, HILL, 10); rect(A, CW[0], CW[1], CW[2], CW[3], HILL, 25);
  rect(A, CW[0], CW[1], CW[2], CW[1] + 3, HILL + 10, 26); rect(A, CW[0], CW[3] - 3, CW[2], CW[3], HILL + 10, 26); rect(A, CW[0], CW[1], CW[0] + 3, CW[3], HILL + 10, 26); rect(A, CW[2] - 3, CW[1], CW[2], CW[3], HILL + 10, 26);
  rect(A, -4, CW[1], 4, CW[1] + 3, HILL, 25); for (const [x, z] of [[CW[0], CW[1]], [CW[2], CW[1]], [CW[0], CW[3]], [CW[2], CW[3]]]) disc(A, x, z, 5, HILL + 15, 26); for (const x of [-7.5, 7.5]) disc(A, x, CW[1] + 1, 3.5, HILL + 14, 26);
  rect(A, -14, 8, 14, 30, HILL + 21, 26); disc(A, 0, 19, 6, HILL + 31, 26); rect(A, -30, -9, 30, 5, HILL, 30, false); rect(A, -26, -6, -6, 2, HILL, 25); rect(A, 6, -6, 26, 2, HILL, 25); rect(A, -4, -9, 4, 8, HILL, 29);
  /* eight estates on the hill either side of the castle: walled gardens, a gate on the south side, a stone manor at the back */
  const EST = []; for (const [x0, x1] of [[-94, -72], [-70, -48], [48, 70], [72, 94]]) for (const [z0, z1] of [[-18, 12], [18, 48]]) EST.push({ x0, x1, z0, z1 });
  EST.sort((a, b) => a.x0 - b.x0 || a.z0 - b.z0); for (const e of EST) { const cx = (e.x0 + e.x1) / 2; rect(A, e.x0, e.z0, e.x1, e.z1, HILL, 10); for (const [a0, b0, a1, b1] of [[e.x0, e.z0, cx - 2, e.z0 + 1], [cx + 2, e.z0, e.x1, e.z0 + 1], [e.x0, e.z0, e.x0 + 1, e.z1], [e.x1 - 1, e.z0, e.x1, e.z1], [e.x0, e.z1 - 1, e.x1, e.z1]]) rect(A, a0, b0, a1, b1, HILL + 1, 30); rect(A, cx - 1.5, e.z0, cx + 1.5, e.z1 - 14, HILL, 25); rect(A, e.x0 + 3, e.z1 - 14, e.x1 - 3, e.z1 - 2, HILL + 9, 26); e.door = [A.x + cx, A.z + e.z1 - 14.7]; e.sign = [A.x + cx + 2.6, A.z + e.z0 + 1.6]; e.cx = cx }

  /* the lighthouse on the western headland, and guard towers along the cliffs */
  const LH = [-166, coast(-166) + 10]; disc(A, LH[0], LH[1], 4.2, Math.round(hAt(A, LH[0], LH[1] + 6) + 26), 21);
  const TOWERS = [-112, 112, 168].map(u => [u, coast(u) + 7]).filter(([u, v]) => hAt(A, u, v) > 5); for (const [u, v] of TOWERS) disc(A, u, v, 3.6, hAt(A, u, v) + 12, 26);
  /* trees in the hills and the castle gardens */
  each(A, (u, v, q) => { const k = A.k[q], h = A.h[q]; if ((k === 10 || k === 14) && h > 6 && vn(u * .7 + 3, v * .7) > (v > 60 ? .9 : .94) && !(Math.abs(u) < 95 && v < 50 && v > -92)) trees.push({ x: A.x + u, y: h, z: A.z + v, s: .9 + vn(u, v) * .7, r: u * v, pine: k === 14, gone: 0, I: A }) });
  for (const [x, z] of [[-30, 10], [-30, 26], [30, 10], [30, 26], [-26, 34], [26, 34]]) trees.push({ x: A.x + x, y: HILL, z: A.z + z, s: 1.1, r: x * z, pine: 0, gone: 0, I: A });

  /* ===================== BLACKWATER ROOKERY ===================== */
  each(B, (u, v, q) => { B.h[q] = -8; B.k[q] = 11 });
  const isle = (cx, cz, r, top, seed) => each(B, (u, v, q) => { const d = Math.hypot(u - cx, v - cz) / r; if (d > 1.15) return; const a = vn(u * .08 + seed, v * .08) * .6 + vn(u * .2, v * .2 + seed) * .4, e = 1 - d * (1.1 - a * .45); if (e <= 0) return; const h = Math.round(e < .18 ? e * 8 : 1.5 + (e - .18) * top * (.6 + a)); if (h > B.h[q]) { B.h[q] = h; B.k[q] = h <= 1 ? 28 : h > top * .55 ? 27 : a > .55 ? 10 : 27 } });
  isle(0, 8, 50, 17, 1); isle(-78, -96, 24, 30, 2); isle(84, -88, 19, 9, 3); isle(-16, -118, 11, 5, 5);
  /* the reefs: a ring of rocks, some just under the water, with one winding channel in from the south */
  const C0 = Math.atan2(-B.x, -B.z), chan = r => C0 + .3 * Math.sin(r * .05); /* the way in faces the open sea */
  const dA = (a, r) => Math.abs(((a - chan(r) + Math.PI * 3) % TAU) - Math.PI);
  /* scattered rocks over a wide band, some awash */ for (let t = 0; t < 380; t++) { const a = vn(t * .37, 1.3) * TAU * 4 % TAU, r = 138 + vn(t * .21, 8.7) * 105; if (dA(a, r) < .2) continue; const x = Math.sin(a) * r, z = Math.cos(a) * r, s = 1.5 + vn(t, 2) * 3, h = vn(t * 1.7, 5) < .5 ? -1 : Math.round(vn(t * 2.3, 7) * 4); disc(B, x, z, s, h, 27, true) }
  /* sea stacks: tall black pillars standing out of the water, to steer round on the way in */ for (let t = 0; t < 46; t++) { const a = vn(t * 1.91, 3.7) * TAU * 3 % TAU, r = 118 + vn(t * .77, 4.1) * 124; if (dA(a, r) < .3) continue; const x = Math.sin(a) * r, z = Math.cos(a) * r, s = 3 + vn(t, 9) * 4, h = Math.round(14 + vn(t * 3.1, 2) * 22); disc(B, x, z, s, h, 27, true); disc(B, x + s * .5, z - s * .3, s * .7, Math.round(h * 1.12), 27, true); disc(B, x, z, s + 2.2, 1, 27, true) }
  /* a few stacks either side of the channel mouth, like gateposts */ for (const [r, s] of [[150, .36], [196, -.38], [228, .4], [126, -.36]]) { const a = chan(r) + s, x = Math.sin(a) * r, z = Math.cos(a) * r; disc(B, x, z, 4.5, 26 + (r % 7), 27, true); disc(B, x, z, 6.5, 1, 27, true) }
  /* the shanty: boardwalks on stilts, rope bridges, shacks, and the tavern in a wrecked galleon */
  const WALKS = [[-34, -22, 30, -16], [24, -30, 30, -16], [-40, -30, -34, -16], [-46, -30, -40, -26], [30, -24, 46, -20], [-8, -40, -4, -22], [4, -46, 8, -30]];
  for (const [x0, z0, x1, z1] of WALKS) rect(B, x0, z0, x1, z1, 2, 31, true); rect(B, -58, -30, -46, -28.5, 2, 31, true); rect(B, 30, -32, 46, -30.5, 2, 31, true);
  wet(B, -8, -44.5, -4, -40, 2); wet(B, 4, -50.5, 8, -46, 2); wet(B, -2, -20, 2, -16, 0);
  const SHACKS = []; for (const [x, z, w, d] of [[-32, -26, 6, 4], [-24, -26, 5, 4], [-16, -26, 6, 4], [10, -26, 6, 4], [18, -26, 5, 4], [34, -28, 5, 4], [-44, -29, 4, 3], [-6, -14, 7, 5], [12, -10, 6, 5], [-22, -6, 6, 6], [30, 1, 6, 5], [-12, 8, 6, 6]]) { const g = Math.max(2, hAt(B, x + w / 2, z + d / 2)), hh = Math.round(g + 3 + vn(x, z) * 2); rect(B, x, z, x + w, z + d, hh, vn(z, x) > .55 ? 1 : 31); SHACKS.push([x, z, x + w, z + d, g, hh]) }
  const WRECK = [22, 22]; rect(B, WRECK[0] - 4, WRECK[1] - 12, WRECK[0] + 4, WRECK[1] + 12, Math.max(9, hAt(B, WRECK[0], WRECK[1]) + 7), 1); rect(B, WRECK[0] - 1.5, WRECK[1] - 14, WRECK[0] + 1.5, WRECK[1] - 12, hAt(B, WRECK[0], WRECK[1] - 13) + 1, 31);
  /* eight hideouts on stilts round the lagoon, each with a berth on the outside */
  /* each hideout has its own style; the grander ones stand on bigger platforms and cost more */
  const HSTY = { shack: { n: 'Stilt shack', pw: 4.5, hw: 2.5, hh: 7, k: 1, price: 300000 }, lookout: { n: 'Lookout tower', pw: 5, hw: 2.5, hh: 7, k: 1, price: 400000 }, hull: { n: 'Hull house', pw: 6, hw: 3.2, hh: 7, k: 31, price: 450000 }, warehouse: { n: 'Smugglers’ warehouse', pw: 6.5, hw: 3.6, hh: 8, k: 1, price: 550000 }, fort: { n: 'Skull fort', pw: 7, hw: 3.6, hh: 8, k: 27, price: 800000 } };
  K.HSTY = HSTY;
  const HID = [[.35, 'shack'], [.7, 'lookout'], [1.05, 'shack'], [1.4, 'hull'], [1.75, 'shack'], [2.1, 'warehouse'], [-1.3, 'shack'], [-1.65, 'fort']].map(([a, sty]) => { const S_ = HSTY[sty], r = 92, cx = Math.sin(a) * r, cz = Math.cos(a) * r, ox = Math.sin(a), oz = Math.cos(a), pw = S_.pw, hw = S_.hw; rect(B, cx - pw, cz - pw, cx + pw, cz + pw, 3, 31); const sx = cx + ox * 1.8, sz = cz + oz * 1.8; rect(B, sx - hw, sz - hw, sx + hw, sz + hw, S_.hh, S_.k); const dx = cx - ox * (pw - .9), dz = cz - oz * (pw - .9); /* wooden steps from the water up to the platform, on the side facing the berth */ for (let s = 1; s < 3; s++) { const d = pw + (3 - s) * CELL + .7, px = cx + ox * d, pz = cz + oz * d; rect(B, px - 1.6, pz - 1.6, px + 1.6, pz + 1.6, s, 31, true) } return { a, sty, pw, hw, hh: S_.hh, price: S_.price, sn: S_.n, cx, cz, ox, oz, sx, sz, door: [B.x + sx - ox * (hw + .4), B.z + sz - oz * (hw + .4)], sign: [B.x + dx + oz * 2, B.z + dz - ox * 2] } });
  /* the Rookery quay: a long pier out from the beach, where ships tie up, bow to the channel */ rect(B, -26, 52, -19, 104, 2, 31); rect(B, -30, 98, -15, 104, 2, 31); for (let z = 56; z < 104; z += 8) rect(B, -26.5, z, -25.5, z + 1, 3, 1); wet(B, -36, 52, -27, 110, 0);
  K.RQ = { x: B.x - 26 - 1, z: B.z + 86, px: B.x - 24.5, pz: B.z + 86 };
  for (const I of [A, B]) treeMesh(I);
  seaU.isl.value[MAIN].set(A.x, A.z - 60, 150); seaU.isl.value[ROOK].set(B.x, B.z, 110);

  /* ===================== what sits on top: roofs, lamps, flags, people ===================== */
  const W = (I, u, v) => [I.x + u, I.z + v], NAVY = [.14, .2, .44], GOLDC = [.92, .74, .3], ROOFS = [[.72, .3, .2], [.64, .26, .18], [.36, .4, .5], [.76, .36, .22]];
  let built = false, gA = null, gB = null; const spin = [], folk = [], fires = [], lamps = [];
  function roof(b, x0, z0, x1, z1, y, col, along) { const n = 5, dz = (along ? x1 - x0 : z1 - z0) / 2 / n; for (let i = 0; i < n; i++) along ? box(b, x0 - .3 + i * dz, y + i * .55, z0 - .3, x1 + .3 - i * dz, y + (i + 1) * .55, z1 + .3, 16, col.map(c => c * (1 - i * .03))) : box(b, x0 - .3, y + i * .55, z0 - .3 + i * dz, x1 + .3, y + (i + 1) * .55, z1 + .3 - i * dz, 16, col.map(c => c * (1 - i * .03))) }
  function crenels(b, x0, z0, x1, z1, y, col) { for (let x = x0; x < x1 - .5; x += 1.6) for (const z of [z0, z1 - .6]) box(b, x, y, z, x + .8, y + .9, z + .6, 12, col); for (let z = z0; z < z1 - .5; z += 1.6) for (const x of [x0, x1 - .6]) box(b, x, y, z, x + .6, y + .9, z + .8, 12, col) }
  function ringCren(b, cx, cz, r, y, col) { for (let a = 0; a < TAU; a += TAU / Math.max(8, Math.round(r * 2.2))) { const x = cx + Math.sin(a) * (r - .4), z = cz + Math.cos(a) * (r - .4); box(b, x - .35, y, z - .35, x + .35, y + .9, z + .35, 12, col) } }
  function cone(b, cx, cz, r, y, hgt, col) { for (let i = 0; i < 8; i++) { const k = 1 - i / 8, rr_ = r * k; box(b, cx - rr_, y + i * hgt / 8, cz - rr_, cx + rr_, y + (i + 1) * hgt / 8, cz + rr_, 16, col.map(c => c * (.9 + i * .02))) } }
  function flag(b, x, y, z, col, h = 5) { box(b, x - .08, y, z - .08, x + .08, y + h, z + .08, 1, [.3, .22, .15]); box(b, x + .08, y + h - 1.6, z - .04, x + 2.6, y + h - .2, z + .04, 16, col); box(b, x + .08, y + h - 1.05, z - .05, x + 2.6, y + h - .75, z + .05, 16, GOLDC) }

  function buildMain() { const b = bucket(), q = bucket(), X = A.x, Z = A.z;
    for (const [x0, z0, x1, z1, h, hh] of HOUSES) { const col = ROOFS[Math.abs(Math.round(x0 * 7 + z0)) % ROOFS.length]; roof(b, X + x0, Z + z0, X + x1, Z + z1, hh, col, false); box(b, X + x0 - .1, hh - .25, Z + z0 - .1, X + x1 + .1, hh, Z + z1 + .1, 16, [.55, .38, .25]);
      for (let x = x0 + .8; x < x1 - 1; x += 2.6) for (let y = h + 1.6; y < hh - 1.2; y += 2.2) { const lit = vn(x * 1.3, y + z0) > .45; box(lit ? q : b, X + x, y, Z + z0 - .08, X + x + 1, y + 1.2, Z + z0, 16, lit ? [1, .78, .45] : [.25, .32, .4]); box(b, X + x - .15, y - .15, Z + z0 - .12, X + x + 1.15, y, Z + z0, 16, [.9, .88, .82]) }
      box(b, X + (x0 + x1) / 2 - .6, h, Z + z0 - .1, X + (x0 + x1) / 2 + .6, h + 2.1, Z + z0, 16, [.35, .22, .14]); box(b, X + (x0 + x1) / 2 - .2, hh + 1.6, Z + (z0 + z1) / 2 + 1, X + (x0 + x1) / 2 + .6, hh + 3.4, Z + (z0 + z1) / 2 + 1.8, 12, [.6, .56, .52]) }
    /* the castle */
    const cw = [.9, .88, .83]; crenels(b, X + CW[0], Z + CW[1], X + CW[2], Z + CW[3], HILL + 10, cw); for (const [x, z] of [[CW[0], CW[1]], [CW[2], CW[1]], [CW[0], CW[3]], [CW[2], CW[3]]]) { ringCren(b, X + x, Z + z, 5, HILL + 15, cw); cone(b, X + x, Z + z, 5.4, HILL + 15.9, 9, NAVY); flag(b, X + x, HILL + 24.8, Z + z, NAVY, 4) }
    for (const x of [-7.5, 7.5]) { ringCren(b, X + x, Z + CW[1] + 1, 3.5, HILL + 14, cw); cone(b, X + x, Z + CW[1] + 1, 3.9, HILL + 14.8, 6, NAVY) } for (let x = -3.6; x <= 3.6; x += .9) box(b, X + x - .07, HILL + 5.2, Z + CW[1] - .1, X + x + .07, HILL + 6.6, Z + CW[1] + .1, 16, [.2, .2, .22]); box(b, X - 4, HILL + 5.2, Z + CW[1] - .12, X + 4, HILL + 5.35, Z + CW[1] + .12, 16, [.2, .2, .22]); /* the portcullis is raised */ box(b, X - 4.6, HILL + 6.5, Z + CW[1] - .2, X + 4.6, HILL + 7.3, Z + CW[1] + .2, 12, cw);
    crenels(b, X - 14, Z + 8, X + 14, Z + 30, HILL + 21, cw); ringCren(b, X, Z + 19, 6, HILL + 31, cw); cone(b, X, Z + 19, 6.6, HILL + 31.9, 13, NAVY); flag(b, X, HILL + 44.5, Z + 19, NAVY, 7);
    for (let y = HILL + 4; y < HILL + 30; y += 4) for (const [x, z] of [[-10, 7.9], [-3, 7.9], [3, 7.9], [10, 7.9]]) if (y < HILL + 20 || Math.abs(x) < 5) box(q, X + x - .5, y, Z + z - .1, X + x + .5, y + 1.8, Z + z, 16, [1, .8, .5]);
    for (const x of [-24, -12, 12, 24]) { box(b, X + x - .9, HILL + 4, Z + CW[1] - .2, X + x + .9, HILL + 9.5, Z + CW[1] - .05, 16, NAVY); box(b, X + x - .2, HILL + 4, Z + CW[1] - .25, X + x + .2, HILL + 9.5, Z + CW[1] - .1, 16, GOLDC) }
    /* the plaza: the Queen on her plinth, and the fountain basin */
    box(b, X - .6, 10, Z - 55.6, X + .6, 12.6, Z - 54.4, 12, [.86, .87, .9]); box(b, X - .95, 10.9, Z - 55.35, X + .95, 12.2, Z - 54.65, 12, [.86, .87, .9]); box(b, X - .45, 12.6, Z - 55.45, X + .45, 13.5, Z - 54.55, 12, [.9, .9, .92]); box(b, X - .5, 10, Z - 55.7, X + .5, 10.9, Z - 54.3, 16, NAVY); box(q, X - .5, 13.5, Z - 55.5, X + .5, 13.8, Z - 54.5, 16, GOLDC); for (let a = 0; a < 5; a++) box(q, X - .45 + a * .2, 13.8, Z - 55.1, X - .35 + a * .2, 14.15, Z - 54.9, 16, GOLDC);
    box(q, X - 3.4, 7.85, Z - 58.4, X + 3.4, 7.95, Z - 51.6, 16, [.4, .7, .9]);
    /* stalls, lamps along the quay, the dockyard warship and its crane */
    for (const [x, z] of STALLS) { box(b, X + x, 3, Z + z, X + x + 5, 4.1, Z + z + 2.4, 0, [.6, .42, .26]); for (const dx of [0, 4.7]) box(b, X + x + dx, 3, Z + z, X + x + dx + .3, 5.6, Z + z + .3, 1, [.4, .28, .18]); for (let i = 0; i < 5; i++) box(b, X + x - .2 + i, 5.6, Z + z - .3, X + x + .8 + i, 5.9, Z + z + 2.7, 16, i % 2 ? [.95, .92, .85] : NAVY) }
    for (let x = -88; x <= 88; x += 11) { box(b, X + x - .1, 3, Z - 85, X + x + .1, 6.2, Z - 84.8, 1, [.2, .2, .22]); box(q, X + x - .3, 6.2, Z - 85.2, X + x + .3, 6.8, Z - 84.6, 16, [1, .85, .5]); lamps.push([X + x, 6.5, Z - 84.9]) }
    for (let z = -110; z <= -90; z += 2.2) { const w = 5 * Math.sin((z + 110) / 20 * Math.PI) + 1; box(b, X + 78 - w, -1.6, Z + z, X + 78 + w, -1, Z + z + .5, 1, [.45, .3, .18]); box(b, X + 78 - w - .1, -1, Z + z, X + 78 - w + .3, 3 + w * .3, Z + z + .5, 1, [.5, .34, .2]); box(b, X + 78 + w - .3, -1, Z + z, X + 78 + w + .1, 3 + w * .3, Z + z + .5, 1, [.5, .34, .2]) }
    box(b, X + 77.6, -1.6, Z - 111, X + 78.4, -1, Z - 89, 1, [.4, .26, .15]); box(b, X + 96, 3, Z - 100, X + 97, 22, Z - 99, 1, [.35, .25, .16]); box(b, X + 78, 21, Z - 100, X + 97, 22, Z - 99, 1, [.35, .25, .16]); box(b, X + 79, 12, Z - 99.7, X + 79.2, 21, Z - 99.5, 16, [.2, .2, .2]);
    /* the moles: lamps, crenels and the gate fort tops (the Royal Harbour chain hangs between them later) */
    for (const s of [-1, 1]) { ringCren(b, X + s * 17, Z - 202, 6, 28, cw); cone(b, X + s * 17, Z - 202, 6.3, 28.9, 7, NAVY); flag(b, X + s * 17, 35.6, Z - 202, NAVY, 4); for (let z = -196; z <= -152; z += 11) { box(b, X + s * 50 - .1, 4, Z + z, X + s * 50 + .1, 7, Z + z + .2, 1, [.2, .2, .22]); box(q, X + s * 50 - .3, 7, Z + z - .2, X + s * 50 + .3, 7.6, Z + z + .4, 16, [1, .85, .5]) } }
    for (const [u, v] of TOWERS) { const h = hAt(A, u, v); ringCren(b, X + u, Z + v, 3.6, h, cw); flag(b, X + u, h, Z + v, NAVY, 5); box(q, X + u - .5, h - 4, Z + v - 3.7, X + u + .5, h - 2.6, Z + v - 3.55, 16, [1, .8, .5]) }
    /* the lighthouse lamp */
    const lt = hAt(A, LH[0], LH[1]); box(b, X + LH[0] - 3, lt, Z + LH[1] - 3, X + LH[0] + 3, lt + .4, Z + LH[1] + 3, 12, [.25, .25, .28]); box(q, X + LH[0] - 1.8, lt + .4, Z + LH[1] - 1.8, X + LH[0] + 1.8, lt + 3, Z + LH[1] + 1.8, 16, [1, .92, .6]); cone(b, X + LH[0], Z + LH[1], 2.6, lt + 3, 3, [.72, .16, .14]);
    const m = new THREE.Mesh(geo(b), M.solid); m.castShadow = m.receiveShadow = true; gA.add(m, new THREE.Mesh(geo(q), M.glow));
    const beam = new THREE.Group(), bm = new THREE.MeshBasicMaterial({ color: 0xfff1c4, transparent: true, opacity: .14, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }); for (const s of [1, -1]) { const c = new THREE.Mesh(new THREE.ConeGeometry(9, 140, 20, 1, true), bm); c.rotation.z = s * Math.PI / 2; c.position.x = -s * 70; beam.add(c) } beam.position.set(X + LH[0], lt + 1.7, Z + LH[1]); gA.add(beam); spin.push([beam, .35, bm]);
    /* guards at the gate and the quay, and townsfolk on the terraces */
    const guard = (u, v, h, yaw) => { const f = person({ coat: NAVY, vest: GOLDC, hat: [.1, .1, .14] }); f.position.set(X + u, h, Z + v); f.rotation.y = yaw; gA.add(f); folk.push({ m: f, k: 'still', t: Math.random() * 9 }) };
    for (const x of [-5.5, 5.5]) guard(x, CW[1] - 1.5, HILL, Math.PI); for (const x of [-12, 12]) guard(x, -89, 3, Math.PI); guard(-50, -152, 4, Math.PI / 2); guard(50, -152, 4, -Math.PI / 2);
    const COATS = [[.55, .3, .3], [.3, .45, .35], [.6, .55, .4], [.35, .35, .5], [.7, .65, .55]]; for (let i = 0; i < 9; i++) { const [z0, z1, h] = TERR[i % 3], f = person({ coat: COATS[i % 5], vest: [.9, .88, .8], hat: i % 3 ? [.3, .2, .15] : null }); const z = z1 - 12 + (i % 2) * 2; f.position.set(X - 70 + i * 16, h, Z + z); gA.add(f); folk.push({ m: f, k: 'walk', y: h, z: Z + z, x0: X - 85, x1: X + 85, x: X - 70 + i * 16, d: i % 2 ? 1 : -1, t: Math.random() * 9 }) }
  }

  function buildRook() { const b = bucket(), q = bucket(), X = B.x, Z = B.z, TAR = [.36, .3, .25], RAG = [[.55, .2, .18], [.3, .3, .32], [.6, .5, .3], [.25, .35, .3]];
    /* stilts under every boardwalk */
    for (const [x0, z0, x1, z1] of WALKS) for (let x = x0; x <= x1; x += 3) for (const z of [z0, z1]) box(b, X + x - .2, -6, Z + z - .2, X + x + .2, 2, Z + z + .2, 1, [.24, .2, .16]);
    /* lopsided shacks with patched sail roofs */
    for (const [x0, z0, x1, z1, g, hh] of SHACKS) { const lean = (vn(x0, z0) - .5) * .9, col = RAG[Math.abs(Math.round(x0 + z0)) % 4]; for (let i = 0; i < 4; i++) box(b, X + x0 - .4 + lean * i, hh + i * .45, Z + z0 - .5 + i * .4, X + x1 + .4 + lean * i, hh + (i + 1) * .45, Z + z1 + .5 - i * .4, 16, col.map(c => c * (1 - i * .05))); const lit = vn(x1, z1) > .35; box(lit ? q : b, X + (x0 + x1) / 2 - .5, g + 1.4, Z + z0 - .08, X + (x0 + x1) / 2 + .5, g + 2.4, Z + z0, 16, lit ? [1, .6, .3] : [.1, .1, .1]); box(b, X + x0 + .5, g, Z + z0 - .1, X + x0 + 1.6, g + 2.2, Z + z0, 16, [.18, .12, .08]) }
    /* the Drowned Rat: a galleon run aground and turned into a tavern */
    const wy = Math.max(9, hAt(B, WRECK[0], WRECK[1])); for (let z = -12; z <= 12; z += 1.5) { const k = Math.cos(z / 13 * Math.PI / 2), w = 4.6 * k + 1; box(b, X + WRECK[0] - w, wy - 7, Z + WRECK[1] + z, X + WRECK[0] - w + .5, wy + .5, Z + WRECK[1] + z + 1.5, 1, [.32, .22, .14]); box(b, X + WRECK[0] + w - .5, wy - 7, Z + WRECK[1] + z, X + WRECK[0] + w, wy + .5, Z + WRECK[1] + z + 1.5, 1, [.32, .22, .14]) }
    box(b, X + WRECK[0] - .3, wy, Z + WRECK[1] + 2, X + WRECK[0] + .3, wy + 14, Z + WRECK[1] + 2.6, 1, [.3, .22, .14]); for (let i = 0; i < 3; i++) box(b, X + WRECK[0] + .3, wy + 6 + i * 2.4, Z + WRECK[1] + 2.1, X + WRECK[0] + 3.5 - i * .6, wy + 8 + i * 2.4, Z + WRECK[1] + 2.5, 16, [.5, .46, .4]); flag(b, X + WRECK[0], wy + 14, Z + WRECK[1] + 2.3, [.08, .08, .08], 2.5);
    for (let z = -9; z <= 9; z += 3.5) box(q, X + WRECK[0] - 5.2, wy - 3, Z + WRECK[1] + z, X + WRECK[0] - 5, wy - 2, Z + WRECK[1] + z + 1, 16, [1, .55, .25]);
    /* Skull Rock: two black caves and a grin in the cliff */
    const sx = X - 58, sz = Z - 42 - 13, sy = 12; for (const d of [-4, 4]) box(b, sx + d - 2.2, sy, sz - .5, sx + d + 2.2, sy + 3.5, sz + 1.5, 16, [.05, .05, .06]); box(b, sx - .8, sy - 3.5, sz - .5, sx + .8, sy - 1, sz + 1.5, 16, [.05, .05, .06]); for (let x = -5; x <= 4; x += 1.8) box(b, sx + x, sy - 7, sz - .5, sx + x + 1, sy - 5, sz + 1.5, 16, [.05, .05, .06]);
    /* rope bridges, lanterns on poles, gallows, hanging cages and bonfires */
    for (const [x0, z0, x1, z1] of WALKS) for (let x = x0; x < x1; x += 5) { box(b, X + x - .06, 2, Z + z0 - .06, X + x + .06, 4.2, Z + z0 + .06, 1, [.3, .22, .15]); box(q, X + x - .25, 4.2, Z + z0 - .25, X + x + .25, 4.7, Z + z0 + .25, 16, [1, .6, .25]); lamps.push([X + x, 4.4, Z + z0]) }
    box(b, X + 26, 2, Z - 31, X + 26.3, 7, Z - 30.7, 1, [.25, .2, .15]); box(b, X + 26, 7, Z - 31, X + 30, 7.3, Z - 30.7, 1, [.25, .2, .15]); box(b, X + 29.4, 4.2, Z - 31.2, X + 30.6, 6.2, Z - 30.4, 16, [.15, .15, .15]);
    for (const [x, z] of [[-12, -2], [6, 2], [-2, 14], [34, -12]]) { const g = hAt(B, x, z); box(b, X + x - 1, g, Z + z - 1, X + x + 1, g + .4, Z + z + 1, 12, [.2, .2, .2]); box(q, X + x - .6, g + .4, Z + z - .6, X + x + .6, g + 1.4, Z + z + .6, 16, [1, .5, .15]); fires.push([X + x, g + 1.2, Z + z]) }
    /* wrecks on the reefs, as a warning */
    for (const [x, z, a] of [[0, -130, .4], [-120, 40, 1.9], [110, 70, -1]]) { const c = Math.cos(a), s = Math.sin(a); for (let i = -4; i <= 4; i++) box(b, X + x + s * i * 1.6 - .5, -2, Z + z + c * i * 1.6 - .5, X + x + s * i * 1.6 + .5, -1 + Math.abs(Math.sin(i)) * 3, Z + z + c * i * 1.6 + .5, 1, [.25, .18, .12]); box(b, X + x - .2, -1, Z + z - .2, X + x + .2, 8, Z + z + .2, 1, [.28, .2, .13]) }
    /* the mess: crates and barrels everywhere, washing lines, rowboats, rag banners and a skull on the tavern's sail */
    let sd = 7; const rnd = () => (sd = (sd * 9301 + 49297) % 233280) / 233280;
    for (const [x0, z0, x1, z1] of WALKS) for (let i = 0; i < (x1 - x0) * (z1 - z0) / 28; i++) { const x = x0 + .5 + rnd() * (x1 - x0 - 1), z = z0 + .5 + rnd() * (z1 - z0 - 1), s = .45 + rnd() * .35, kind = rnd(); if (kind < .5) box(b, X + x - s, 2, Z + z - s, X + x + s, 2 + s * 2, Z + z + s, 6, [.8, .6, .4]); else if (kind < .8) box(b, X + x - s * .8, 2, Z + z - s * .8, X + x + s * .8, 2 + s * 2.3, Z + z + s * .8, 1, [.48, .3, .18]); else box(b, X + x - .5, 2, Z + z - .15, X + x + .5, 2.15, Z + z + .15, 16, [.7, .1, .1]) }
    for (let i = 0; i < SHACKS.length - 1; i++) { const a = SHACKS[i], c = SHACKS[i + 1]; if (Math.hypot(a[0] - c[0], a[1] - c[1]) > 12) continue; const y = Math.min(a[5], c[5]) - .4, x0 = a[2], x1 = c[0], z = (a[1] + c[1]) / 2 + 1; if (x1 <= x0) continue; box(b, X + x0, y, Z + z - .02, X + x1, y + .04, Z + z + .02, 16, [.7, .65, .5]); for (let x = x0 + .3; x < x1 - .5; x += .9) box(b, X + x, y - .9 - rnd() * .4, Z + z - .03, X + x + .6, y, Z + z + .03, 16, [[.9, .88, .8], [.75, .2, .18], [.3, .4, .6], [.85, .7, .3]][Math.floor(rnd() * 4)]) }
    for (const [x, z, a] of [[-14, -45, .3], [-24, -36, -.4], [14, -50, 1.2], [38, -35, .1], [-48, -20, 2]]) { const c = Math.cos(a), s = Math.sin(a); for (let i = -2; i <= 2; i++) { const w = .7 - Math.abs(i) * .15; box(b, X + x + s * i * .8 - w, -.6, Z + z + c * i * .8 - w, X + x + s * i * .8 + w, -.1, Z + z + c * i * .8 + w, 1, [.42, .3, .2]) } }
    for (const [x0, z0, x1, z1, g, hh] of SHACKS) if (rnd() < .5) { const x = (x0 + x1) / 2; box(b, X + x - .05, hh + 1.6, Z + z0 + 1, X + x + .05, hh + 4, Z + z0 + 1.1, 1, [.3, .22, .15]); box(b, X + x + .05, hh + 3, Z + z0 + 1.02, X + x + 1.4, hh + 3.8, Z + z0 + 1.08, 16, [[.08, .08, .08], [.6, .12, .1], [.85, .8, .7]][Math.floor(rnd() * 3)]) }
    for (const [x0, z0, x1, z1, g] of SHACKS) { const lit = rnd() < .7; if (lit) { box(q, X + x0 - .3, g + 2.6, Z + z0 - .35, X + x0 + .1, g + 3.1, Z + z0 + .05, 16, [1, .6, .25]); lamps.push([X + x0, g + 2.8, Z + z0]) } }
    { const y = wy + 8.4, z = Z + WRECK[1] + 2.05; box(b, X + WRECK[0] + .6, y, z - .02, X + WRECK[0] + 1.6, y + 1, z, 16, [.95, .93, .88]); for (const s of [-1, 1]) box(b, X + WRECK[0] + .5, y - .3 + (s > 0 ? 0 : 1.3), z - .02, X + WRECK[0] + 1.7, y + (s > 0 ? -.05 : 1.55), z, 16, [.95, .93, .88]); box(b, X + WRECK[0] + .8, y + .45, z - .03, X + WRECK[0] + 1, y + .7, z - .01, 16, [.1, .1, .1]); box(b, X + WRECK[0] + 1.2, y + .45, z - .03, X + WRECK[0] + 1.4, y + .7, z - .01, 16, [.1, .1, .1]) }
    const m = new THREE.Mesh(geo(b), M.solid); m.castShadow = m.receiveShadow = true; gB.add(m, new THREE.Mesh(geo(q), M.glow));
    /* the Brethren: drunks, brawlers and a fiddler */
    const pir = (u, v, k, yaw) => { const g = Math.max(2, hAt(B, u, v)), f = person({ coat: RAG[Math.floor(Math.random() * 4)], vest: [.8, .75, .6], hat: Math.random() < .6 ? [.08, .08, .08] : null, beard: Math.random() < .6 ? 1 : 0 }); f.position.set(X + u, g, Z + v); f.rotation.y = yaw; gB.add(f); const o = { m: f, k, t: Math.random() * 9, x: X + u, z: Z + v, y: g }; folk.push(o); return o };
    for (const [u, v] of [[-20, -18], [8, -18], [16, 0]]) { const a = pir(u, v, 'brawl', Math.PI / 2), c = pir(u + 1.3, v, 'brawl', -Math.PI / 2); c.t = a.t + 1.3 }
    for (const [u, v] of [[-28, -20], [6, -36], [-10, 4], [28, 12], [36, -22]]) pir(u, v, 'drunk', Math.random() * TAU); pir(-4, 16, 'fiddle', Math.PI);
  }

  /* far away: the mainland's outline in the haze, and the Rookery's fog bank */
  const hazeM = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, depthWrite: false }), far = (() => { const b = bucket(), X = A.x, Z = A.z, hill = [.5, .56, .62], stone = [.75, .78, .84];
    for (let u = -210; u < 210; u += 14) { const v = coast(u), h = 12 + 6 * vn(u * .03, 2); box(b, X + u, -2, Z + v, X + u + 14, h, Z + v + 90, 16, hill); box(b, X + u, -2, Z + 90, X + u + 14, 24 + 30 * vn(u * .02, 5), Z + 180, 16, hill.map(c => c * .9)) }
    box(b, X - 38, 0, Z - 12, X + 38, HILL + 10, Z + 40, 16, stone); box(b, X - 14, 0, Z + 8, X + 14, HILL + 21, Z + 30, 16, stone); box(b, X - 6, 0, Z + 13, X + 6, HILL + 31, Z + 25, 16, stone); box(b, X - 3, HILL + 31, Z + 16, X + 3, HILL + 44, Z + 22, 16, [.3, .36, .55]); for (const [x, z] of [[-38, -12], [38, -12], [-38, 40], [38, 40]]) box(b, X + x - 5, 0, Z + z - 5, X + x + 5, HILL + 24, Z + z + 5, 16, stone);
    const lt = hAt(A, LH[0], LH[1]); box(b, X + LH[0] - 4, 0, Z + LH[1] - 4, X + LH[0] + 4, lt + 6, Z + LH[1] + 4, 16, [.85, .85, .88]);
    const m = new THREE.Mesh(geo(b), hazeM); m.renderOrder = -1; m.frustumCulled = false; scene.add(m); return m })();
  const fogMs = [], bank = new THREE.Group(); [[220, 16, 6, .3], [212, 24, 10, .22], [204, 34, 15, .16], [194, 46, 21, .11], [184, 60, 28, .07]].forEach(([r, h, y, o], i) => { const m = new THREE.MeshBasicMaterial({ color: 0xd8dedd, fog: false, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide }); m.userData.o = o; fogMs.push(m); const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 4, h, 56, 1, true), m); c.position.set(B.x, y, B.z); c.rotation.y = i; bank.add(c) }); scene.add(bank);

  /* ---------- the story: notices you can read with E ---------- */
  const STORY = {
    queen: ['Proclamation of Queen Isolde III', ['By the grace of the tides, Isolde the Third, Queen of Valemont and Warden of the Western Sea, to every captain who passes beneath these walls:', 'The Crown keeps the peace of the sea. Pay your dues, fly honest colours, and the Royal Navy is your shield. Raise the black flag against my subjects, and it will be your end.', 'Given at Port Sovereign, in the two hundred and fourteenth year of the Admiralty.']],
    accord: ['The Free Port Accord', ['Sixty years ago the Crown and the Brethren of the Coast fought each other to ruin over the islands. Neither side could win.', 'At Harbour Rest they signed the Free Port Accord: no cannon fires in its waters, no captain is seized at its quays, and every flag may trade there.', 'The Crown kept the bank. The Brethren kept the fog. Both still watch Harbour Rest, and neither trusts the other.']],
    blackrib: ['The Fall of Blackrib Fort', ['Blackrib was the Navy’s proudest fortress until the night of the Red Tide, when the pirate lord Morwen Blackrib took it with three ships and a traitor at the gate.', 'The Crown has tried to take it back four times. Her garrison still holds it, and still comes back however often it is beaten.', 'The captain who raises the Queen’s colours over Blackrib for good will be remembered in this city for a hundred years.']],
    fleet: ['The Lost Grand Fleet', ['In the year 189 the Grand Fleet sailed into a storm off the Molars and never came back. The few who were pulled from the water spoke of arms as thick as mainmasts.', 'Since that night no navy ship follows a captain into a storm, and the Admiralty still pays well for kraken ink.']],
    admiralty: ['The Admiralty Seeks Captains', ['The Admiralty seeks captains of good character to hunt the pirates who prey upon the Queen’s trade. Letters of marque are issued at the navy office in Harbour Rest.', 'Serve well and the Crown remembers its friends: first as allies, then as commodores, and in time as lords, with land beside the castle itself.']],
    gate: ['The Royal Harbour', ['Beyond these towers lies the Royal Harbour, the Queen’s own anchorage.', 'In time a chain will be raised across this channel, and lowered only for the Lords of Valemont.']],
    wanted: ['Wanted by the Crown', null],
    articles: ['The Articles of the Brethren', ['I. Every captain is free, and answers to no crown.', 'II. Every quarrel is settled here, by whoever is left standing.', 'III. What you take is yours, for as long as you can keep it.', 'IV. The plunder board decides who sits the throne, every week, no exceptions.', 'V. No Crown man walks the Rookery and leaves with his purse.', 'Signed, in rum and ink and a little blood, by the captains of the coast.']],
    welcome: ['Welcome to the Rookery', ['No law. No lords. No refunds.', 'Mind your purse, mind your back, and never drink anything that’s still smoking.']],
    throne: ['The Pirate King’s Throne', ['The throne in the Drowned Rat stands empty, for now.', 'Soon the captain who takes the most plunder each week will sit it, take a cut of every deal struck in the Rookery, and wear the crown until somebody takes it from them.']],
    morwen: ['Morwen Blackrib', ['The Rookery was hers before it was anyone’s. She built the first stilt-hut out of the ship she stole, took Blackrib Fort from the Crown, and vanished into the fog the night the Navy came for her.', 'Some say she drowned. Some say she is still out there. All of them drink to her.']]
  };
  const BOARDS = [[A, 10, -86.5, 3, 'accord'], [A, -10, -86.5, 3, 'queen'], [A, 6, -60.5, 7, 'admiralty'], [A, -6, -60.5, 7, 'wanted'], [A, 14, -38.5, 11, 'blackrib'], [A, -14, -38.5, 11, 'fleet'], [A, -50, -196, 4, 'gate'], [B, -6, -38, 2, 'welcome'], [B, -12, -19, 2, 'articles'], [B, 16, 16, 0, 'throne'], [B, -6, 20, 0, 'morwen']].map(([I, u, v, h, k]) => ({ x: I.x + u, z: I.z + v, y: h || Math.max(2, hAt(I, u, v)), k, I }));
  function boards(g, I) { const b = bucket(); for (const o of BOARDS) if (o.I === I) { box(b, o.x - .08, o.y, o.z - .08, o.x + .08, o.y + 1.9, o.z + .08, 1, [.35, .25, .16]); box(b, o.x - .9, o.y + 1.1, o.z - .1, o.x + .9, o.y + 2.3, o.z + .05, 0, [.6, .45, .3]); box(b, o.x - .78, o.y + 1.2, o.z - .14, o.x + .78, o.y + 2.2, o.z - .08, 16, I === A ? [.96, .92, .8] : [.85, .78, .6]) } g.add(new THREE.Mesh(geo(b), M.solid)) }
  function read(k) { const [t, body] = STORY[k]; let p = body; if (k === 'wanted') { const b = Navy.bounty(), n = Navy.stars(); p = [b > 0 || n > 0 ? `One of the posters has your own face on it. ${n ? `Wanted at ${n} star${n > 1 ? 's' : ''}. ` : ''}${b > 0 ? `${b.toLocaleString()} gold to whoever brings you in.` : ''}` : 'Pirates, smugglers and debtors, their faces drawn badly and their bounties written large. Yours isn’t among them. Yet.', 'Any captain who sinks a wanted pirate may claim the Crown’s reward at the navy office in Harbour Rest.'] } $('loreT').textContent = t; $('loreB').replaceChildren(...p.map(x => el('p', '', x))); open_('loreM') }
  K.action = () => { if (pl.mode !== 'land') return null; let best = null, bd = 2.4; for (const o of BOARDS) { const d = Math.hypot(o.x - pl.p.x, o.z - pl.p.z); if (d < bd && Math.abs(o.y - pl.p.y) < 2.5) { bd = d; best = o } } return best ? { l: `Read: ${STORY[best.k][0]}`, f: () => { read(best.k); if (best.k === 'throne' && typeof King !== 'undefined') King.fill() } } : null };

  /* ---------- each frame ---------- */
  let seenA = !!save.seenSov, seenB = false, tA = 0, sndT = 3; const _c = new THREE.Color();
  K.fog = () => { const p = cam.position, d = Math.hypot(p.x - B.x, p.z - B.z), k = clamp((250 - d) / 120, 0, 1); if (k > 0) { scene.fog.near = lerp(scene.fog.near, 14, k); scene.fog.far = lerp(scene.fog.far, 120, k); _c.setRGB(.66, .7, .7); scene.fog.color.lerp(_c, k * .85); seaU.fogR.value.set(scene.fog.near, scene.fog.far) } };
  K.step = dt => { if (mode !== 'sea') return; const p = cam.position, dA = Math.hypot(p.x - A.x, p.z - (A.z - 120)), dB = Math.hypot(p.x - B.x, p.z - B.z), t = clock;
    if (!built && (dA < 650 || dB < 600)) { built = true; gA = new THREE.Group(); gB = new THREE.Group(); scene.add(gA, gB); buildMain(); buildRook(); boards(gA, A); boards(gB, B) }
    if (built) { gA.visible = dA < 700 && pl.mode !== 'room'; gB.visible = dB < 520 && pl.mode !== 'room' }
    far.visible = false; bank.visible = dB > 150 && dB < 640 && pl.mode !== 'room'; const fb = clamp((dB - 150) / 150, 0, 1) * clamp((640 - dB) / 140, 0, 1); for (const m of fogMs) m.opacity = m.userData.o * fb * 1.6;
    for (const [g, sp, m] of spin) { g.rotation.y += dt * sp; m.opacity = .04 + .22 * (1 - clamp(sun.intensity / 1.1, 0, 1)) }
    if (built && (gA.visible || gB.visible)) for (const f of folk) { const vis = Math.hypot(f.m.position.x - p.x, f.m.position.z - p.z) < 130; f.m.visible = vis; if (!vis) continue; f.t += dt; const u = f.m.userData;
      if (f.k === 'walk') { f.x += f.d * dt * 1.3; if (f.x > f.x1 || f.x < f.x0) f.d *= -1; f.m.position.x = f.x; f.m.rotation.y = f.d > 0 ? Math.PI / 2 : -Math.PI / 2; const w = Math.sin(f.t * 6); if (u.l) { u.l.rotation.x = w * .5; u.r.rotation.x = -w * .5 } }
      else if (f.k === 'brawl') { const w = Math.sin(f.t * 7); if (u.r) { u.r.rotation.x = -1.4 + w * 1.1; u.l.rotation.x = -.9 - w * .5 } f.m.position.y = f.y + Math.abs(Math.sin(f.t * 3.5)) * .12 }
      else if (f.k === 'drunk') { f.m.rotation.z = Math.sin(f.t * 1.3) * .14; f.m.rotation.y += Math.sin(f.t * .4) * dt * .5; if (u.r) u.r.rotation.x = -1.2 + Math.sin(f.t * 2) * .2 }
      else if (f.k === 'fiddle') { if (u.r) { u.r.rotation.x = -1.6 + Math.sin(f.t * 9) * .35; u.l.rotation.x = -2.1 } }
      else if (u.r) { u.r.rotation.x = Math.sin(f.t * .5) * .05 } }
    if (gB && gB.visible) { for (const [x, y, z] of fires) if (Math.random() < dt * 6) puff(x + rr(.3), y, z + rr(.3), rr(.3), 1.6 + Math.random(), rr(.3), .25 + Math.random() * .3, 1.6, Math.random() < .3 ? [1, .55, .2] : [.35, .33, .32], -.3, .5);
      if ((sndT -= dt) < 0 && dB < 200) { sndT = 2 + Math.random() * 5; const v = clamp(1 - dB / 200, 0, 1); const r_ = Math.random(); if (r_ < .25) { noise(2600, 120, .25, .35 * v); const [x, y, z] = lamps[Math.floor(Math.random() * lamps.length)] || [B.x, 5, B.z]; for (let i = 0; i < 6; i++) puff(x, y + 1.5, z, rr(1.5), 2 + Math.random() * 2, rr(1.5), .05, .5, [1, .8, .4], -.5, .25) } else if (r_ < .6) { tone(220 + Math.random() * 140, 160, .35, .12 * v, 'sawtooth'); tone(330 + Math.random() * 90, 260, .3, .08 * v, 'square') } else noise(500, 200, .6, .15 * v) } }
    if (gA && gA.visible && (sndT -= dt * .25) < 0 && dA < 320) { sndT = 30 + Math.random() * 40; for (let i = 0; i < 3; i++) setTimeout(() => tone(392, 390, 1.6, .1 * clamp(1 - dA / 320, 0, 1), 'sine'), i * 900) }
    if (!seenA && dA < 520) { seenA = save.seenSov = true; toast('Port Sovereign, seat of the Crown of Valemont. Notices on the quay tell its story. Press E beside one to read it.'); SFX.horn() }
    if (!seenB && dB < 200) { seenB = true; B.seen = true; toast('Out of the fog: Blackwater Rookery, haven of the Brethren of the Coast. Mind the reefs, and mind your purse.') }
  };
  K.at = { main: A, rook: B }; K.EST = EST; K.HID = HID; K.hAt = hAt; K.TOWERS = TOWERS;
  return K
})();
