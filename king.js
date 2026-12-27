'use strict';
/* Blockwake: the Pirate King and fights over the outposts.
   The King is crowned each week by plunder (the server keeps the board). Perks: the title, a black-and-gold banner, a
   better fence price, no hideout raids, and Brethren bots who come two at a time. The catch: the Crown always has a
   bounty hunter out for the King, and any Lord who sinks the King collects 50,000 gold.
   Outposts: Saltmarsh Post and Driftwood Wharf can be held by a Brethren Captain or Crown Commodore and up. Anchor
   alongside and hold for 90 seconds; a defender from the holder's side comes, and the clock stops while it's afloat or
   while a captain of the holder's side is close by. Holders collect tolls, and their side gets better prices there. */
const King = (() => {
  const K = {}, SIDE = { crown: 'the Crown', brethren: 'the Brethren' }, NEED = 90;
  let board = null, boardT = 2, posts = [], postT = 1, seen = {}, claim = null, hunterT = 240, G = null, sig = '';
  const on = () => typeof Net !== 'undefined' && Net.signed && Net.signed(), fmt = n => Math.round(n).toLocaleString();
  K.name = () => board && board.king || null;
  K.is = name => !!name && name === K.name();
  K.isMe = () => on() && K.is(Net.name());
  K.board = () => board;
  K.title = name => K.is(name) ? { t: 'Pirate King', c: '#ffd27a' } : null;

  async function refreshBoard() { if (!on()) return; try { const b = await Net.call('pirate_board'); const was = board && board.king; board = b; if (b.king && b.king !== was && was !== undefined) { if (K.isMe()) { toast('You are the Pirate King! Every pirate drinks to you, and every Lord wants your head.'); SFX.horn() } } } catch (e) { } }
  async function refreshPosts() { if (!on()) return; try { const l = await Net.call('outposts_list'); posts = l || [];
      for (const p of posts) { const o = Outposts.list[p.id], key = p.id + ':' + (p.contested_at || ''); if (p.holder && p.holder === Net.name() && p.contested_by && p.contested_by !== Net.name() && !seen[key]) { seen[key] = 1; toast(`${p.contested_by} is trying to take ${o ? o.n : 'your outpost'}! Get there and stop them.`); SFX.horn(); if (window.Chat) Chat.note(`⚔ ${p.contested_by} is trying to take ${o ? o.n : 'your outpost'}.`) } } } catch (e) { } }

  /* ---------- the King's perks and troubles ---------- */
  K.fenceK = () => K.isMe() ? .1 : 0;
  K.noRaid = () => K.isMe();
  K.aides = () => K.isMe() ? 2 : 1;
  K.news = where => { const k = K.name(); return [`The Pirate King, ${k}, was seen near ${where}.`, `Lords are drinking to the head of ${k}, the Pirate King.`, `Every Rookery tavern toasts ${k}, the Pirate King.`][Math.floor(Math.random() * 3)] };
  K.sankPeer = async name => { if (!K.is(name)) return; Navy.add(-18); if (!(typeof Standing !== 'undefined' && Standing.crownAt('lord'))) { toast(`You sank ${name}, the Pirate King! Only a Lord can claim the Crown’s bounty, but the Brethren will remember.`); return } try { const v = await Net.call('king_bounty', { p_name: name }); save.gold += v; store(); SFX.coin(); SFX.horn(); toast(`You sank the Pirate King! The Crown pays you ${fmt(v)} gold.`); if (window.Chat) Chat.note(`👑 You sank ${name}, the Pirate King, and claimed the Crown’s bounty.`); Standing.refresh() } catch (e) { toast(e.message) } };
  function hunter(dt) { if (!K.isMe() || mode !== 'sea' || me.dead || haven() || clock < quiet) return; if ((hunterT -= dt) > 0) return; hunterT = 420; if (foes.some(S => S.bounty && !S.gone && !S.dead)) return; const S = spawnFoe('bounty'); S.bounty = 1; S.seek = 1; S.once = 1; S.angry = clock + 600; SFX.horn(); toast('The Crown has sent a bounty hunter after the Pirate King.') }

  /* the King's plunder board, read at the Rookery's throne notice */
  K.fill = () => { const B = $('loreB'); if (!B) return; const d = el('div', 'gs'); d.style.marginTop = '12px'; if (!on() || !board) { d.textContent = 'Sign in to see this week’s plunder board.'; B.append(d); return } const left = Date.parse(board.resets) - Date.parse(board.now), h = Math.max(0, Math.floor(left / 36e5));
    d.append(el('b', '', board.king ? `The Pirate King this week: ${board.king}` : 'No King this week. The throne is empty.'), el('p', '', `This week’s plunder. The Pirate Lord at the top when the week turns (Monday, midnight Eastern) is crowned, in ${h >= 24 ? Math.floor(h / 24) + ' days ' : ''}${h % 24} hours.`));
    const ol = el('ol'); for (const r of board.top) ol.append(el('li', '', `${r.name}: ${fmt(r.plunder)} gold`)); if (!board.top.length) ol.append(el('li', '', 'Nobody has plundered anything yet this week.')); d.append(ol, el('small', '', `Your plunder this week: ${fmt(board.mine)} gold. Plunder counts from robbing traders, navy ships and convoys, and the Royal Treasury.`)); B.append(d) };

  /* ---------- outposts: what they look like ---------- */
  const post = i => posts.find(p => p.id === i) || null;
  function label(t, s, c) { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 112; const x = cv.getContext('2d'); x.textAlign = 'center'; x.lineWidth = 8; x.strokeStyle = '#06303b'; x.fillStyle = '#fff'; x.font = '700 40px "Alegreya Sans",sans-serif'; x.strokeText(t, 256, 46); x.fillText(t, 256, 46); x.font = '600 28px "Alegreya Sans",sans-serif'; x.fillStyle = c; x.strokeText(s, 256, 92); x.fillText(s, 256, 92); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false })); sp.scale.set(14, 3, 1); return sp }
  /* the holder's own colour and flag, the same ones their island and held places use */
  const capHex = n => window.Isles && Isles.colourOf ? Isles.colourOf(n) : '#ff9b6a', capRGB = n => { const c = new THREE.Color(capHex(n)); return [c.r, c.g, c.b] };
  const capFlag = n => { try { if (n && Net.name && n === Net.name()) return Flags.ok(save.flag); for (const o of Isles.all.values()) if (o.name === n && o.flag) return o.flag; for (const q of Live.peers.values()) if (q.name === n && q.flag) return Flags.ok(q.flag) } catch (e) { } return '' };
  function drawPosts() { const s = posts.map(p => p.id + (p.holder || '') + (p.side || '') + (p.holder ? capHex(p.holder) + capFlag(p.holder).slice(-8) : '')).join(); if (s === sig && G) return; sig = s; if (G) { scene.remove(G); G.traverse(o => { if (o.material && o.material.map) o.material.map.dispose() }) } G = new THREE.Group(); scene.add(G); const b = bucket();
    Outposts.list.forEach((o, i) => { const p = post(i), x = o.x + 9.5, z = o.z + 6, col = p && p.holder ? capRGB(p.holder) : [.85, .83, .78], trim = p && p.side === 'crown' ? [.92, .74, .3] : p && p.side ? [.06, .06, .06] : [.6, .58, .55], fl = p && p.holder ? capFlag(p.holder) : '';
      box(b, x - .15, 1.9, z - .15, x + .15, 15, z + .15, 1, [.3, .22, .15]); if (fl) { const m = new THREE.Mesh(flagGeo, Flags.mat(fl)); m.position.set(x + .15, 14.6, z); m.scale.setScalar(3.4); G.add(m) } else for (let k = 0; k < 4; k++) box(b, x + .15, 11.4 + k * .8, z - .06, x + 5.5 - k * .35, 12.2 + k * .8, z + .06, 16, k === 1 ? trim : col);
      const l = p && p.holder ? label(`Held by ${p.holder}`, `for ${SIDE[p.side]}`, capHex(p.holder)) : label('Unclaimed', 'Captains and Commodores may claim it', '#ffd27a'); l.position.set(o.x, 19, o.z); G.add(l) }); G.add(new THREE.Mesh(geo(b), M.solid)) }
  K.chart = (g, P) => { Outposts.list.forEach((o, i) => { const p = post(i); if (!p || !p.side) return; const [x, y] = P(o.x, o.z); g.strokeStyle = p.holder ? capHex(p.holder) : p.side === 'crown' ? '#8fb4ff' : '#ff6a5a'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, 22, 0, TAU); g.stroke() }) };
  /* better prices there for the holder's side, worse for the other side: -1, 0 or 1 */
  K.fx = name => { const i = Outposts.list.findIndex(o => o.n === name), p = post(i); if (!p || !p.side) return 0; const mine = mySides(); return mine.includes(p.side) ? 1 : mine.length ? -1 : 0 };
  const mySides = () => typeof Standing === 'undefined' ? [] : [...(Standing.crownAt('commodore') ? ['crown'] : []), ...(Standing.brethAt('captain') ? ['brethren'] : [])];
  const sideOfName = name => { if (typeof Standing === 'undefined' || !Standing.ranksOf) return null; const r = Standing.ranksOf(name); if (!r) return null; return ['commodore', 'lord'].includes(r[0]) ? 'crown' : ['captain', 'pirate_lord'].includes(r[1]) ? 'brethren' : null };

  /* ---------- outposts: the harbourmaster's window ---------- */
  K.panel = o => { const i = Outposts.list.indexOf(o), p = post(i), L = $('homeL'), rows = [], say = t => { $('homeMsg').textContent = t }, row = (t, s, btn, f, off, go) => { const d = el('div', 'up'), a = el('div'), b = el('button', go ? 'go' : '', btn); a.append(el('b', '', t), el('small', '', s)); b.disabled = !!off; b.onclick = f; d.append(a, b); rows.push(d) };
    $('homeT').textContent = o.n; row('Trade here', 'Buy and sell goods, and sell your loot.', 'Trade', () => { closeM(); Trade.open({ k: 'outpost', name: o.n }) }, false, true);
    const mineP = p && p.holder && on() && p.holder === Net.name(), prot = p && p.protected_until && Date.parse(p.protected_until) > Date.parse(p.now);
    if (mineP) { row(`You hold ${o.n} for ${SIDE[p.side]}`, 'Tolls build up at 1,000 gold an hour, up to a day’s worth. Your side gets 10% better prices here.', 'Collect tolls', async () => { try { const v = await Net.call('outpost_toll', { p_id: i }); save.gold += v; store(); SFX.coin(); say(v ? `Collected ${fmt(v)} gold in tolls.` : 'Nothing to collect yet.') } catch (e) { say(e.message) } });
      row('Give it up', 'Leave the post unclaimed.', 'Give it up', async () => { try { await Net.call('outpost_leave', { p_id: i }); await refreshPosts(); closeM(); toast(`You gave up ${o.n}.`) } catch (e) { say(e.message) } }) }
    else { const sides = mySides().filter(sd => !(p && p.side === sd && p.holder)); if (!on()) say('Sign in to claim outposts.'); else if (!mySides().length) say('Only Brethren Captains and Crown Commodores, or higher, may claim an outpost.'); else if (prot) say(`Newly taken by ${p.holder}. It can be claimed again in ${Math.ceil((Date.parse(p.protected_until) - Date.parse(p.now)) / 6e4)} minutes.`); else if (claim) say('You’re already claiming a post.'); else say(p && p.holder ? `Held by ${p.holder} for ${SIDE[p.side]}. Claiming it brings a defender from their side, and the clock stops while it’s afloat or while their captains are near.` : 'Unclaimed. Hold it to collect tolls and give your side better prices here.');
      for (const sd of sides) row(`Claim it for ${SIDE[sd]}`, `Stay anchored alongside for ${NEED} seconds. Holding a post earns standing with ${SIDE[sd]}.`, 'Claim', async () => { try { await Net.call('outpost_start', { p_id: i, p_side: sd }); closeM(); startClaim(o, i, sd, p) } catch (e) { say(e.message) } }, !on() || prot || !!claim) }
    L.replaceChildren(...rows); $('homeG').textContent = `${fmt(save.gold)} gold`; open_('homeM') };
  K.hasPanel = () => on();

  /* ---------- outposts: claiming one ---------- */
  function startClaim(o, i, side, p) { claim = { o, i, side, t: 0, real: 0, def: null, tick: 0 }; SFX.horn(); toast(`You run up your colours at ${o.n}. Hold for ${NEED} seconds.`);
    if (p && p.holder) { const kind = p.side === 'crown' ? 'frigate' : 'marauder', S = spawnFoe(kind), a = Math.random() * TAU; S.x = o.x + Math.sin(a) * 240; S.z = o.z + Math.cos(a) * 240; S.seek = 1; S.once = 1; S.angry = clock + 900; claim.def = S; toast(`A ${p.side === 'crown' ? 'navy frigate' : 'pirate marauder'} is coming to defend ${p.holder}’s post!`) } }
  function claimStep(dt) { if (!claim) return; const c = claim, d = Math.hypot(me.x - c.o.x, me.z - c.o.z); c.real += dt; if (me.dead || mode !== 'sea' || d > 80 || c.real > 540) { claim = null; toast(me.dead ? 'Your claim died with your ship.' : d > 80 ? `You left ${c.o.n}. The claim is off.` : 'The claim took too long.'); return }
    const p = post(c.i), defUp = c.def && foes.includes(c.def) && !c.def.dead && !c.def.gone && Math.hypot(c.def.x - c.o.x, c.def.z - c.o.z) < 420, guard = p && p.holder && window.Live && [...Live.peers.values()].find(q => q.S && Math.hypot(q.S.x - c.o.x, q.S.z - c.o.z) < 150 && (q.name === p.holder || sideOfName(q.name) === p.side)), paused = defUp || !!guard;
    if (!paused) c.t += dt; if ((c.tick -= dt) < 0) { c.tick = 10; toast(paused ? `Claim paused: ${defUp ? 'sink the defender first' : `${guard.name} is defending the post`}. ${Math.ceil(NEED - c.t)} s to go.` : `Claiming ${c.o.n}: ${Math.ceil(NEED - c.t)} s to go.`) }
    if (c.t >= NEED && c.real >= 82) { claim = null; Net.call('outpost_claim', { p_id: c.i, p_side: c.side }).then(l => { posts = l; SFX.horn(); SFX.coin(); toast(`${c.o.n} is yours, for ${SIDE[c.side]}! It’s protected for two hours.`); if (window.Chat) Chat.note(`⚑ You took ${c.o.n} for ${SIDE[c.side]}.`); if (typeof Standing !== 'undefined') Standing.refresh() }).catch(e => toast(e.message)) } }
  K.claiming = () => claim && { n: claim.o.n, left: Math.ceil(NEED - claim.t) };

  K.step = dt => { if (mode !== 'sea') return; if ((boardT -= dt) < 0) { boardT = 120; refreshBoard() } if ((postT -= dt) < 0) { postT = 30; refreshPosts() } if (Outposts.list.length) drawPosts(); if (G) G.visible = pl.mode !== 'room'; hunter(dt); claimStep(dt) };
  K.menu = (h, grid) => { const rows = []; if (board && board.king) rows.push(['Pirate King', board.king + (K.isMe() ? ' (you!)' : '')]); if (board) rows.push(['Your plunder this week', `${fmt(board.mine)} gold`]); for (const p of posts) { const o = Outposts.list[p.id]; if (o) rows.push([o.n, p.holder ? `${p.holder}, for ${SIDE[p.side]}` : 'unclaimed']) } if (claim) rows.push(['Claiming', `${claim.o.n}, ${Math.ceil(NEED - claim.t)} s to go`]); if (rows.length) { h('The King and the outposts'); grid(rows) } };
  K.force = () => { boardT = 0; postT = 0 };
  K._dbg = () => ({ board, posts, claim: claim && { t: claim.t, real: claim.real, def: !!claim.def } });
  return K
})();
