'use strict';
/* Blockwake bot captains: named captains of the Crown, the Brethren, the merchant houses and one bounty hunter.
   They sail routes worked out from the real clock, so every player online sees the same captain in the same place.
   While a bot is just sailing it isn't one of your enemies; when a fight starts it joins them on your screen,
   so all the usual gunnery, boarding and loot apply, and it goes back to its route once the fight is over. */
const Bots = (() => {
  const K = {}, now = () => Date.now() / 1000;
  const ROSTER = [
    { n: 'Admiral Hawthorne', side: 'crown', k: 'liner', sp: 6, r: ['sov', 'salt', 'hE', 'hS', 'fort', 'drift', 'hW', 'sov'], say: ['Fair winds, captain. Keep your colours honest and you’ll have no trouble from me.', 'The Queen’s peace holds from here to the Rookery fog. Mostly.'] },
    { n: 'Captain Ellery Vance', side: 'crown', k: 'frigate', sp: 7.5, r: ['fort', 'hS', 'tom', 'rook', 'emb', 'hS'], say: ['I hunt pirates out of the Rookery. If you sail with them, you’d better sail fast.', 'Blackrib will fly the Queen’s colours again. Mark my words.'] },
    { n: 'Lieutenant Amara Quill', side: 'crown', k: 'cutter', sp: 9, r: ['hN', 'sov', 'tur', 'salt', 'hS', 'drift', 'whi', 'hW'], say: ['Admiralty dispatches. No time to talk, captain!', 'If you see Mags Callow’s sails, send word to the navy office.'] },
    { n: 'Mad Mags Callow', side: 'pirate', k: 'marauder', sp: 8, r: ['rook', 'emb', 'salt', 'mol', 'hE', 'rook'], say: ['Nice ship. Be a shame if something happened to it.', 'The Rookery pours a better rum than any Crown tavern.'] },
    { n: 'Black Tom Rourke', side: 'pirate', k: 'warlord', sp: 7, r: ['rook', 'bis', 'fro', 'drift', 'fort', 'bis', 'rook'], say: ['Sail on while you still can.', 'One day I’ll sit the throne in the Drowned Rat. Maybe after I take your cargo.'] },
    { n: 'Scurvy Jack Pell', side: 'pirate', k: 'raider', sp: 9, r: ['rook', 'tom', 'hS', 'par', 'fro', 'bis', 'rook'], say: ['Har! Nothing to see here.', 'Got any lemons? Asking for my teeth.'] },
    { n: 'Old Teague', side: 'trader', k: 'trader', sp: 6, r: ['hN', 'sov', 'tur', 'salt', 'hE', 'hN'], say: ['Fifty years on these lanes and never lost a cargo. Want to trade?', 'Port Sovereign pays well for iron this season.'] },
    { n: 'Widow Marsh', side: 'trader', k: 'trader', sp: 6, r: ['hW', 'drift', 'whi', 'man', 'sov', 'hN', 'hW'], say: ['My husband sailed these waters. Now I do. What are you buying?', 'Keep clear of the Rookery reefs. They took his ship.'] },
    { n: 'Brother Anselm', side: 'trader', k: 'trader', sp: 5.5, r: ['hS', 'tom', 'emb', 'salt', 'hE', 'hS', 'par', 'drift', 'hW', 'hS'], say: ['Peace be on your voyage. I carry canvas and blessings, both cheap.', 'Even pirates need sails, and I don’t ask questions.'] },
    { n: 'Silas Vane', side: 'hunter', k: 'bounty', sp: 8, r: ['hN', 'salt', 'emb', 'rook', 'fort', 'hang', 'drift', 'gul', 'hN'], say: ['Just passing, captain. Unless there’s a price on your head.', 'Every captain has a price. I only collect the big ones.'] }
  ];
  const COL = { crown: '#2b62d9', pirate: '#8b1e1e', trader: '#3fbf7f', hunter: '#d9a23a' }, SIDE = { crown: 'Crown captain', pirate: 'pirate captain', trader: 'merchant', hunter: 'bounty hunter' };

  /* ---------- routes: named spots, then the lines between them bent round any island in the way ---------- */
  const spots = () => { const o = Outposts.list, I = n => islands[n], off = (n, ax, az, d) => [I(n).x + ax * (I(n).R + d), I(n).z + az * (I(n).R + d)]; return {
    hN: [0, 210], hS: [0, -210], hE: [210, 0], hW: [-210, 0], sov: [0, 1050], salt: o[0] ? [o[0].x * .95, o[0].z * .95] : [970, 0], drift: o[1] ? [o[1].x * .95, o[1].z * .95] : [-970, 0], fort: [-470, -880], rook: [Lands.at.rook.x - 120, Lands.at.rook.z + 160],
    tom: off(6, 1, 0, 70), emb: off(8, -1, .3, 70), mol: off(3, 0, -1, 70), bis: off(9, 0, 1, 70), fro: off(5, 1, 0, 70), par: off(4, 0, 1, 70), tur: off(11, -1, 0, 70), whi: off(10, 1, 0, 70), man: off(7, 0, 1, 70), hang: off(12, 1, 0, 70), gul: off(1, 1, 0, 70) } };
  const blockedBy = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = 12; t < L - 12; t += 12) { const x = a[0] + (b[0] - a[0]) * t / L, z = a[1] + (b[1] - a[1]) * t / L, I = islands.find(I => Math.hypot(x - I.x, z - I.z) < I.R + 34); if (I) return I } return null };
  function route(names, S) { let pts = names.map(n => Array.isArray(n) ? n.slice() : S[n].slice()); for (let pass = 0; pass < 8; pass++) { let changed = false; for (let i = 0; i < pts.length - 1 && pts.length < 60; i++) { const a = pts[i], b = pts[i + 1], I = blockedBy(a, b); if (!I) continue; const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; let dx = mx - I.x, dz = mz - I.z, d = Math.hypot(dx, dz); if (d < 1) { dx = -(b[1] - a[1]); dz = b[0] - a[0]; d = Math.hypot(dx, dz) || 1 } let p = [I.x + dx / d * (I.R + 85), I.z + dz / d * (I.R + 85)]; const R = Math.hypot(p[0], p[1]); if (R > WORLD - 50) p = [p[0] * (WORLD - 50) / R, p[1] * (WORLD - 50) / R]; pts.splice(i + 1, 0, p); changed = true; i++ } if (!changed) break }
    const seg = []; let L = 0; for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); seg.push([L, l]); L += l } return { pts, seg, L } }
  const at = (R, s) => { s = ((s % R.L) + R.L) % R.L; let i = 0; while (i < R.seg.length - 1 && R.seg[i][0] + R.seg[i][1] < s) i++; const [s0, l] = R.seg[i], a = R.pts[i], b = R.pts[i + 1], t = l ? (s - s0) / l : 0; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] };
  const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296 };

  /* ---------- the bots themselves ---------- */
  let ready = false; const list = [];
  function init() { const S = spots(); for (const b of ROSTER) { const R = route(b.r, S); list.push({ ...b, R, ph: hash(b.n) * R.L, S: null, fight: false, down: 0, dec: 0, h0: 0, lab: null }) } ready = true }
  const where = b => at(b.R, now() * b.sp + b.ph);
  function label(b) { const c = document.createElement('canvas'); c.width = 512; c.height = 112; const g = c.getContext('2d'); g.font = '700 44px "Alegreya Sans",sans-serif'; g.textAlign = 'center'; g.lineWidth = 8; g.strokeStyle = '#06303b'; g.fillStyle = '#fff'; g.strokeText(b.n, 256, 50); g.fillText(b.n, 256, 50); g.font = '600 30px "Alegreya Sans",sans-serif'; g.fillStyle = COL[b.side]; g.strokeText(`⚓ bot · ${SIDE[b.side]}`, 256, 96); g.fillText(`⚓ bot · ${SIDE[b.side]}`, 256, 96); const t = new THREE.CanvasTexture(c), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(13, 2.9, 1); s.position.y = 15.5; return s }
  function make(b) { const S = new Ship(FOES[b.k](), b.k); S.slow = FOE[b.k].slow; S.bot = b; b.S = S; b.lab = label(b); S.g.add(b.lab); S.setSail(1); S.g.visible = false; b.h0 = S.hy.hull; return S }
  const fighting = () => list.filter(b => b.fight);
  function engage(b, why) { const S = b.S; if (b.fight || !S) return; b.fight = true; S.gone = false; S.dead = false; S.once = 1; S.angry = clock + 90; if (b.side === 'pirate' || b.side === 'hunter') S.seek = 1; if (b.side === 'hunter') S.bounty = 1; foes.push(S);
    const L = { crown: `${b.n} has run out her guns. The Crown wants a word with you.`, pirate: `${b.n} is coming about to attack!`, hunter: `${b.n} has come for the price on your head.`, trader: `${b.n} is running for it!` }; toast(why === 'hit' && b.side !== 'trader' ? `You fired on ${b.n}! She’s fighting back.` : L[b.side]); if (b.side !== 'trader') SFX.horn() }
  K.release = (S, sunk) => { const b = S.bot; if (!b) return; const i = foes.indexOf(S); if (i >= 0) foes.splice(i, 1); b.fight = false; S.angry = 0; S.seek = 0; S.bounty = 0; S.once = 0; S.tok = 0; S.flee = 0; S.hunt = 0; if (sunk) { b.down = now() + 1200; if (window.Chat) Chat.note(`⚓ You sank ${b.n}. Word will spread.`) } S.reset(); S.dead = false; S.gone = false; S.g.visible = false; b.h0 = S.hy.hull; b.dec = clock + 90 };
  K.foeStep = (S, dt) => { if (S.gone) { K.release(S, true); return true } if (Math.hypot(S.x - me.x, S.z - me.z) > 650) { K.release(S, false); return true } return false };
  K.ships = () => ready ? list.filter(b => b.S && !b.fight && b.S.g.visible).map(b => b.S) : [];
  K.hittable = () => ready ? list.filter(b => b.S && !b.fight && b.S.g.visible && Math.hypot(b.S.x - me.x, b.S.z - me.z) < 320).map(b => b.S) : [];

  K.step = dt => { if (mode !== 'sea' || !Outposts.list.length || typeof Lands === 'undefined') return; if (!ready) init(); const T = now(), p = cam.position;
    for (const b of list) { if (!b.fight && b.S && assist(b, dt, T)) continue; if (b.fight) { if (!foes.includes(b.S)) K.release(b.S, b.S.dead || b.S.gone || b.S.hy.hull < b.h0 * .3); continue } const down = b.down > T; const [x, z] = where(b), d = Math.hypot(x - p.x, z - p.z); if (down || d > 900) { if (b.S) b.S.g.visible = false; continue }
      const S = b.S || make(b), [ax, az] = at(b.R, T * b.sp + b.ph + 25), [bx, bz] = at(b.R, T * b.sp + b.ph - 8); S.x = x; S.z = z; S.h = Math.atan2(ax - bx, az - bz); S.v = b.sp; S.anchor = false; S.g.visible = d < 490; if (S.g.visible) S.ride(dt); b.lab.visible = d < 260;
      if (S.hy.hull < b.h0 - .5) { engage(b, 'hit'); continue } const dm = Math.hypot(x - me.x, z - me.z); if (me.dead || haven() || Fort.near(me) || pl.mode === 'room') continue;
      if (b.side === 'crown' && Navy.stars() >= Standing.crownTrigger() && dm < 220) engage(b);
      else if (b.side === 'hunter' && Navy.bounty() >= 1500 && dm < 320) engage(b);
      else if (b.side === 'pirate' && dm < 170 && clock > b.dec && !(Standing.pirateFriend() && !Navy.marque())) { b.dec = clock + 150; if (Math.random() < (purse() > 1500 ? .7 : .35) + (Navy.marque() ? .3 : 0)) engage(b) } }
    news(T) };

  /* ---------- coming to your aid: Crown bots for Commodores against pirates, pirate bots for Captains of the Coast against the Crown ---------- */
  const PIRK = ['raider', 'marauder', 'warlord', 'dread'], foeOf = (b, S) => b.side === 'crown' ? PIRK.includes(S.foe) || (S.bot && S.bot.side === 'pirate') : b.side === 'pirate' ? Navy.is(S) || S.bounty : false;
  function assist(b, dt, T) { const S = b.S, ok = b.side === 'crown' ? Standing.crownAt('commodore') : b.side === 'pirate' ? Standing.brethAt('captain') : false;
    if (!b.aid && ok && clock > (b.aidT || 0) && list.filter(o => o.aid).length < (typeof King !== 'undefined' && b.side === 'pirate' ? King.aides() : 1)) { b.aidT = clock + 4; const tgt = foes.find(F => !F.gone && !F.dead && F !== S && foeOf(b, F) && (F.hunt || F.seek || F.angry > clock) && Math.hypot(F.x - me.x, F.z - me.z) < 450); if (tgt && Math.hypot(S.x - me.x, S.z - me.z) < 800) { b.aid = tgt; b.ax = S.x; b.az = S.z; b.fireT = 3; toast(`${b.n} comes to your aid!`); SFX.horn() } }
    if (!b.aid && !b.ret) return false; const [rx, rz] = where(b); let tx, tz, sp = b.sp * 1.6;
    if (b.aid) { const F = b.aid; if (F.gone || F.dead || !foes.includes(F) || Math.hypot(F.x - me.x, F.z - me.z) > 700) { b.aid = null; b.ret = true; if (F.dead || F.gone) toast(`${b.n} salutes you and sails on.`); return true } const a = Math.atan2(b.ax - F.x, b.az - F.z); tx = F.x + Math.sin(a) * 65; tz = F.z + Math.cos(a) * 65;
      if ((b.fireT -= dt) < 0 && Math.hypot(b.ax - F.x, b.az - F.z) < 130) { b.fireT = 2.4; let i = -1; for (let k = 0; k < 30 && i < 0; k++) { const j = Math.floor(Math.random() * F.t.length); if (F.t[j]) i = j } if (i >= 0) F.hit(i, 1.4, null); const v = clamp(1 - Math.hypot(b.ax - cam.position.x, b.az - cam.position.z) / 400, 0, 1); noise(1500, 80, .4, .5 * v); for (let k = 0; k < 6; k++) puff(b.ax + rr(3), 3, b.az + rr(3), rr(1.5), 1.5, rr(1.5), .5 + Math.random(), 2, [.85, .85, .82], -.2, .5); splash(F.x + rr(3), F.z + rr(3), 6) } }
    else { tx = rx; tz = rz; if (Math.hypot(b.ax - rx, b.az - rz) < 15) { b.ret = false; return false } }
    const d = Math.hypot(tx - b.ax, tz - b.az), st = Math.min(d, sp * dt); if (d > 1) { b.ax += (tx - b.ax) / d * st; b.az += (tz - b.az) / d * st; S.h = Math.atan2(tx - b.ax, tz - b.az) } S.x = b.ax; S.z = b.az; S.v = d > 3 ? sp : 0; const dc = Math.hypot(S.x - cam.position.x, S.z - cam.position.z); S.g.visible = dc < 490; if (S.g.visible) S.ride(dt); b.lab.visible = dc < 260; return true }

  /* ---------- sea news in chat: the same story for everyone online, every few minutes ---------- */
  let lastNews = Math.floor(now() / 240); const PLACES = () => [['Harbour Rest', 0, 0], ['Saltmarsh Post', ...(Outposts.list[0] ? [Outposts.list[0].x, Outposts.list[0].z] : [1021, 0])], ['Driftwood Wharf', ...(Outposts.list[1] ? [Outposts.list[1].x, Outposts.list[1].z] : [-1021, 0])], ['Port Sovereign', 0, 1180], ['the Rookery fog', Lands.at.rook.x, Lands.at.rook.z], ['Blackrib Fort', -620, -1000], ...islands.slice(1, 13).map(I => [I.name, I.x, I.z])];
  const near_ = (x, z) => PLACES().reduce((a, q) => Math.hypot(q[1] - x, q[2] - z) < Math.hypot(a[1] - x, a[2] - z) ? q : a)[0];
  function news(T) { const k = Math.floor(T / 240); if (k === lastNews) return; lastNews = k; if (!window.Chat || !list.length) return; const b = list[Math.floor(hash('n' + k) * list.length)], [x, z] = at(b.R, k * 240 * b.sp + b.ph), pl_ = near_(x, z), r = hash('r' + k);
    const L = { crown: [`${b.n} chased a pirate sloop off ${pl_}.`, `${b.n} is patrolling near ${pl_}. Wanted captains, beware.`, `${b.n} hanged a smuggler at ${pl_}. The crowd cheered.`], pirate: [`${b.n} took a merchantman off ${pl_}.`, `${b.n} was seen near ${pl_}, guns run out.`, `${b.n} drank the Drowned Rat dry and sailed for ${pl_}.`], trader: [`${b.n} sold a full hold at ${pl_}.`, `${b.n} reports pirate sails near ${pl_}.`, `${b.n} is carrying iron and canvas towards ${pl_}.`], hunter: [`${b.n} collected a bounty near ${pl_}.`, `${b.n} is asking about wanted captains near ${pl_}.`, `${b.n} was seen cleaning her guns near ${pl_}.`] }[b.side];
    Chat.note(`⚓ Sea news: ${typeof King !== 'undefined' && King.name() && r > .78 ? King.news(pl_) : L[Math.floor(r * L.length)]}`) }

  /* ---------- hailing a bot that's sailing by ---------- */
  K.action = () => { if (!ready || pl.mode !== 'helm') return null; let best = null, bd = 55; for (const b of list) if (b.S && !b.fight && b.S.g.visible) { const d = Math.hypot(b.S.x - me.x, b.S.z - me.z); if (d < bd) { bd = d; best = b } } if (!best) return null; const b = best;
    return { l: b.side === 'trader' ? `Hail ${b.n} and trade` : `Hail ${b.n}`, f() { const line = b.say[Math.floor(Math.random() * b.say.length)]; toast(`${b.n}: “${line}”`); if (b.side === 'trader') { me.v = Math.min(me.v, 2); Trade.open({ k: 'outpost', name: `${b.n}’s hold` }) } else if (b.side === 'pirate' && Navy.marque()) setTimeout(() => engage(b), 1500) } } };

  /* ---------- on the chart, and in the sea menu ---------- */
  K.chart = (g, P, s) => { if (!ready) return; const T = now(); for (const b of list) { if (b.down > T) continue; const [x0, z0] = b.fight && b.S ? [b.S.x, b.S.z] : where(b), [x, y] = P(x0, z0); g.fillStyle = COL[b.side]; g.strokeStyle = '#06303b'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y - 10); g.lineTo(x + 8, y); g.lineTo(x, y + 10); g.lineTo(x - 8, y); g.closePath(); g.fill(); g.stroke(); if (Math.hypot(x0 - me.x, z0 - me.z) < 420) { g.font = '700 22px "Alegreya Sans",sans-serif'; g.fillStyle = '#fff'; g.lineWidth = 4; g.strokeText(b.n, x, y - 16); g.fillText(b.n, x, y - 16) } } };
  K.near = (n = 4) => { if (!ready) return []; const T = now(); return list.filter(b => b.down < T).map(b => { const [x, z] = b.fight && b.S ? [b.S.x, b.S.z] : where(b); return { b, d: Math.hypot(x - me.x, z - me.z), at: near_(x, z) } }).sort((a, c) => a.d - c.d).slice(0, n) };
  K.path = pts => route(pts, null); K.at = at; K.list = list; K.COL = COL; K.SIDE = SIDE;
  return K
})();
