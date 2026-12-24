'use strict';
/* Blockwake standing: your name with the Crown of Valemont and with the Brethren of the Coast.
   Deeds are recorded on the server, which works out your rank, so a rank shown next to a name can be trusted.
   Also here: donations to the Crown, convoy escorts, the Rookery's fence, and what each rank changes. */
const Standing = (() => {
  const K = {}, CR = ['outlaw', 'neutral', 'ally', 'commodore', 'lord'], BR = ['deckhand', 'buccaneer', 'captain', 'pirate_lord'];
  const CT = { outlaw: 'Outlaw', neutral: '', ally: 'Ally of the Crown', commodore: 'Commodore', lord: 'Lord of Valemont' }, BT = { deckhand: '', buccaneer: 'Buccaneer', captain: 'Captain of the Coast', pirate_lord: 'Pirate Lord' };
  let sv = null, busy = Promise.resolve(); const names = new Map(), want = new Set();
  const on = () => typeof Net !== 'undefined' && Net.signed && Net.signed();
  const cr = () => sv ? sv.crown_rank : 'neutral', br = () => sv ? sv.breth_rank : 'deckhand';
  K.crownAt = r => CR.indexOf(cr()) >= CR.indexOf(r); K.brethAt = r => BR.indexOf(br()) >= BR.indexOf(r); K.outlaw = () => cr() === 'outlaw'; K.me = () => sv;
  /* what each rank changes */
  K.feeK = () => ({ outlaw: 1.25, ally: .9, commodore: .8, lord: .7 })[cr()] || 1;
  K.payK = () => ({ commodore: 2.5, lord: 3 })[cr()] || 1;
  K.crownTrigger = () => K.outlaw() ? 1 : K.crownAt('ally') ? 3 : 2;
  K.pirateFriend = () => K.brethAt('buccaneer');
  K.fenceK = () => { const k = K.brethAt('captain') ? 1.4 : K.brethAt('buccaneer') ? 1.25 : 0; const kk = k && typeof Homes !== 'undefined' && Homes.hideout() ? k + .15 : k; return kk && typeof King !== 'undefined' ? kk + King.fenceK() : kk };

  /* ---------- titles beside names ---------- */
  const titleOf = (c, b) => { const ci = CR.indexOf(c), bi = BR.indexOf(b); if (c === 'outlaw' && bi < 1) return { t: 'Outlaw', c: '#ff8a78' }; if (ci >= 2 && ci - 1 >= bi) return { t: CT[c], c: '#8fb4ff' }; if (bi >= 1) return { t: BT[b], c: '#ff9b6a' }; return null };
  K.ranksOf = name => { if (on() && name === Net.name() && sv) return [sv.crown_rank, sv.breth_rank]; const r = names.get(name); if (!r) { K.title(name); return null } return r.r };
  K.rankOf = name => { if (on() && name === Net.name() && sv) return sv.crown_rank; const r = names.get(name); if (!r) { K.title(name); return null } return r.r[0] };
  K.title = name => { if (!name) return null; if (typeof King !== 'undefined' && King.is(name)) return King.title(name); if (on() && name === Net.name() && sv) return titleOf(sv.crown_rank, sv.breth_rank); const r = names.get(name); if (!r || performance.now() / 1000 - r.t > 90) want.add(name); return r ? titleOf(r.r[0], r.r[1]) : null };
  let askT = 2; async function ask() { if (!want.size || typeof Net === 'undefined' || !Net.call) return; const l = [...want].slice(0, 60); want.clear(); try { const r = await Net.call('ranks_of', { p_names: l }); for (const n of l) names.set(n, { r: r && r[n] || ["neutral", "deckhand"], t: performance.now() / 1000 }); if (window.Live) for (const p of Live.peers.values()) if (l.includes(p.name)) Live.paint(p) } catch (e) { } }

  /* ---------- deeds ---------- */
  const say = (a, b) => { const up = [CR.indexOf(b.crown_rank) > CR.indexOf(a.crown_rank) && CT[b.crown_rank], BR.indexOf(b.breth_rank) > BR.indexOf(a.breth_rank) && BT[b.breth_rank]].filter(Boolean); for (const t of up) { SFX.horn(); toast(`You are now ${/^[AEIOU]/.test(t) ? 'an' : 'a'} ${t}!`); if (window.Chat) Chat.note(`⚓ You rose to ${t}.`, true) } if (b.crown_rank === 'outlaw' && a.crown_rank !== 'outlaw') toast('The Crown has declared you an Outlaw. Crown captains will fire on sight.') };
  K.refresh = async () => { if (!on()) return; try { const b = await Net.call('my_standing'); if (sv) say(sv, b); sv = b } catch (e) { } };
  /* the server counts only so many deeds an hour (an honest-play limit, since it can't watch the fight). Deeds over the
     limit wait in your log, kept in your save, and are counted as the hour frees up, so grinding still earns every rank. */
  const HELD = { prey: ['The Brethren’s tally-keeper', 'prizes'], pirate: ['The Admiralty clerk', 'pirates sunk'], marque: ['The Admiralty clerk', 'contracts'], escort: ['The Admiralty clerk', 'escorts'], fort: ['The Admiralty clerk', 'fort victories'] };
  const held = () => { if (!Array.isArray(save.dq)) save.dq = []; return save.dq };
  const isCap = e => /counted enough/i.test(String(e && (e.message || e)));
  K.held = kind => held().filter(d => !kind || d.k === kind).length;
  K.deed = (kind, n = 0, again) => { if (!on()) return Promise.resolve(null); busy = busy.then(async () => { try { const b = await Net.call('record_deed', { p_kind: kind, p_n: Math.round(n) }); if (sv) say(sv, b); sv = b; return b } catch (e) { if (kind === 'donate') throw e; if (isCap(e) && HELD[kind] && !again) { const q = held(); if (q.length < 400) q.push({ k: kind, n: Math.round(n) }); try { store() } catch (_) { } const [who, what] = HELD[kind]; toast(`${who} is busy this hour. That one is held in your log and will count shortly (${K.held(kind)} ${what} waiting).`) } if (again) throw e; return null } }); return busy };
  /* every minute, try the oldest held deed; stop at the first that's still over the limit */
  let flushing = false; const flush = async () => { if (flushing || !on() || !held().length) return; flushing = true; let done = 0; try { while (held().length) { const d = held()[0]; try { await K.deed(d.k, d.n, true) } catch (e) { if (isCap(e)) break; } held().shift(); done++ } } finally { flushing = false; if (done) { try { store() } catch (_) { } toast(`Your log caught up: ${done} held deed${done > 1 ? 's' : ''} counted.${held().length ? ` ${held().length} still waiting.` : ''}`) } } };
  setInterval(flush, 60000); setTimeout(flush, 8000);
  K.onSunk = S => { if (!S || !FOE[S.foe]) return; const f = FOE[S.foe]; if (['raider', 'marauder', 'warlord', 'dread'].includes(S.foe)) K.deed('pirate'); else if (S.foe === 'trader' && !S.convoy || f.navy) K.deed('prey', ((f.val || [100, 200])[0] + (f.val || [100, 200])[1]) / 2 * (f.loot || 3)) };

  /* ---------- the navy office: donations and convoy escorts ---------- */
  let gift = 10000;
  K.port = (row, out) => { const job = () => { if (!convoy) { const dest = DESTS().filter(d => Math.hypot(d.x - me.x, d.z - me.z) > 400), d = dest[Math.floor(clock / 60) % dest.length], pay = escortPay(); out.push(row(`Escort a merchant to ${d.n}`, `A merchant ship sails with you to ${d.n}. Keep her afloat and stay close: pirates will come for her. Pays ${pay.toLocaleString()} gold${on() ? ' and Crown standing' : ''}.`, 'Take the job', false, () => startConvoy(d), 'escort')) } else out.push(row(`Escorting a merchant to ${convoy.d.n}`, 'Stay within 350 m of her. She waits for you if you fall behind.', 'Under way', true, () => { }, 'escort')) };
    if (!on()) { out.push(row('Standing with the Crown', 'Sign in to earn a rank with the Crown or the Brethren. Ranks are kept on the server, so everyone sees the real one.', 'Sign in', true, () => { }, 'stand')); job(); return }
    const m = sv || {}; out.push(row(`Your standing: ${CT[cr()] || 'Neutral'}${BT[br()] ? `, ${BT[br()]}` : ''}`, `Crown ${m.crown | 0}, Brethren ${m.breth | 0}. ${next()}`, 'Details', false, () => { closeM(); Ledger.menu() }, 'stand'));
    if (K.outlaw()) { out.push(row('The navy office', 'Outlaws get no contracts here. Sink pirates and pay your fines to win the Crown back.', 'Closed', true, () => { }, 'escort')); return }
    job();
    const max = Math.max(1000, Math.min(500000, Math.floor(purse() / 1000) * 1000)); gift = clamp(gift, 1000, max); const d = el('div', 'up'), t = el('div'), sl = document.createElement('input'), b = el('button', '', `Donate ${gift.toLocaleString()}`); sl.type = 'range'; sl.min = 1000; sl.max = max; sl.step = 1000; sl.value = gift; sl.setAttribute('aria-label', 'Donation to the Crown'); sl.oninput = () => { gift = +sl.value; b.textContent = `Donate ${gift.toLocaleString()}` }; b.disabled = purse() < 1000; b.dataset.id = 'donate';
    b.onclick = async () => { const g = gift; if (purse() < g) return; save.gold -= g; b.disabled = true; try { await K.deed('donate', g); SFX.coin(); toast(`The Crown thanks you for ${g.toLocaleString()} gold.`) } catch (e) { save.gold += g; toast(e.message) } store(); portUI() };
    t.append(el('b', '', 'Donate to the Crown'), el('small', '', `Every 10,000 gold raises your Crown standing by one. Lords must have given 100,000 in all. You’ve given ${(m.donated || 0).toLocaleString()}.`), sl); d.append(t, b); out.push(d) };
  function next() { const m = sv || {}; if (!K.crownAt('ally') && !K.outlaw()) return `Ally: complete ${Math.max(0, 3 - (m.marques | 0))} more letter${3 - (m.marques | 0) === 1 ? '' : 's'} of marque.`; if (cr() === 'ally') return `Commodore: ${Math.max(0, 10 - (m.contracts | 0))} more contracts, ${m.escorts ? 'escort done' : 'one convoy escort'}, and a week with no piracy.`; if (cr() === 'commodore') return `Lord: ${Math.max(0, 25 - (m.contracts | 0))} more contracts, ${Math.max(0, 100000 - (m.donated | 0)).toLocaleString()} more gold donated${m.fort ? '' : ', and a share in taking Blackrib Fort'}.`; if (cr() === 'lord') return 'You hold the highest rank the Crown gives.'; return 'Sink pirates and pay your fines to win the Crown back.' }
  K.next = next;

  /* ---------- convoy escorts ---------- */
  let convoy = null;
  const DESTS = () => [{ n: 'Saltmarsh Post', x: Outposts.list[0] ? Outposts.list[0].x * .96 : 980, z: Outposts.list[0] ? Outposts.list[0].z * .96 : 0 }, { n: 'Driftwood Wharf', x: Outposts.list[1] ? Outposts.list[1].x * .96 : -980, z: Outposts.list[1] ? Outposts.list[1].z * .96 : 0 }, { n: 'Port Sovereign', x: 0, z: 1060 }];
  const escortPay = () => Math.round((1200 + 450 * Math.min(4, Board.level())) * K.payK() / 50) * 50;
  function startConvoy(d) { if (convoy) return; const S = spawnFoe('trader'), from = [0, 130]; S.x = from[0]; S.z = from[1]; S.convoy = 1; S.once = 1; S.h = Math.atan2(d.x - S.x, d.z - S.z); S.setSail(1); S.g.visible = true; const R = Bots.path([from, [d.x, d.z]]); convoy = { S, d, R, s: 0, t0: clock, far: 0, raid: [.35, .7], pay: escortPay(), hp0: S.hy.hull }; wp = { x: d.x, z: d.z }; closeM(); toast(`The merchant ${S.name || 'brig'} is waiting at the harbour mouth. Lead her to ${d.n}.`); SFX.horn() }
  function endConvoy(ok, why) { const c = convoy; if (!c) return; convoy = null; const i = foes.indexOf(c.S); if (i >= 0) foes.splice(i, 1); c.S.gone = true; c.S.g.visible = false; if (ok) { save.gold += c.pay; SFX.coin(); K.deed('escort'); toast(`The merchant made it to ${c.d.n}. The Crown pays ${c.pay.toLocaleString()} gold.`); if (window.Chat) Chat.note(`⚓ Convoy delivered to ${c.d.n}.`) } else toast(why); store() }
  K.convoyStep = (S, dt) => { const c = convoy; if (!c || c.S !== S) { S.gone = true; return true } if (S.dead || S.hy.hull < c.hp0 * .3) { endConvoy(false, 'The merchant went down. The escort failed.'); return true }
    const d = Math.hypot(S.x - me.x, S.z - me.z); c.far = d > 900 ? c.far + dt : 0; if (c.far > 60 || clock - c.t0 > 1800) { endConvoy(false, 'You left the merchant behind. The escort failed.'); return true }
    const sp = d < 350 && !me.dead ? 5.2 : 0; c.s = Math.min(c.R.L, c.s + sp * dt); const [x, z] = Bots.at(c.R, c.s), [ax, az] = Bots.at(c.R, Math.min(c.R.L, c.s + 20)); S.x = x; S.z = z; if (Math.hypot(ax - x, az - z) > .5) S.h = Math.atan2(ax - x, az - z); S.v = sp; S.setSail(sp ? 1 : .2); S.ride(dt);
    if (c.raid.length && c.s / c.R.L > c.raid[0]) { c.raid.shift(); const n = 1 + (Board.level() >= 3 ? 1 : 0); for (let k = 0; k < n; k++) { const P = spawnFoe(Math.random() < .5 ? 'raider' : 'marauder'), [fx, fz] = Bots.at(c.R, Math.min(c.R.L, c.s + 230)), a = Math.random() * TAU; P.x = fx + Math.cos(a) * 60; P.z = fz + Math.sin(a) * 60; P.seek = 1; P.once = 1; P.angry = clock + 120 } toast('Pirate sails! They’re after the merchant.'); SFX.horn() }
    if ((c.hitT = (c.hitT || 0) - dt) < 0) { c.hitT = 1.6; for (const P of foes) if (P !== S && !P.gone && !P.dead && P.foe !== 'trader' && Math.hypot(P.x - S.x, P.z - S.z) < 75) { const i = S.t.findIndex((t, j) => t && j % 7 === Math.floor(Math.random() * 7)); if (i >= 0) S.hit(i, .9, null); puff(S.x, 3, S.z, rr(2), 2, rr(2), .5, 1.6, [.3, .3, .3], -.3, .6); noise(1800, 100, .3, .25 * clamp(1 - Math.hypot(S.x - me.x, S.z - me.z) / 300, 0, 1)) } }
    if (c.s >= c.R.L - 1 || Math.hypot(S.x - c.d.x, S.z - c.d.z) < 45) endConvoy(true); return true };
  K.convoy = () => convoy; K._dbg = () => [[...names.entries()].map(([k, v]) => k + ":" + v.r + "@" + Math.round(performance.now() / 1000 - v.t)).join(" "), [...want].join(), Math.round(askT)];

  /* ---------- the Rookery's fence ---------- */
  K.action = () => { if (pl.mode !== 'land' || typeof Lands === 'undefined') return null; const B = Lands.at.rook; if (Math.hypot(pl.p.x - (B.x + 12), pl.p.z - (B.z + 14)) > 7) return null; const v = loot.reduce((a, l) => a + l.v, 0), k = K.fenceK();
    if (!k) return { l: 'Talk to the fence', f: () => toast('The fence: “I don’t know you. Sink five honest ships and we’ll talk.”') };
    return { l: v ? `Fence ${loot.length} loot for ${Math.round(v * k).toLocaleString()} gold (+${Math.round((k - 1) * 100)}%)` : 'The fence has nothing to buy from you', f() { if (!v) return; save.gold += Math.round(v * k); loot = []; SFX.coin(); toast('No questions asked.'); store() } } };

  /* ---------- the sea menu ---------- */
  K.menu = (h, grid, out) => { h('Your standing'); if (!on()) { out.push(el('p', 'gs', 'Sign in to earn a rank with the Crown or the Brethren of the Coast.')); return } const m = sv || {}; grid([['With the Crown', `${CT[cr()] || 'Neutral'} (${m.crown | 0})`], ['With the Brethren', `${BT[br()] || 'Deckhand'} (${m.breth | 0})`], ['Letters of marque, contracts, escorts', `${m.marques | 0}, ${m.contracts | 0}, ${m.escorts | 0}`], ['Pirates sunk, prizes taken, plunder', `${m.pirates | 0}, ${m.prey | 0}, ${(m.plunder || 0).toLocaleString()}`], ...(K.held() ? [['Held in your log', `${K.held()} waiting, counted as the hour frees up (20 an hour)`]] : []), ...(convoy ? [['Convoy', `to ${convoy.d.n}, ${Math.round(100 * convoy.s / convoy.R.L)}% of the way`]] : [])]); out.push(el('p', 'gs', next())) };

  let peerT = 20; K.step = dt => { if ((peerT -= dt) < 0) { peerT = 60; if (window.Live) for (const p of Live.peers.values()) if (p.name) want.add(p.name) } if ((askT -= dt) < 0) { askT = 3; ask() } if (on() && !sv && !K.asked) { K.asked = true; K.refresh() } if (!on()) { sv = null; K.asked = false } };
  setInterval(() => { if (on()) K.refresh() }, 300000);
  return K
})();
