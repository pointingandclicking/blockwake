'use strict';
/* Blockwake isles: who owns which island. The server keeps the deeds; everyone nearby sees the settlements. Also the sea chart's island details. */
window.Isles = (() => {
  const I_ = {}, M_ = new Map(), FACE = { jetty: 'Jetty', roads: 'Roads' }; let sig = '', busy = false, hailed = null, tried = new Set(), t0 = 0; I_.all = M_;
  const NEW_ = /find the function|does not exist|schema cache/i; // the online database hasn't had 0006_isles.sql yet: deeds stay on this device until it has
  const signed = () => Net.signed(), free = id => !M_.has(id) || M_.get(id).mine, clean = o => o && Number.isInteger(o.isle) && o.isle > 0 && islands[o.isle] && typeof o.name === 'string' ? { id: o.isle, tag: String(o.tag), name: o.name.slice(0, 24), crew: typeof o.crew === 'string' ? o.crew : null, built: (Array.isArray(o.built) ? o.built : []).filter(k => BB[k]).slice(0, 14), guest: clamp(o.guest | 0, 0, 2), mine: !!o.mine || o.tag === Live.tag, mate: !!o.mate, flag: Flags.ok(o.flag), deco: Decor.clean(o.deco), hasD: Array.isArray(o.deco), title: typeof o.title === 'string' ? o.title.slice(0, 24) : '', skin: SKINS[o.skin] ? o.skin : 0, track: clamp(o.track | 0, 0, 20), worth: clamp(+o.worth || 0, 0, 9999999), likes: clamp(o.likes | 0, 0, 1e6), rev: o.rev | 0, on: !!o.on, partyEnd: +o.party > 0 ? Date.now() + Math.min(600, +o.party) * 1000 : 0 } : null;
  // Someone else's claim on an island, or null when it's yours or nobody's
  I_.owner = id => { const o = M_.get(id); return o && !o.mine && !(save.isle && save.isle.id === id) ? o : null }; I_.taken = id => !!I_.owner(id);
  I_.refresh = async () => { if (!Net.on) return; try { const l = await Net.ask('isles'); if (!Array.isArray(l)) return; const old = new Map(M_); M_.clear(); for (const q of l) { const o = clean(q); if (o) { const w = old.get(o.id); if (w && w.tag === o.tag) { o.deco = w.deco; o.view = w.view; o.got = w.got; if (w.partyEnd > o.partyEnd && w.partyEnd - o.partyEnd < 15000) o.partyEnd = w.partyEnd } else o.deco = seen[o.tag] && seen[o.tag][0] === o.id ? Decor.clean(seen[o.tag][1]) : []; M_.set(o.id, o) } } if (modal === 'chart') chart() } catch (e) { } };
  I_.got = m => { const o = clean(m); if (!o) return; for (const [k, v] of M_) if (v.tag === o.tag && k !== o.id) M_.delete(k); const was = M_.get(o.id); if (was) { o.mate = was.mate && was.tag === o.tag; if (was.tag === o.tag) for (const k of ['deco', 'view', 'got', 'title', 'skin', 'track', 'worth', 'likes', 'rev', 'on', 'partyEnd']) o[k] = was[k] } o.mine = o.tag === Live.tag; M_.set(o.id, o); if (!was && !o.mine) toast(`${o.name} has claimed ${islands[o.id].name}`); if (modal === 'chart') chart() };

  // A captain nearby telling you about their island directly. The server's word beats it
  let seen = {}; try { const q = JSON.parse(localStorage.getItem('blockwake.deco')); if (q && typeof q === 'object') seen = q } catch (e) { } // decorations you've seen on other islands, so they're still there when the owner isn't
  I_.hint = m => { const o = clean(m), was = o && M_.get(o.id); if (was && was.tag === o.tag) { if (o.hasD && JSON.stringify(was.deco) !== JSON.stringify(o.deco)) { was.deco = o.deco; seen[o.tag] = [o.id, o.deco]; try { localStorage.setItem('blockwake.deco', JSON.stringify(Object.fromEntries(Object.entries(seen).slice(-12)))) } catch (e) { } } if (o.flag) was.flag = o.flag } if (!o || was && (was.tag !== o.tag || !was.hint)) return; o.hint = true; M_.set(o.id, o) };

  // Fetch one island's decorations and guest book
  const loading = new Set(); I_.load = async id => { if (loading.has(id) || !Net.on) return; loading.add(id); try { const v = await Net.ask('isle_view', { p_isle: id }), o = M_.get(id); if (v && o && v.tag === o.tag) { o.got = v.rev; o.rev = Math.max(o.rev || 0, v.rev); o.title = v.title || ''; o.skin = SKINS[v.skin] ? v.skin : 0; o.track = v.track | 0; o.worth = v.worth | 0; o.likes = v.likes | 0; o.view = { likes: v.likes | 0, visits: v.visits | 0, liked: !!v.liked, worth: v.worth | 0, book: Array.isArray(v.book) ? v.book.slice(0, 12) : [] }; const d = Decor.unpack(v.deco); if (v.rev && JSON.stringify(d) !== JSON.stringify(o.deco)) o.deco = d; const s = save.isle; if (s && s.id === id && o.mine && s.fresh) { delete s.fresh; s.deco = d; s.title = o.title; s.skin = o.skin; s.track = o.track; if (o.skin) s.skins = [...new Set([0, ...(s.skins || []), o.skin])]; raise(); store() } } } catch (e) { const o = M_.get(id); if (o) o.got = o.rev } loading.delete(id) };
  I_.dressed = m => { const o = m && M_.get(m.isle); if (o && o.tag === m.tag && !o.mine) o.rev = Math.max(o.rev || 0, m.rev | 0) };

  /* ---------- your own deed ---------- */
  const move = id => { const s = save.isle, w = save.works; clearPlace(id); s.id = id; if (w && w.phase === 'sail') { w.x = HOME.x; w.z = HOME.z } if (SPAWN[0] !== 4) berthPort(true); raise(); store(); if (window.Casino) Casino.sync().catch(() => { }) };
  const clearPlace = id => { drop(id); if (estates['n' + id]) raise('n' + id, null, null); if (estates.guest && estates.guest.I.id === id) raise('guest', null); marks.filter(m => m.I.id === id).forEach(m => { scene.remove(m.m); marks.splice(marks.indexOf(m), 1); addMark() }) }; I_.clearPlace = clearPlace;
  const near = id => DEEDS.map(d => d[0]).filter(k => k !== id).sort((a, b) => Math.hypot(islands[a].x - islands[id].x, islands[a].z - islands[id].z) - Math.hypot(islands[b].x - islands[id].x, islands[b].z - islands[id].z));
  I_.sync = async () => {
    if (busy || !signed()) return; const s = save.isle; busy = true; try {
      if (!s) { const o = [...M_.values()].find(o => o.mine); if (o && !save.isle) { save.isle = { id: o.id, b: o.built.slice(), bank: 0, guest: o.guest, deco: [], fresh: 1 }; raise(); store(); I_.load(o.id); toast(`${islands[o.id].name} is still yours`) } return }
      const k = s.id + s.b.join() + (s.guest || 0) + Flags.ok(save.flag); if (k === sig && performance.now() - t0 < 6e5) return; const from = s.id, r = await Net.call('isle_claim', { p_isle: s.id, p_built: s.b, p_guest: s.guest || 0, p_else: near(s.id), p_flag: Flags.ok(save.flag) || 'none' }); if (save.isle !== s) return; sig = k; t0 = performance.now();
      if (r && Number.isInteger(r.isle) && r.isle !== s.id) { move(r.isle); sig = ''; I_.note = `${r.by ? `${r.by} already owns ${islands[from].name}, so y` : 'Y'}our settlement is now on ${islands[r.isle].name}, with everything you built.`; toast(I_.note); setTimeout(() => toast(I_.note), 5000) } else if (r && r.isle === null) toast(`Every island is taken, so you’re sharing ${islands[s.id].name} with ${r.by}`)
      await I_.refresh()
    } catch (e) { } finally { busy = false }
  };
  // Buying: the server has to agree that it's free before any gold changes hands
  I_.buy = async id => { if (signed()) { let r; try { r = await Net.call('isle_claim', { p_isle: id, p_built: [], p_guest: 0 }) } catch (e) { if (NEW_.test(e.message)) return id; throw e } if (r.isle !== id) id = r.isle } return id };
  I_.login = async () => { await I_.refresh(); await I_.sync() };

  /* ---------- settlements in the world ---------- */
  const drop = id => { if (estates['o' + id]) raise('o' + id, null, null) };
  const d_ = (I, h) => Math.hypot(I.x - h.x, I.z - h.z);
  setInterval(() => { // at most one island goes up per tick, so there's no stutter
    if (!me || mode === 'title' || document.hidden) return; if (signed()) I_.sync(); const h = here(); let did = false;
    for (const I of islands) { if (!I.id) continue; const o = I_.owner(I.id), k = 'o' + I.id; if (o && d_(I, h) < 700 && (o.got ?? 0) !== (o.rev || 0)) I_.load(I.id); const E = estates[k], d = Math.hypot(I.x - h.x, I.z - h.z), other = estates.guest && estates.guest.I === I || estates.me && estates.me.I === I, s = o && o.built.join() + '|' + o.flag; if (E && (!o || other || d > 900)) { drop(I.id); continue } if (o && (o.built.length || o.flag || o.deco.length) && !other && d < 640 && !did && (!E || E.sig !== s)) { did = true; if (estates['n' + I.id]) raise('n' + I.id, null, null); raise(k, { id: I.id, b: o.built.filter(q => q !== 'casino' || true), name: o.name }, null); estates[k].sig = s; estates[k].deco = o.deco; for (const m of marks) if (m.I === I) { m.g = ground(m.x, m.z); m.m.position.y = m.g } }
      else if (E && o && E.deco !== o.deco) { E.deco = o.deco; Decor.build(E) }
      // their casino opens its doors to you when you get close
      if (o && d < I.R + 130 && o.built.includes('casino') && !other && signed() && window.Casino && !tried.has(I.id)) { tried.add(I.id); setTimeout(() => tried.delete(I.id), 60000); Casino.at(o.name, I.id) } }
    if (!did) Trade.raiseCamps(h);
    const q = islandAt(h.x, h.z, 55), o = mode === 'sea' && q && q.id ? I_.owner(q.id) : null; if (o !== hailed && (!o || !hailed || o.id !== hailed.id)) { hailed = o; if (o) toast(I_.welcome(o) ? `${Show.name(islands[o.id])}, home of ${o.name}.${o.worth ? ` Worth ${o.worth.toLocaleString()} gold.` : ''} You’re welcome here, and nobody can fight.` : `${islands[o.id].name}, home of ${o.name}. They’re not taking visitors.`) }
  }, 900); setInterval(() => { if (!document.hidden) I_.refresh() }, 90000);
  I_.mode = o => { const p = window.Live && Live.peers.get(o.tag); return p && p.isle && p.isle.id === o.id ? p.isle.g : o.guest }; I_.welcome = (o, p) => { const g = I_.mode(o); return g === 0 || g === 1 && (p ? !!o.crew && p.crewName === o.crew : o.mate) };

  /* ---------- the chart ---------- */
  const COL = ['#e0574f', '#4f8fe0', '#4fb56a', '#b46be0', '#e8a53a', '#5c6270', '#35b3bd', '#c98b52'], hash = t => [...String(t)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), colour = o => COL[hash(o.tag) % 8]; I_.colour = colour;
  I_.at = (x, z) => islands.find(I => Math.hypot(I.x - x, I.z - z) < I.R + 26);
  I_.about = I => { const o = I_.owner(I.id), my = save.isle && save.isle.id === I.id, b = my ? save.isle.b : o ? o.built : [], d = Math.round(Math.hypot(I.x - here().x, I.z - here().z)), deed = DEEDS.find(q => q[0] === I.id), list = b.filter(k => k !== 'roads').map(k => BB[k].n.toLowerCase()); return { name: window.Show ? Show.name(I) : I.name, who: I.id === FORT ? Fort.about() : !I.id ? 'The harbour. Safe water, a shipyard and the bank.' : my ? 'Your island' : o ? `Home of ${o.name}${o.crew ? ` of ${o.crew}` : ''}` : `Unclaimed. The deed is ${deed[1].toLocaleString()} gold at Harbour Rest.`, built: !I.id || I.id === FORT ? '' : list.length ? 'Built: ' + list.join(', ') + '.' : my || o ? 'Nothing built yet.' : '', door: my ? ['Everyone’s welcome.', 'Your crew is welcome.', 'No visitors.'][save.isle.guest || 0] : o ? (I_.welcome(o) ? 'You’re welcome there.' : 'No visitors.') : '', dist: `${d} m away` } };
  return I_
})();
