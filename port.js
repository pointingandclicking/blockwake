'use strict';
/* Blockwake: Port Meridian, the busy commercial port beside the mainland. One captain owns it at a time; others can
   offer to buy it. Island owners buy cargo ships that run goods from their island to the port, where the cargo is
   sold to the mainland. The owner earns the berth rent and a 10% duty on every sale. Cargo at sea can be raided by
   other captains or by pirates; a navy escort, port guards, or sailing out to fight them off keeps it safe. */
const Port = (() => {
  const K = {}, PRICE = 1000000, GUARD = 400, KIND = { sloop: { n: 'Cargo sloop', v: 1600, m: 20, p: 8000, s: .8 }, brig: { n: 'Cargo brig', v: 4200, m: 35, p: 22000, s: 1 }, heavy: { n: 'Heavy trader', v: 10000, m: 60, p: 55000, s: 1.3 } };
  const WOOD = [.6, .42, .26], DARKW = [.36, .24, .15], STONE = [.72, .7, .66], ROOF = [.55, .2, .16], SAIL = [.94, .9, .8];
  const fmt = n => Math.round(n).toLocaleString(), on = () => typeof Net !== 'undefined' && Net.signed && Net.signed();
  let P = null, info = null, skew = 0, pollT = 0, busy = false, raid = null, defend = null, defT = 60, self_ = null;
  K.info = () => info;

  /* ---------- the port itself: a stone quay on piles, warehouses, cranes, berths, people ---------- */
  const spot = () => { const M_ = islands.find(I => I.name === 'Port Sovereign') || { x: 0, z: 1330, R: 215 };
    for (let k = 0; k < 120; k++) { const a = Math.PI + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .07 + .9, r = M_.R + 150 + (k > 60 ? 60 : 0), x = M_.x + Math.sin(a) * r, z = M_.z + Math.cos(a) * r;
      if (Math.hypot(x, z) < WORLD - 90 && islands.every(I => I === M_ ? Math.hypot(I.x - x, I.z - z) > I.R + 70 : Math.hypot(I.x - x, I.z - z) > I.R + 120)) return { x, z } }
    return { x: M_.x - 300, z: M_.z - 260 } };
  function build() {
    const b = bucket(), q = bucket(), o = P, B_ = (x0, y0, z0, x1, y1, z1, c, t = 0) => box(b, o.x + x0, y0, o.z + z0, o.x + x1, y1, o.z + z1, t, c), L_ = (x0, y0, z0, x1, y1, z1) => box(q, o.x + x0, y0, o.z + z0, o.x + x1, y1, o.z + z1, 16, [1, .84, .5]);
    /* the quay: stone deck on piles, timber berths out the front */
    B_(-34, 1.2, -16, 34, 2, 16, STONE, 12); for (let x = -33; x <= 33; x += 6) for (const z of [-15, 0, 15]) B_(x - .5, -6, z - .5, x + .5, 1.2, z + .5, DARKW, 1);
    for (const bx of [-24, -8, 8, 24]) { B_(bx - 2.5, 1.5, 16, bx + 2.5, 1.85, 34, WOOD, 0); for (let z = 18; z <= 34; z += 4) for (const s of [-1, 1]) B_(bx + s * 2.3 - .25, -5, z - .25, bx + s * 2.3 + .25, 2.4, z + .25, DARKW, 1) }
    /* warehouses */
    [[-26, -12, 14, 9, ROOF], [-6, -12, 16, 9, [.25, .35, .5]], [16, -12, 14, 9, ROOF]].forEach(([x, z, w, d, rc]) => { B_(x, 2, z, x + w, 8, z + d, [.86, .8, .68], 0); for (let i = 0; i < 5; i++) B_(x - .5 + i * .2, 8 + i * .7, z - .5 + i * (d / 10), x + w + .5 - i * .2, 8.7 + i * .7, z + d + .5 - i * (d / 10), rc, 16);
      B_(x + w / 2 - 2, 2, z + d, x + w / 2 + 2, 6, z + d + .15, DARKW, 1); L_(x + 1, 5.5, z + d, x + 2, 6.3, z + d + .2); L_(x + w - 2, 5.5, z + d, x + w - 1, 6.3, z + d + .2) });
    /* crates and barrels on the quay */
    for (let i = 0; i < 26; i++) { const x = -30 + (i * 37 % 60), z = 1 + (i * 13 % 12), n = 1 + i % 3; for (let k = 0; k < n; k++) B_(x, 2 + k * 1.2, z, x + 1.2, 3.2 + k * 1.2, z + 1.2, i % 4 ? [.75, .55, .32] : [.45, .3, .2], 6) }
    /* customs house and the Crown's flag */
    B_(28, 2, -3, 34, 9, 5, [.9, .88, .82], 0); B_(27.5, 9, -3.5, 34.5, 9.6, 5.5, [.3, .3, .5], 16); B_(31, 9.6, .7, 31.3, 20, 1, DARKW, 1); B_(31.3, 17.5, .8, 35, 19.6, .9, [.2, .3, .6], 16);
    const m = new THREE.Mesh(geo(b), M.solid); m.castShadow = m.receiveShadow = true; scene.add(m, new THREE.Mesh(geo(q), M.glow));
    /* cranes that swing cargo from ship to shore */
    o.cranes = [-16, 0, 16].map((x, i) => { const g = new THREE.Group(), cb = bucket(); box(cb, -.6, 0, -.6, .6, 13, .6, 1, DARKW); box(cb, -1.4, 0, -1.4, 1.4, 1, 1.4, 1, STONE); const base = new THREE.Mesh(geo(cb), M.solid); const jg = new THREE.Group(), jb = bucket(); box(jb, -.35, 0, -2, .35, .7, 11, 1, WOOD); box(jb, -.8, -1, -2.8, .8, .5, -1.6, 1, STONE); const jib = new THREE.Mesh(geo(jb), M.solid); jg.add(jib); jg.position.y = 13; const hb = bucket(); box(hb, -.9, -1.8, -.9, .9, 0, .9, 6, [.75, .55, .32]); const hook = new THREE.Mesh(geo(hb), M.solid); hook.position.set(0, -2, 9); jg.add(hook); g.add(base, jg); g.position.set(o.x + x, 2, o.z + 13); scene.add(g); return { jg, hook, ph: i * 2.1 } });
    /* ships tied up at the berths */
    o.moored = [-24, -8, 8, 24].map((x, i) => { const g = cargoMesh(['sloop', 'brig', 'heavy', 'brig'][i]); g.position.set(o.x + x + 6.5, 0, o.z + 26); g.rotation.y = 0; scene.add(g); return g });
    /* dock hands at work */
    o.men = []; for (let i = 0; i < 9; i++) { const f = person({ coat: [[.3, .36, .44], [.5, .32, .2], [.25, .4, .3]][i % 3], vest: [.8, .72, .55], ...(i % 2 ? { hat: [.4, .35, .3] } : {}) }); scene.add(f); o.men.push({ f, a: i * .7, x0: -28 + i * 7, z0: 4 + (i % 3) * 3, r: 3 + i % 4 }) }
  }
  /* a cargo ship: hull, deck house, one or two masts and crates on deck */
  const GEO = {};
  function cargoMesh(k) { const s = KIND[k].s; if (!GEO[k]) { const b = bucket(), L = 7 * s, W = 2.2 * s; box(b, -W, -1, -L, W, 1.4, L, 2, [.42, .28, .17]); box(b, -W * .8, -1.6, -L * .9, W * .8, -1, L * .9, 2, [.3, .2, .12]); for (const s_ of [-1, 1]) { box(b, s_ > 0 ? W - .2 : -W, 1.4, -L, s_ > 0 ? W : -W + .2, 1.9, L, 1, [.85, .72, .3]); box(b, -W, 1.4, s_ > 0 ? L - .2 : -L, W, 1.9, s_ > 0 ? L : -L + .2, 1, [.85, .72, .3]) } box(b, -W * .6, 1.4, -L * .9, W * .6, 3.2, -L * .45, 0, [.8, .72, .58]);
      for (let i = 0; i < (k === 'heavy' ? 8 : k === 'brig' ? 5 : 3); i++) box(b, -W * .7 + (i % 2) * W * .75, 1.4, -L * .3 + (i >> 1) * 1.6, -W * .7 + (i % 2) * W * .75 + 1.1, 2.5, -L * .3 + (i >> 1) * 1.6 + 1.1, 6, [.75, .55, .32]);
      const masts = k === 'sloop' ? [0] : [-L * .1, L * .45]; for (const z of masts) { box(b, -.18, 1.4, z - .18, .18, 13 * s, z + .18, 1, DARKW); box(b, -W * 1.25, 5.5 * s, z + .2, W * 1.25, 11 * s, z + .35, 16, SAIL) } box(b, -.1, 12 * s, masts[0] - .1, .1, 14 * s, masts[0] + .1, 1, DARKW); box(b, .1, 13 * s, masts[0], 1.8, 14 * s, masts[0] + .05, 16, [.2, .3, .6]);
      GEO[k] = geo(b) } const g = new THREE.Group(), m = new THREE.Mesh(GEO[k], M.solid); m.castShadow = true; g.add(m); return g }

  K.init = () => { if (P) return; P = spot(); build(); P.traffic = [0, 1, 2].map(i => { const g = cargoMesh(['brig', 'sloop', 'heavy'][i]); scene.add(g); return { g, ph: i / 3 } }) };
  K.where = () => P;
  K.near = (p, r = 60) => P && Math.hypot(p.x - P.x, p.z - (P.z + 18)) < r;

  /* ---------- talking to the server ---------- */
  const sNow = () => Date.now() + skew;
  async function refresh() { if (!on() || busy) return info; busy = true; try { info = await Net.call('port_info'); skew = Date.parse(info.now) - Date.now(); if (info.credits > 0) { const n = await Net.call('port_credit_take'); if (n > 0) { save.gold += n; store(); SFX.coin(); toast(`Port Meridian paid you ${fmt(n)} gold that was waiting for you.`) } info.credits = 0 } const sv = (info.ships || []).find(s => s.voyage && s.voyage.self && s.voyage.state === 'sailing'); self_ = sv ? { id: sv.voyage.id, value: sv.voyage.value, arrive_at: sv.voyage.arrive_at } : null } catch (e) { } busy = false; return info }
  K.refresh = refresh;

  /* where a cargo ship is on its run: from its island to the berths */
  const route = v => { const I = islands[v.isle] || islands[0], a = Math.atan2(P.x - I.x, P.z - I.z), sx = I.x + Math.sin(a) * (I.R + 30), sz = I.z + Math.cos(a) * (I.R + 30), ex = P.x, ez = P.z + 60; const t0 = Date.parse(v.left_at), t1 = Date.parse(v.arrive_at), f = clamp((sNow() - t0) / Math.max(1, t1 - t0), 0, 1); return { x: lerp(sx, ex, f), z: lerp(sz, ez, f), h: Math.atan2(ex - sx, ez - sz), f, left: (t1 - sNow()) / 1000 } };
  const atSea = () => info ? [...(info.sea || []), ...(info.ships || []).filter(s => s.voyage && s.voyage.state === 'sailing' && !s.voyage.self && !(info.sea || []).some(v => v.id === s.voyage.id)).map(s => ({ ...s.voyage, kind: s.kind, name: s.name, mine: true, owner: Net.name() }))] : [];
  const pool = []; const meshFor = (i, k) => { let o = pool[i]; if (!o || o.k !== k) { if (o) scene.remove(o.g); o = pool[i] = { k, g: cargoMesh(k) }; scene.add(o.g) } return o.g };

  /* ---------- each frame ---------- */
  K.step = dt => { if (!P) return; const T = clock;
    for (const c of P.cranes) { const s = Math.sin(T * .35 + c.ph); c.jg.rotation.y = s * 1.3; c.hook.position.y = -2 - (1 + Math.cos(T * .7 + c.ph)) * 4 }
    for (const g of P.moored) { g.position.y = Math.sin(T * .8 + g.position.x) * .12 - .2; g.rotation.z = Math.sin(T * .6 + g.position.x) * .015 }
    for (const m of P.men) { m.a += dt * .25; const x = P.x + m.x0 + Math.sin(m.a) * m.r, z = P.z + m.z0 + Math.cos(m.a * .7) * 2; const f = m.f; const dx = x - f.position.x, dz = z - f.position.z; f.position.set(x, 2, z); if (dx || dz) f.rotation.y = Math.atan2(dx, dz); idleP(f, T, false); const u = f.userData, w = Math.sin(T * 7 + m.x0); u.l.rotation.x = w * .5; u.r.rotation.x = -w * .5 }
    /* the Crown's own trade, always coming and going between the port and the mainland */
    const M_ = islands.find(I => I.name === 'Port Sovereign'); if (M_) for (const t of P.traffic) { const f = (T / 240 + t.ph) % 1, out = f < .5, k = out ? f * 2 : 2 - f * 2, sx = P.x + 40, sz = P.z + 70, a = Math.atan2(M_.x - sx, M_.z - sz), ex = M_.x - Math.sin(a) * (M_.R + 40), ez = M_.z - Math.cos(a) * (M_.R + 40); t.g.position.set(lerp(sx, ex, k) + (out ? 14 : -14) * Math.cos(a), Math.sin(T + t.ph * 9) * .15 - .2, lerp(sz, ez, k) - (out ? 14 : -14) * Math.sin(a)); t.g.rotation.y = out ? a : a + Math.PI }
    /* ships can't sail through the quay */
    for (const S of [me, ...foes]) { if (S.gone) continue; const hw = S.hy.wid / 2, lx = S.x - P.x, lz = S.z - P.z;
      if (Math.abs(lx) < 34 + hw && Math.abs(lz) < 16 + hw) { if (34 + hw - Math.abs(lx) < 16 + hw - Math.abs(lz)) S.x = P.x + (lx < 0 ? -1 : 1) * (34 + hw); else S.z = P.z + (lz < 0 ? -1 : 1) * (16 + hw); S.v *= .6 }
      else if (lz > 16 && lz < 34 + hw) for (const bx of [-24, -8, 8, 24]) if (Math.abs(lx - bx) < 2.5 + hw) { S.x = P.x + bx + (lx < bx ? -1 : 1) * (2.5 + hw); S.v *= .8 } }
    /* cargo runs at sea */
    if (mode === 'sea' && on()) { if ((pollT -= dt) < 0) { pollT = 40; refresh() } }
    const list = atSea(); if (raid) raid.v = list.find(v => v.id === raid.v.id) || raid.v; if (defend) defend.v = list.find(v => v.id === defend.v.id) || defend.v; let n = 0; for (const v of list) { const r = route(v); if (r.f >= 1) continue; const g = meshFor(n++, v.kind || 'brig'); g.visible = Math.hypot(r.x - here().x, r.z - here().z) < 700 && !islandAt(r.x, r.z, 6); g.position.set(r.x, Math.sin(T + v.id) * .15 - .2, r.z); g.rotation.y = r.h; v._x = r.x; v._z = r.z; v._left = r.left; v._f = r.f } for (let i = n; i < pool.length; i++) pool[i].g.visible = false;
    raidStep(dt, list); defendStep(dt); selfStep(dt) };

  /* ---------- raiding someone else's cargo ---------- */
  function raidStep(dt, list) { if (!raid) return; const v = raid.v, d = Math.hypot((v._x ?? 1e9) - me.x, (v._z ?? 1e9) - me.z);
    if (me.dead || d > 60 || (v._left ?? 0) <= 0) { raid = null; toast('The cargo ship got away.'); return }
    if (raid.esc && raid.esc.some(S => !S.gone && !S.dead)) { if ((raid.hint -= dt) < 0) { raid.hint = 20; toast('Sink her navy escort first, then board her.') } return }
    raid.t += dt; if (raid.t > 10) { const id = v.id; raid = null; Net.call('voyage_raid', { p_id: id }).then(n => { save.gold += n; store(); SFX.coin(); toast(`You took the cargo: +${fmt(n)} gold. Her owner will hear about this.`); refresh() }).catch(e => toast(e.message)) } }
  function startRaid(v) { raid = { v, t: 0, hint: 0, esc: null }; Navy.add(14); if (typeof Patrol !== 'undefined') Patrol.saw({ foe: 'trader', x: me.x, z: me.z }); SFX.horn();
    if (v.escort) { raid.esc = [0, 1].map(i => { const S = spawnFoe(i ? 'cutter' : 'frigate'); S.x = v._x + (i ? 30 : -30); S.z = v._z + 20; S.seek = 1; S.once = 1; S.angry = clock + 600; return S }); toast(`${v.owner}’s cargo ship has a navy escort. They’re coming for you!`) }
    else toast(`Boarding ${v.owner}’s ${KIND[v.kind].n.toLowerCase()}. Stay alongside for 10 seconds.`) }

  /* ---------- pirates go for one of your runs while you're at sea ---------- */
  function defendStep(dt) { if (mode !== 'sea' || !info || me.dead) return;
    if (defend) { const live = defend.foes.filter(S => !S.gone && !S.dead), v = defend.v; defend.t -= dt;
      if (!live.length) { const id = v.id; defend = null; Net.call('voyage_defend', { p_id: id, p_won: true }).then(refresh).catch(() => { }); SFX.coin(); toast('You drove the pirates off! Your cargo sails on, and the buyers will pay 10% more for it.'); return }
      if (defend.t <= 0 || (v._left ?? 1) <= 0) { const id = v.id; for (const S of live) { S.gone = true; S.g.visible = false } defend = null; Net.call('voyage_defend', { p_id: id, p_won: false }).then(refresh).catch(() => { }); toast('The pirates took your cargo. Only scraps will reach port.'); return }
      return }
    if ((defT -= dt) > 0) return; defT = 90;
    const mine = (info.ships || []).filter(s => s.voyage && s.voyage.state === 'sailing' && !s.voyage.escort && !s.voyage.defended).map(s => ({ s, v: atSea().find(q => q.id === s.voyage.id) || { ...s.voyage, kind: s.kind } })).filter(o => o.v._x != null && o.v._left > 120 && Math.hypot(o.v._x - me.x, o.v._z - me.z) < 900);
    if (!mine.length || Math.random() > .2 || Kraken.on || Navy.busy()) return; const o = mine[Math.random() * mine.length | 0];
    const foes_ = [0, 1].slice(0, o.s.kind === 'heavy' ? 2 : 1).map(i => { const S = spawnFoe('raider'); S.x = o.v._x + rr(30); S.z = o.v._z + rr(30); S.once = 1; S.angry = clock + 400; return S });
    defend = { v: o.v, foes: foes_, t: 240 }; SFX.horn(); toast(`Pirates are attacking your ${o.s.name}! Sail to her and sink them within 4 minutes, or lose the cargo. She’s on your chart.`) }

  /* ---------- sailing a cargo yourself ---------- */
  function selfStep(dt) { if (!self_) return; if (me.dead) { const id = self_.id; self_ = null; Net.call('voyage_defend', { p_id: id, p_won: false }).catch(() => { }); toast('Your cargo went down with the ship. Some of it may wash up at the port.') } }

  /* ---------- the action key ---------- */
  K.action = () => { if (!P || mode !== 'sea') return null;
    if (pl.mode === 'helm' && me.v < 5 && K.near(me, 75)) { const sv = self_ && Date.parse(self_.arrive_at) <= sNow(); return { l: self_ ? (sv ? `Sell your cargo at ${info && info.name || 'Port Meridian'}` : 'Unload your cargo (a moment more…)') : `Dock at ${info && info.name || 'Port Meridian'}`, f() { me.v = 0; me.anchor = true; if (self_ && sv) sellSelf(); else K.panel() } } }
    if (pl.mode === 'helm' && !raid && on()) { const v = atSea().find(v => !v.mine && v._x != null && Math.hypot(v._x - me.x, v._z - me.z) < 40 && v._left > 12); if (v && (v._f < .08 || v._f > .92 || haven())) return { l: 'Too close to land to raid her', f() { toast('She’s under the protection of the shore. Catch her out at sea.') } }; if (v) return { l: `Raid ${v.owner}’s ${KIND[v.kind].n.toLowerCase()} (about ${fmt(v.value / 2)} gold)`, f() { startRaid(v) } } }
    const home = save.isle && save.isle.id != null && islands[save.isle.id]; if (pl.mode === 'helm' && !self_ && home && me.v < 5 && Math.hypot(me.x - home.x, me.z - home.z) < home.R + 90 && info && (info.ships || []).some(s => !s.voyage)) return { l: 'Load cargo for Port Meridian and sail it yourself', f() { loadSelf() } };
    return null };
  async function loadSelf() { const s = (info.ships || []).filter(s => !s.voyage).sort((a, b) => KIND[b.kind].v - KIND[a.kind].v)[0]; if (!s) return; const rent = info.owner ? info.rent : 0; if (purse() < rent) { toast(`You need ${fmt(rent)} gold for the berth rent.`); return }
    try { const r = await Net.call('voyage_start', { p_ship: s.id, p_isle: save.isle.id, p_self: true, p_escort: false }); save.gold -= r.rent; store(); self_ = { id: r.id, value: r.value, arrive_at: r.arrive_at }; wp = { x: P.x, z: P.z + 55 }; SFX.coin(); toast(`Loaded ${s.name}’s cargo into your hold. Port Meridian is marked on your chart: sail there and dock to sell it for double pay, about ${fmt(r.value * 2 * (info.owner ? .9 : 1))} gold.`); refresh() } catch (e) { toast(e.message) } }
  async function sellSelf() { const id = self_.id; try { const r = await Net.call('voyage_collect', { p_id: id }); self_ = null; save.gold += r.paid; store(); SFX.coin(); toast(r.raided ? `Only scraps were left: +${fmt(r.paid)} gold.` : `Sold your cargo for ${fmt(r.paid)} gold${r.duty ? ` after ${fmt(r.duty)} port duty` : ''}.`); refresh() } catch (e) { toast(e.message) } }

  /* ---------- the panel at the port ---------- */
  K.panel = async () => { const L = $('homeL'), say = t => { $('homeMsg').textContent = t }; $('homeT').textContent = 'Port Meridian'; $('homeG').textContent = `${fmt(save.gold)} gold`; L.replaceChildren(); open_('homeM');
    if (!Net.on || !on()) { say('Port Meridian is run by the captains themselves, so it needs the online version. Sign in under Crews and ranks.'); return } say('Checking the harbour master’s books…'); await refresh(); if (!info) { say('Couldn’t reach the harbour master. Try again in a moment.'); return } draw(); };
  function draw() { const L = $('homeL'), rows = [], say = t => { $('homeMsg').textContent = t }, i = info, row = (t, s, btn, f, off, go) => { const d = el('div', 'up'), a = el('div'); a.append(el('b', '', t), el('small', '', s)); d.append(a); for (const [bt, bf, bo, bg] of Array.isArray(btn) ? btn : [[btn, f, off, go]]) { if (!bt) continue; const b = el('button', bg ? 'go' : '', bt); b.disabled = !!bo; b.onclick = bf; d.append(b) } rows.push(d) }, h = t => rows.push(el('h3', '', t));
    const act = (fn, args, ok) => async () => { try { const r = await Net.call(fn, args); if (ok) ok(r); store(); await refresh(); draw() } catch (e) { say(e.message) } };
    const num = (id, v, mn, mx) => { const x = el('input'); x.type = 'number'; x.id = id; x.min = mn; x.max = mx; x.value = v; x.style.width = '9em'; return x };
    $('homeT').textContent = i.name; $('homeG').textContent = `${fmt(save.gold)} gold`; const g_ = i.guards_until && Date.parse(i.guards_until) > sNow();
    say(i.owner ? `${i.mine ? 'Yours' : `Owned by ${i.owner}`}. Berth rent ${fmt(i.rent)} gold a run, and 10% duty on every sale.${g_ ? ' Port guards are out.' : ''} ${i.sold_today} cargo${i.sold_today === 1 ? '' : 'es'} sold here today.` : 'Nobody owns the port. Whoever buys it earns the berth rent and a 10% duty on every cargo sold here.');
    if (!i.owner) row('Buy Port Meridian', `${fmt(PRICE)} gold, paid once. One captain owns it at a time. Others can offer to buy it from you, and you choose whether to sell.`, 'Buy it', async () => { if (purse() < PRICE) { say(`You need ${fmt(PRICE)} gold.`); return } save.gold -= PRICE; try { await Net.call('port_buy'); store(); SFX.coin(); toast('Port Meridian is yours!'); await refresh(); draw() } catch (e) { save.gold += PRICE; say(e.message) } }, purse() < PRICE, true);
    else if (i.mine) { h('Running the port');
      row(`The till: ${fmt(i.till)} gold`, 'Berth rent and duty from every cargo run build up here.', 'Collect', act('port_collect', {}, n => { save.gold += n; SFX.coin(); toast(`Collected ${fmt(n)} gold from the till.`) }), !i.till, true);
      row(`The Crown’s order: ${Math.min(i.sold_today, i.order_need)} of ${i.order_need} cargoes`, i.order_paid ? 'Paid for today. A new order comes in tomorrow.' : `When ${i.order_need} cargoes have been sold here today, the Crown pays you 25,000 gold. Low rent brings more ships in.`, 'Claim 25,000', act('port_order', {}, n => { save.gold += n; SFX.coin(); toast(`The Crown pays you ${fmt(n)} gold for filling its order.`) }), i.order_paid || i.sold_today < i.order_need);
      const rn = num('ptRent', i.rent, 0, 3000), nm = el('input'); nm.id = 'ptName'; nm.value = i.name; nm.maxLength = 28; { const d = el('div', 'up'), a = el('div'); a.append(el('b', '', 'Berth rent and name'), el('small', '', 'Rent is charged to every cargo run, 0 to 3,000 gold. Too high and captains send fewer ships.'), nm, rn); const b = el('button', '', 'Save'); b.onclick = async () => { try { await Net.call('port_set', { p_name: nm.value, p_rent: +rn.value | 0 }); await refresh(); draw(); say('Saved.') } catch (e) { say(e.message) } }; d.append(a, b); rows.push(d) }
      row(g_ ? `Port guards until ${new Date(Date.parse(i.guards_until) - skew).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'Port guards', `${GUARD} gold an hour. While they’re out, pirates hit unescorted runs less than half as often. Up to a week ahead.`, [['6 hours', async () => hire(6), purse() < GUARD * 6], ['24 hours', async () => hire(24), purse() < GUARD * 24]]);
      h(`Offers to buy the port (${i.offers.length})`); if (!i.offers.length) rows.push(el('small', '', 'No offers right now. Offers last 48 hours.'));
      for (const o of i.offers) row(`${o.buyer} offers ${fmt(o.amount)} gold`, `Accepting hands the port over and pays you the offer plus whatever is in the till. Made ${new Date(Date.parse(o.made_at) - skew).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}.`, [['Accept', act('port_answer', { p_id: o.id, p_accept: true }, () => toast(`You sold the port to ${o.buyer}.`)), false, true], ['Decline', act('port_answer', { p_id: o.id, p_accept: false })]]) }
    else { h('Buying the port'); if (i.my_offer) row(`Your offer: ${fmt(i.my_offer)} gold`, `${i.owner} can accept or decline it. If nobody answers in 48 hours, you get the gold back.`, 'Withdraw', act('port_offer_cancel', {}, () => toast('Offer withdrawn. Your gold comes back the next time you check in here.')));
      else { const x = num('ptOffer', Math.max(PRICE, i.top_offer ? i.top_offer + 50000 : 0), 100000, 1e8); const d = el('div', 'up'), a = el('div'); a.append(el('b', '', `Make ${i.owner} an offer`), el('small', '', `The gold is held until they accept or decline, and comes back if they decline or don’t answer in 48 hours.${i.top_offer ? ` The best offer in is ${fmt(i.top_offer)}.` : ''}`), x); const b = el('button', 'go', 'Make offer'); b.onclick = async () => { const n = Math.floor(+x.value || 0); if (n < 100000) { say('The smallest offer is 100,000 gold.'); return } if (purse() < n) { say(`You don’t have ${fmt(n)} gold.`); return } save.gold -= n; try { await Net.call('port_offer', { p_amount: n }); store(); toast(`Offer sent to ${i.owner}.`); await refresh(); draw() } catch (e) { save.gold += n; say(e.message) } }; d.append(a, b); rows.push(d) } }
    /* cargo ships */
    const isl = save.isle && save.isle.id != null; h(`Your cargo ships (${i.ships.length} of 6)`);
    if (!isl) rows.push(el('small', '', 'You need your own island to run cargo from. Buy one at Harbour Rest.'));
    for (const s of i.ships) { const v = s.voyage, k = KIND[s.kind], rent = i.owner ? i.rent : 0, esc = Math.round(k.v * .25);
      if (!v) row(`${s.name}, ${k.n.toLowerCase()}`, `Idle. A run takes ${k.m} minutes and carries cargo worth ${fmt(k.v)} gold${rent ? `, less ${fmt(rent)} rent and 10% duty` : ''}. Unescorted runs risk pirates. Or load her at your island and sail it yourself for double pay.`, [['Send', async () => send(s, false), !isl || purse() < rent, true], [`With escort (+${fmt(esc)})`, async () => send(s, true), !isl || purse() < rent + esc], ['Sell', act('cargo_sell', { p_ship: s.id }, n => { save.gold += n; toast(`Sold ${s.name} for ${fmt(n)} gold.`) })]]);
      else { const left = Math.max(0, (Date.parse(v.arrive_at) - sNow()) / 1000), here_ = v.state === 'raided' || left <= 0;
        row(`${s.name}, ${k.n.toLowerCase()}`, v.state === 'raided' ? 'Raided on the way. Whatever was left is waiting here.' : v.self ? (left > 0 ? 'Her cargo is in your hold. Sail it here to sell.' : 'Her cargo is in your hold, ready to sell here.') : left > 0 ? `At sea, ${Math.ceil(left / 60)} min from port${v.escort ? ', with a navy escort' : ''}${v.defended ? '. You fought off pirates, so her cargo is worth 10% more' : ''}.` : 'In port with her cargo.', here_ && !v.self ? 'Sell the cargo' : '', act('voyage_collect', { p_id: v.id }, r => { save.gold += r.paid; SFX.coin(); toast(r.raided ? `${s.name} was raided${r.by ? ` by ${r.by}` : ' by pirates'}. ${r.paid ? `${fmt(r.paid)} gold of scraps made it.` : 'Nothing was left.'}` : `${s.name}’s cargo sold for ${fmt(r.paid)} gold${r.duty ? ` after ${fmt(r.duty)} duty` : ''}.`) }), false, true) } }
    if (isl && i.ships.length < 6) for (const [kk, k] of Object.entries(KIND)) row(`Buy a ${k.n.toLowerCase()}`, `${fmt(k.p)} gold. Carries ${fmt(k.v)} gold of cargo a run, ${k.m} minutes at sea.`, 'Buy', async () => { if (purse() < k.p) { say(`You need ${fmt(k.p)} gold.`); return } save.gold -= k.p; try { await Net.call('cargo_buy', { p_kind: kk, p_name: SHIPN[Math.random() * SHIPN.length | 0] }); store(); SFX.coin(); await refresh(); draw() } catch (e) { save.gold += k.p; say(e.message) } }, purse() < k.p);
    L.replaceChildren(...rows);
    async function hire(hh) { const c = GUARD * hh; if (purse() < c) return; save.gold -= c; try { await Net.call('port_guards', { p_hours: hh }); store(); await refresh(); draw(); say(`Guards hired for ${hh} hours.`) } catch (e) { save.gold += c; say(e.message) } }
    async function send(s, escort) { const k = KIND[s.kind], c = (i.owner ? i.rent : 0) + (escort ? Math.round(k.v * .25) : 0); if (purse() < c) return; try { const r = await Net.call('voyage_start', { p_ship: s.id, p_isle: save.isle.id, p_self: false, p_escort: escort }); save.gold -= r.rent + (escort ? Math.round(k.v * .25) : 0); store(); toast(`${s.name} is on her way to port. Back in ${k.m} minutes.`); await refresh(); draw() } catch (e) { say(e.message) } } }
  const SHIPN = ['Fair Wind', 'Merry Hen', 'Salt Rose', 'Tidewell', 'Good Hope', 'Lantern', 'Gull', 'Plenty', 'Bright Penny', 'Cormorant', 'Sea Mule', 'Old Faithful'];

  /* ---------- the chart ---------- */
  K.chart = (g, Pj) => { if (!P) return; const [x, y] = Pj(P.x, P.z); g.fillStyle = '#9fb7d6'; g.strokeStyle = '#06303b'; g.lineWidth = 4; g.fillRect(x - 16, y - 10, 32, 20); g.strokeRect(x - 16, y - 10, 32, 20); g.font = '30px "Pirata One",serif'; g.lineWidth = 6; const n = info && info.name || 'Port Meridian'; g.strokeText(n, x, y - 20); g.fillStyle = '#ffd97a'; g.fillText(n, x, y - 20);
    if (self_) { const [a, b] = Pj(me.x, me.z); g.save(); g.setLineDash([14, 10]); g.strokeStyle = '#9fe3ff'; g.lineWidth = 4; g.beginPath(); g.moveTo(a, b); g.lineTo(x, y); g.stroke(); g.restore(); g.strokeStyle = '#06303b' }
    for (const v of atSea()) { if (v._x == null) continue; const [a, b] = Pj(v._x, v._z); if (v.mine) { const I = islands[v.isle]; if (I) { const [ia, ib] = Pj(I.x, I.z); g.save(); g.setLineDash([6, 8]); g.strokeStyle = 'rgba(255,210,63,.6)'; g.lineWidth = 3; g.beginPath(); g.moveTo(ia, ib); g.lineTo(x, y); g.stroke(); g.restore(); g.strokeStyle = '#06303b'; g.lineWidth = 4 } } g.fillStyle = v.mine ? (defend && defend.v.id === v.id ? '#ff5040' : '#ffd23f') : '#f4efe2'; g.beginPath(); g.arc(a, b, v.mine ? 7 : 5, 0, TAU); g.fill(); g.stroke() } };
  /* what the HUD says while you have a cargo job going */
  K.hudLine = () => { if (!P) return ''; const d = Math.round(Math.hypot(P.x - me.x, P.z + 50 - me.z));
    if (self_) { const left = (Date.parse(self_.arrive_at) - sNow()) / 1000; return `Cargo aboard for ${info && info.name || 'Port Meridian'}: ${d} m to go${left > 0 ? `, ready to sell in ${Math.ceil(left)} s` : ', dock there to sell'}` }
    if (defend) { const v = defend.v; return `Pirates attacking your cargo ship: ${Math.round(Math.hypot((v._x ?? 0) - me.x, (v._z ?? 0) - me.z))} m away, ${Math.ceil(defend.t)} s left` }
    if (raid) return raid.esc && raid.esc.some(S => !S.gone && !S.dead) ? 'Raid: sink her navy escort first' : `Raiding: stay alongside, ${Math.max(0, Math.ceil(10 - raid.t))} s`;
    const mine = atSea().filter(v => v.mine && v._left > 0); if (mine.length) return `${mine.length} cargo run${mine.length > 1 ? 's' : ''} at sea, next in port in ${Math.ceil(Math.min(...mine.map(v => v._left)) / 60)} min`;
    const done = info && (info.ships || []).filter(s => s.voyage && !s.voyage.self && (s.voyage.state === 'raided' || Date.parse(s.voyage.arrive_at) <= sNow())).length; return done ? `${done} cargo ${done > 1 ? 'runs' : 'run'} waiting to be sold at ${info.name}` : '' };
  K.test = { route, atSea, get raid() { return raid }, get defend() { return defend }, get self() { return self_ }, set info(v) { info = v } };
  return K
})();
