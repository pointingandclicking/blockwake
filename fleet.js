'use strict';
/* Blockwake fleet: one set of enemies for everyone nearby.
   Each enemy ship or sea creature is run by one captain (its owner) and copied by the rest ("ghosts", S.gh = the owner).
   Ghosts follow the owner's reports. Hits on a ghost are sent to the owner as claims, who checks and applies them.
   Ownership moves to whoever the enemy is dealing with, so it always fights on the screen of the captain it's fighting. */
window.Fleet = (() => {
  const F = {}, G = new Map(), KS = ['trader', 'raider', 'marauder', 'dread', 'hunter', 'iron', 'cutter', 'frigate', 'flagship', 'liner', 'warlord', 'bounty'], sid = Math.random().toString(36).slice(2, 7), tomb = new Map(), now = () => performance.now() / 1000, r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000, fin = (v, lo, hi, d = 0) => Number.isFinite(v) ? clamp(v, lo, hi) : d;
  const START = foes.map((S, i) => { S.slot = i; return S.foe }), lost = {}; let sentHy = null, sentAt = 0, seq = 0, queue = [], shotQ = [], tickT = 0, was = false, lastK = -1, kAt = 0, isleSig = '', isleAt = 0, nPeers = 0, flagSig = null, flagAt = 0;
  const peers = () => [...Live.peers.values()].filter(p => p.S && p.t && p.has && p.X != null && performance.now() - p.at < 14000), act_ = p => p.t.m !== 3 && p.t.m !== 4, awake = () => mode === 'sea' && !modal && pl.mode !== 'room' && !me.dead && !document.hidden, dist = (p, o) => Math.hypot(p.X - o.x, p.Z - o.z), nid = () => sid + (seq++).toString(36), tell = (e, d) => Live.tell(e, d);
  const nearest = (o, max, ok = act_) => { let b = null, bd = max; for (const p of peers()) { const d = dist(p, o); if (d < bd && ok(p)) { b = p; bd = d } } return b && { p: b, d: bd } };
  F.peers = peers; F.seen = (x, z, r = 230) => peers().some(p => Math.hypot(p.X - x, p.Z - z) < r); F.alone = () => !peers().length;

  /* ---------- reports ---------- */
  // Which blocks are missing, as gaps between them in base 36
  const gaps = S => { let l = -1; return S.broken().map(i => { const g = i - l; l = i; return g.toString(36) }).join('.') };
  const flags = S => (S.tok ? 1 : 0) | (S.angry > clock ? 2 : 0) | (S.took ? 4 : 0) | (S.flee ? 8 : 0) | (S.seek ? 16 : 0) | (S.scut ? 32 : 0);
  function row(S, full) { if (!S.id) { S.id = nid(); S.e = 1 } G.set(S.id, S); const ms = full || S.sHy !== S.hy; if (ms) S.sHy = S.hy; return [S.id, KS.indexOf(S.foe), S.e, r1(S.x), r1(S.z), r3(S.h), r2(S.v), r3(S.hw || 0), r2(S.set), r2(S.draft), flags(S), S.alive == null ? -1 : S.alive, ms ? gaps(S) : 0] }
  const due = (S, t, tol) => { const n = S.sn; if (!n || t - n.t > 3.4) return true; const e = t - n.t, h = n.h + n.w * e, am = (n.h + h) / 2; return Math.hypot(S.x - n.x - Math.sin(am) * n.v * e, S.z - n.z - Math.cos(am) * n.v * e) > tol || Math.abs(angd(S.h, h)) > .12 };
  // What to add to the next report about your own ship, or null when nobody needs telling anything new
  F.pack = () => {
    const ps = peers(); if (!ps.length) { nPeers = 0; return null } const t = now(), out = {}; let any = false; if (ps.length > nPeers) { isleSig = ''; lastK = -1; sentHy = null } nPeers = ps.length;
    const sig = save.isle ? save.isle.id + ':' + save.isle.b.join() + ':' + (save.isle.guest || 0) + ':' + Decor.sig() : '-', fl_ = Flags.ok(save.flag); if (fl_ !== flagSig || t - flagAt > 25 || isleSig === '') { flagSig = fl_; flagAt = t; out.f = fl_; any = true } if (sig !== isleSig || t - isleAt > 25) { isleSig = sig; isleAt = t; out.i = save.isle ? { id: save.isle.id, b: save.isle.b, g: save.isle.guest || 0, d: window.Show && Show.online() ? 0 : save.isle.deco || [] } : 0; any = true }
    // the holes in your own hull, so other captains shoot at the ship you really have
    { const cw = Crew.pack(t); if (cw) { out.w = cw; any = true } } if (me.hy !== sentHy && t - sentAt > (Board.pvp.flag ? .9 : 2.5)) { sentHy = me.hy; sentAt = t; out.h = me.hy.hull < me.full.hull ? gaps(me).slice(0, 9000) : ''; any = true }
    if (awake()) {
      const e = []; for (const S of foes) { if (S.gone || S.gh || S.dead) continue; const d = Math.min(...ps.map(p => dist(p, S))); if (d > 640) continue; const n = S.sn; if (due(S, t, d < 150 ? 1.8 : 5) || S.sHy !== S.hy || n.f !== flags(S) || n.a !== S.alive || Math.abs(n.d - S.draft) > .4 || Math.abs(n.s - S.set) > .2) { e.push(row(S, !n || t - (S.ft || 0) > 6)); if (e[e.length - 1][12] !== 0) S.ft = t; S.sn = { t, x: S.x, z: S.z, h: S.h, v: S.v, w: S.hw || 0, f: flags(S), a: S.alive, d: S.draft, s: S.set } } } if (e.length) out.e = e.slice(0, 24);
      const c = []; for (const o of Deep.list) { if (o.gh || o.st === 'gone') continue; const R = o.k === 'shark' ? 170 : 250, dead = o.st === 'dead'; if (!ps.some(p => dist(p, o) < R)) continue; const n = o.sn; if (due(o, t, o.k === 'shark' ? 1 : 2) || n.k !== dead || !!n.j !== !!o.jump || Math.abs(n.y - o.y) > 1.6 && !o.jump || Math.abs(n.hp - o.hp) > 2) { if (!o.id) { o.id = nid(); } c.push(Deep.row(o)); o.sn = { t, x: o.x, y: o.y, z: o.z, h: o.h, v: o.v, w: o.w || 0, k: dead, j: o.jump, hp: o.hp } } } if (c.length) out.c = c.slice(0, 10);
      if (Kraken.on && !Kraken.gh && (Kraken.rev !== lastK || t - kAt > 2)) { lastK = Kraken.rev; kAt = t; out.k = Kraken.row() } if (e.length || c.length || out.k) any = true
    } return any ? out : null
  };
  // A report from another captain
  F.got = (p, m) => { if (!m) return; if (m.f !== undefined) p.flag = Flags.ok(m.f); if (m.i !== undefined) isle(p, m.i); if (m.w !== undefined) Crew.got(p, m.w); if (typeof m.h === 'string' && p.S && p.has) { p.S.ms = m.h.slice(0, 9000); mend(p.S) } if (mode !== 'sea' && mode !== 'lost' || p.X == null) return; if (Array.isArray(m.e)) for (const r of m.e.slice(0, 24)) foe(p, r); if (Array.isArray(m.c)) for (const r of m.c.slice(0, 10)) if (Array.isArray(r) && !tomb.has(r[0])) Deep.take(p, r); if (Array.isArray(m.k)) Kraken.take(p, m.k) };
  function foe(p, r) {
    if (!Array.isArray(r) || typeof r[0] !== 'string' || r[0].length > 16 || tomb.has(r[0])) return null; const kind = KS[r[1]], e = fin(r[2], 0, 1e6) | 0, x = fin(r[3], -1500, 1500, NaN), z = fin(r[4], -1500, 1500, NaN); if (!kind || x !== x || z !== z) return null; let S = G.get(r[0]);
    if (S && !S.gh) { if (e < S.e || e === S.e && Live.tag < p.tag) return null; S.slot = null; S.tok = S.hunt = 0 } else if (S && S.gh !== p && e < S.e) return null;
    if (!S) { const h = here(); if (Math.hypot(x - h.x, z - h.z) > 700 || foes.length > 60) return null; S = new Ship(FOES[kind](), kind); S.slow = FOE[kind].slow; S.slot = null; S.x = x; S.z = z; S.h = fin(r[5], -1e4, 1e4); S.draft = fin(r[9], .2, 14, 1); S.id = r[0]; S.g.visible = false; foes.push(S); G.set(S.id, S) }
    if (S.gone) return null; S.gh = p; S.e = e; S.hd = now(); S.n = { x, z, h: fin(r[5], -1e4, 1e4), v: fin(r[6], -5, 30), w: fin(r[7], -2, 2), s: fin(r[8], 0, 1), d: fin(r[9], .2, 14, 1), f: r[10] | 0, a: fin(r[11], -1, 20, -1) | 0 }; if (typeof r[12] === 'string') S.ms = r[12].slice(0, 6000); S.cap = S.foe !== 'raider'; return S
  }
  function mend(S) { const t = S.des.t.slice(); let l = -1; if (S.ms) for (const q of S.ms.split('.')) { l += parseInt(q, 36); if (!(l >= 0 && l < N)) break; t[l] = 0 } S.ms = null; for (let i = 0; i < N; i++) if (t[i] !== S.t[i]) { const lossy = S.t[i] && !t[i]; S.t.set ? S.t.set(t) : S.t = t; S.refresh(); if (lossy && S.g.visible) SFX.crack(.4 * far(S.g.position)); return } }
  const remove = S => { if (Harp.S === S) Harp.cut(); Board.drop(S); S.gone = true; if (S.id) G.delete(S.id); const i = foes.indexOf(S); if (i >= 0) foes.splice(i, 1); S.free() };
  const adopt = S => { S.gh = null; S.e++; S.got = clock; S.sn = null; S.sHy = null; S.ag = null; S.rq = null; S.back = 0; S.way = null; S.rep = 5; if (S.n && S.n.f & 3) S.angry = clock + 30; if (S.n && S.n.f & 16) { S.seek = 1; S.once = 1 } if (S.n && S.n.f & 32 && !S.scut) S.scut = clock; if (S.ms != null) mend(S); Live.nudge() };

  // A copy of someone else's enemy: follow its last report
  F.ghost = (S, dt) => {
    if (S.gone) return; const n = S.n, p = S.gh, age = now() - S.hd, h = here(), d = Math.hypot(S.x - h.x, S.z - h.z); if (age > 5 || !Live.peers.has(p.tag)) { const gone = !Live.peers.has(p.tag) || performance.now() / 1000 - p.at / 1000 > 5; if (gone && awake() && d < 320 && !peers().some(q => q !== p && act_(q) && dist(q, S) < d)) return adopt(S); if (age > 7 || !gone || !Live.peers.has(p.tag)) return remove(S) }
    n.h += n.w * dt; n.x += Math.sin(n.h) * n.v * dt; n.z += Math.cos(n.h) * n.v * dt; n.w *= Math.max(0, 1 - dt * .4); if (Math.hypot(S.x - n.x, S.z - n.z) > 50) { S.x = n.x; S.z = n.z; S.h = n.h } const k = 1 - Math.exp(-dt * 2.2); S.x += Math.sin(n.h) * n.v * dt + (n.x - S.x) * k; S.z += Math.cos(n.h) * n.v * dt + (n.z - S.z) * k; S.h += n.w * dt + angd(n.h, S.h) * k; S.v = n.v; S.rud = clamp(n.w * 2, -1, 1); S.down = n.d > S.full.rim + 1.9 ? (S.down || 0) + dt : 0; if (S.down > 4) { tomb.set(S.id, clock); return remove(S) } S.draft += (n.d + (S.down || 0) - S.draft) * k; S.setSail(n.s); S.ride(dt); S.g.visible = d < 490;
    if (S.ms != null && clock > (S.clm || 0) + .8) mend(S); if (n.f & 4 && !S.took) S.took = 1; S.tok = S.hunt = S.flee = 0; S.seek = n.f & 16 ? 1 : 0;
    if (n.a >= 0 && clock > (S.clm || 0) + 1.2 && S.alive !== n.a) { if (S.alive == null) S.alive = n.a; else if (n.a < S.alive) Board.lose(S); else { Board.drop(S); S.alive = n.a } }
    if ((stand() === S || S.held > clock) && clock > (S.rqT || 0)) { S.rqT = clock + 1.5; say([3, S.id]) } if (d < 36 && !me.dead && !(S.held > clock) && pl.on !== S && !haven()) collide(S, dt)
  };

  /* ---------- claims: what you did to someone else's enemy ---------- */
  const say = q => { if (!queue.length) setTimeout(() => { for (let i = 0; i < queue.length; i += 40) tell('q', { q: queue.slice(i, i + 40) }); queue = [] }, 110); queue.push(q) }; F.say = say;
  F.claim = (S, i, pow) => { S.clm = S.mine = clock; say([0, S.id, i, r2(pow)]) }; F.man = S => { S.clm = S.mine = clock; say([1, S.id]) }; F.plunder = S => { S.mine = clock; say([2, S.id]) };
  F.claims = (p, m) => {
    if (!m || !Array.isArray(m.q) || p.X == null) return; const b = p.qk || (p.qk = { n: 90, t: now() }); b.n = Math.min(90, b.n + (now() - b.t) * 35); b.t = now();
    for (const q of m.q.slice(0, 40)) { if (!Array.isArray(q) || --b.n < 0) return; const k = q[0]; if (k < 4) { const S = G.get(q[1]); if (!S || S.gh || S.gone || dist(p, S) > 320) continue; if (k === 0) { let i = q[2]; if (!Number.isInteger(i) || i < 0 || i >= N) continue; if (!S.t[i]) { const a = [1, -1, W, -W, W * L, -W * L].map(v => q[2] + v).find(v => v >= 0 && v < N && S.t[v]); if (a == null) continue; i = a } S.hit(i, fin(q[3], 0, 3), null); S.angry = clock + 40; credit(S, p, fin(q[3], 0, 3)) } else if (k === 1) { if (S.alive > 0) { Board.lose(S); S.angry = clock + 40; credit(S, p, 3) } } else if (k === 2) { if (!S.took && !(S.alive > 1)) { S.alive = 0; Board.drop(S); S.took = 1; S.scut = clock; credit(S, p, 5) } } else { S.rq = p; S.rqAt = clock } }
      else if (k < 7) { const c = Deep.list.find(c => c.id === q[1] && !c.gh); if (!c || dist(p, c) > 320) continue; if (k === 4) { (c.by = c.by || {})[p.tag] = clock; Deep.wound(c, fin(q[2], 0, 8), c.x, c.y + .5, c.z, p) } else if (k === 5) { if (c.st === 'dead') { bury(c.id); if (c.mine == null) Deep.kill(c) } } else if (c.st !== 'hook' && c.st !== 'dead') giveC(c, p) }
      else if (k === 7 && Kraken.on && !Kraken.gh && dist(p, me) < 260) Kraken.claimed(p, q[1] | 0, fin(q[2], 0, 4)) }
  };
  const credit = (S, p, w) => { (S.by = S.by || {})[p.tag] = clock; (S.ag = S.ag || {})[p.tag] = (S.ag[p.tag] || 0) + w }, bury = c => { tomb.set(c, clock); tell('d', { c }) }; F.bury = c => { if (!c.id) return; if (c.gh) { tomb.set(c.id, clock); say([5, c.id]) } else bury(c.id) };
  // An enemy of yours went down. True if you get a share
  F.died = S => { const by = S.by ? Object.keys(S.by).filter(t => clock - S.by[t] < 150) : []; if (S.id) { tomb.set(S.id, clock); if (peers().length) tell('d', { id: S.id, by }); G.delete(S.id); S.id = null } const mine = !by.length || clock - (S.mine || -999) < 150; S.by = S.ag = null; S.mine = null; return mine };
  F.ended = (p, m) => { if (!m) return; if (typeof m.c === 'string') { const c = Deep.list.find(c => c.id === m.c && c.gh === p); tomb.set(m.c, clock); if (c) { if (c.mine != null && c.st === 'dead') c.gh = null; else Deep.kill(c) } return } const S = G.get(m.id); if (!S || S.gh !== p) return; tomb.set(m.id, clock); const mine = Array.isArray(m.by) && m.by.includes(Live.tag) && S.mine != null; wreck(S, mine, p); S.gone = true; S.g.visible = false; S.rip = 1 };

  /* ---------- handing enemies over ---------- */
  const busy = S => S.held > clock || stand() === S || S.thief || Board.men.some(o => o.home === S && o.on === me || o.lp && o.home === S);
  function give(S, p) { const r = row(S, true); tell('g', { to: p.tag, r }); S.n = { x: S.x, z: S.z, h: S.h, v: S.v, w: 0, s: S.set, d: S.draft, f: flags(S), a: S.alive == null ? -1 : S.alive }; if (S.slot != null) { lost[S.slot] = clock; S.slot = null } S.gh = p; S.hd = now(); S.tok = S.hunt = S.flee = S.thief = 0; S.ms = null }
  function giveC(c, p) { if (!c.id) c.id = nid(); tell('g', { to: p.tag, c: Deep.row(c) }); c.gh = p; c.hd = now(); c.n = { x: c.x, y: c.y, z: c.z, h: c.h, v: c.v, w: 0 }; if (c.st !== 'dead') c.st = 'roam' } F.giveC = giveC;
  F.handed = (p, m) => { if (!m || m.to !== Live.tag || !awake() || p.X == null) return; if (m.k) return Kraken.inherit(p, m.k); if (m.c) { const c = Deep.take(p, m.c); if (c) Deep.adopt(c); return } const S = foe(p, m.r); if (S) { if (S.n.a >= 0 && S.alive == null) S.alive = S.n.a; adopt(S) } };
  F.release = () => { if (!window.Live || !Live.tag) return; for (const S of [...foes]) { if (S.gone || S.gh || S.dead) continue; const q = nearest(S, 380); if (q) { S.thief = 0; give(S, q.p) } } for (const c of Deep.list) if (!c.gh && c.st !== 'dead' && c.st !== 'hook') { const q = nearest(c, 160); if (q) giveC(c, q.p) } if (Kraken.on && !Kraken.gh) Kraken.pass() };
  function share() { // twice a second: who should be running what
    for (const [k, t] of tomb) if (clock - t > 60) tomb.delete(k); const ps = peers().filter(act_), tags = [Live.tag || '', ...ps.map(p => p.tag)].sort(), n = tags.length, mineK = tags.indexOf(Live.tag || ''), cap = 9 + 3 * (n - 1);
    for (const S of [...foes]) {
      if (S.bot || S.convoy) continue; if (S.rip || S.gone && S.slot == null && !S.once) { remove(S); continue } if (S.gone || S.gh || S.dead) continue; const dm = Math.hypot(S.x - me.x, S.z - me.z), q = nearest(S, 640), slot = S.slot == null || S.slot % n === mineK;
      if (!q) { if (S.slot == null && !S.once && dm > 560 && foes.length > 9) remove(S); continue } if (q.d > 500 && dm > 500 && !S.tok && !S.thief && !S.seek && !slot) { S.gone = true; S.g.visible = false; S.back = clock + 20; if (S.id) { tomb.set(S.id, clock); G.delete(S.id); S.id = null } continue }
      if (busy(S) || S.seek && !S.rq) continue; if (S.rq && clock - S.rqAt < 2.5 && Live.peers.has(S.rq.tag)) { give(S, S.rq); S.rq = null; continue } const held = clock - (S.got || -99); if (held < 5) continue;
      if (!S.tok) { if (q.d < dm - 40 && q.d < 380) give(S, q.p) } else if (held > 11 && S.ag) { const [t, w] = Object.entries(S.ag).sort((a, b) => b[1] - a[1])[0], p = Live.peers.get(t); S.ag = null; S.got = clock - 5; if (w > 2 && p && act_(p) && dist(p, S) < 190 && Math.random() < .7) give(S, p) }
    }
    for (const c of Deep.list) { if (c.gh || c.st === 'dead' || c.st === 'hook') continue; if (c.k === 'shark' && !afloat()) { const q = nearest(c, 90, p => p.t.m === 2 && p.t.py < -.4); if (q) giveC(c, q.p) } else if (c.k === 'meg' && c.st === 'flee' && c.by && !c.pass) { c.pass = 1; const q = nearest(c, 130, p => act_(p) && c.by[p.tag]); if (q && Math.random() < .55) giveC(c, q.p) } else if (c.st !== 'flee') c.pass = 0 }
    START.forEach((k, i) => { if (foes.some(S => S.slot === i) || clock - (lost[i] || 0) < 75 || i % n !== mineK || foes.filter(S => !S.gone).length >= cap) return; const S = spawnFoe(k); S.slot = i })
  }
  F.may = S => { const ps = peers().filter(act_); if (!ps.length) return true; const t = [Live.tag, ...ps.map(p => p.tag)].sort(); return S.slot != null && S.slot % t.length === t.indexOf(Live.tag) && foes.filter(S => !S.gone).length < 9 + 3 * ps.length };
  F.fresh = S => { if (S.id) { tomb.set(S.id, clock); G.delete(S.id) } S.id = null; S.sn = S.sHy = S.by = S.ag = S.mine = null };
  F.step = dt => { for (const S of foes) if (!S.gh && !S.gone) { S.hw = lerp(S.hw || 0, clamp(angd(S.h, S.ph ?? S.h) / Math.max(.004, dt), -1.5, 1.5), Math.min(1, dt * 6)); S.ph = S.h } if ((tickT -= dt) < 0) { tickT = .5; share(); visits() } };
  F.watch = () => { const a = awake(); if (was && !a) F.release(); was = a }; document.addEventListener('visibilitychange', () => { if (document.hidden && was) { F.release(); was = false } });

  /* ---------- gunfire from your enemies, and from your island ---------- */
  let towN = 0; const shoot = q => { if (!peers().length) return; if (!shotQ.length) setTimeout(() => { tell('u', { u: shotQ.slice(0, 24) }); shotQ = [] }, 120); shotQ.push(q) };
  F.fired = (S, i, d) => { if (S.id && !S.gh) shoot([S.id, i, r3(d.x), r3(d.y), r3(d.z)]) }; F.tower = (b, at) => shoot([at ? -1 : 0, r1(b.p.x), r1(b.p.y), r1(b.p.z), r1(b.v.x), r1(b.v.y), r1(b.v.z)]);
  F.fire = (p, m) => { if (!m || !Array.isArray(m.u) || mode !== 'sea') return; for (const q of m.u.slice(0, 24)) { if (!Array.isArray(q) || balls.length > 70) continue; if (q[0] === 0 || q[0] === -1) { const v = q.slice(1).map(a => fin(a, -1500, 1500, NaN)); if (v.length === 6 && v.every(a => a === a)) { const o = new V3(v[0], v[1], v[2]); balls.push({ p: o, v: new V3(v[3], v[4], v[5]).clampLength(0, 80), o: p.S || { peer: p }, pow: 0, l: 7 }); SFX.boom(far(o)); const h = here(); if (clock > towN && Math.hypot(h.x - o.x, h.z - o.z) < 170) { towN = clock + 90; toast(q[0] === -1 ? `${p.name}’s watchtower is firing at captains flying the black flag. Press B to take yours down, or sail off.` : `${p.name}’s watchtower is firing at an enemy ship near you, not at you`) } } continue } const S = G.get(q[0]); if (!S || S.gh !== p || S.gone) continue; const d = new V3(fin(q[2], -1, 1), fin(q[3], -1, 1), fin(q[4], -1, 1)), i = q[1] | 0; if (d.length() < .5 || !B[S.des.t[i]] || !B[S.des.t[i]].gun) continue; S.fire(i, d.normalize()) } };

  /* ---------- islands: who's welcome ---------- */
  const MODES = ['everyone welcome', 'crew welcome', 'no visitors'], SAY = ['Everyone’s welcome. Your guns only fire at enemy ships, and nobody can fight at your island.', 'Your crew is welcome. Your guns fire at other captains flying the black flag.', 'No visitors. Your guns fire at any captain flying the black flag.'];
  F.guests = () => save.isle ? save.isle.guest || 0 : 0; F.welcome = () => { if (!save.isle) return; save.isle.guest = (F.guests() + 1) % 3; store(); F.isleUI(); toast(SAY[save.isle.guest]); Live.nudge() };
  F.isleUI = () => { const t = `Your island: ${MODES[F.guests()]}`; for (const k of ['hIsle', 'pIsle']) { $(k).hidden = k === 'hIsle' ? !(nearIsle() && mode === 'sea') : !save.isle; setT(k, t) } }; $('hIsle').onclick = $('pIsle').onclick = F.welcome;
  const at_ = (id, x, z) => { const I = islands[id]; return I && Math.hypot(I.x - x, I.z - z) < I.R + 75 };
  // Nobody can hurt, or be hurt by, a captain who's a guest at an island, or fighting the kraken alongside others
  F.safe = (p, x, z) => { if (typeof Raid !== 'undefined' && Raid.fair && Raid.fair(p, x, z)) return false; if (Kraken.truce(x, z) || Fort.truce(x, z)) return true; if (save.isle && at_(save.isle.id, x, z) && (!F.guests() || F.guests() === 1 && p && p.mate)) return true; if (window.Isles) for (const o of Isles.all.values()) if (Isles.owner(o.id) && at_(o.id, x, z) && (p && p.tag === o.tag ? Isles.mode(o) < 2 : Isles.welcome(o, p))) return true; return false };
  // Anyone who isn't the target and would have shot flying past their ears
  F.inWay = (a, b, not) => peers().some(p => { if (p === not) return false; const x = p.t.m === 2 ? p.t.px : p.X, z = p.t.m === 2 ? p.t.pz : p.Z, dx = b.x - a.x, dz = b.z - a.z, u = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1.15); return Math.hypot(a.x + dx * u - x, a.z + dz * u - z) < (p.t.m === 2 ? 7 : 8 + p.S.hy.len / 2) });
  F.target = (x, z) => { const q = nearest({ x, z }, 125, p => act_(p) && Board.foeCap(p)); return q && q.p };
  function isle(p, i) { const id = i && Number.isInteger(i.id) && islands[i.id] && i.id > 0 ? i.id : 0, sig = id; p.isle = id ? { id, g: fin(i.g, 0, 2) | 0 } : null; p.isleSig = sig; if (id && window.Isles) Isles.hint({ isle: id, tag: p.tag, name: p.name, crew: p.crewName, built: i.b, guest: i.g, mate: p.mate, flag: p.flag || '', deco: i.d }) }
  F.left = p => Fort.left(p);
  const visits = () => F.isleUI();
  return F
})();
