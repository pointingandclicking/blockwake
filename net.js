'use strict';
/* Blockwake online: sign-in, cloud saves, crews, invites and leaderboards. The game works without any of it. */
const Net = (() => {
  const cfg = window.BLOCKWAKE || {}, on = !!(cfg.url && cfg.key && window.supabase), JK = 'blockwake.join', LABEL = { discord: 'Discord', google: 'Google', github: 'GitHub', twitch: 'Twitch' };
  let sb = null, user = null, captain = null, crew = null, boards = null, tabN = 'ranks', view = 'crewsWeek', dirty = false, busy = false, pendingCloud = null, synced = false, lastGold = null, loadedFor = null, invite = null;
  let bootTs = 0; try { bootTs = JSON.parse(localStorage.getItem(SK))?.ts || 0 } catch (e) { }
  save.earned = save.earned || 0;

  // Lifetime gold earned: every rise in the purse counts, spending doesn't lower it
  setInterval(() => { if (!me) return; if (lastGold !== null && save.gold > lastGold) { save.earned += save.gold - lastGold; dirty = true } lastGold = save.gold }, 400);
  const base = store; store = () => { save.ts = Date.now(); if (user && synced) save.uid = user.id; base(); dirty = true };

  const rpc = async (fn, args) => { const { data, error } = await sb.rpc(fn, args); if (error) throw new Error(/fetch|network/i.test(error.message) ? 'Can’t reach the server. Try again in a moment.' : error.message); return data };
  const home = () => location.origin + location.pathname, link = () => `${home()}#join-${crew.code}`;
  const readInvite = () => { const m = /^#join-([A-Za-z0-9]{6,20})$/.exec(location.hash); if (m) { try { localStorage.setItem(JK, m[1].toUpperCase()) } catch (e) { } invite = m[1].toUpperCase(); history.replaceState(null, '', location.pathname) } else try { invite = localStorage.getItem(JK) } catch (e) { } };
  const dropInvite = () => { invite = null; try { localStorage.removeItem(JK) } catch (e) { } };

  async function push(force) { if (!on || !user || !captain || !synced || busy || !dirty && !force) return; busy = true; dirty = false; try { save.uid = user.id; save.ts = save.ts || Date.now(); await rpc('save_game', { p_data: snap() }); await rpc('report_score', { p_earned: Math.floor(save.earned), p_sunk: save.sunk }) } catch (e) { dirty = true } busy = false }
  // Swap in a cloud save (or a clean start) and reload so every system starts from it
  function adopt(data) { store = () => { }; synced = false; try { data ? localStorage.setItem(SK, JSON.stringify({ ...data, uid: user.id })) : localStorage.removeItem(SK) } catch (e) { } location.reload() }
  const fresh = () => !save.earned && !save.sunk && !save.owned.length && !save.isle;

  async function load() {
    const { data: c, error } = await sb.from('captains').select('name, earned, sunk').eq('id', user.id).maybeSingle(); if (error) throw error; captain = c; if (!captain) { tabN = 'me'; return open() }
    const r = await sb.from('saves').select('data').eq('id', user.id).maybeSingle(); if (r.error) throw r.error; const cloud = r.data && r.data.data, mine = save.uid === user.id;
    if (cloud) { if (mine && (cloud.ts || 0) <= bootTs + 1500) synced = true; else if (mine || save.uid || fresh()) return adopt(cloud); else { pendingCloud = cloud; tabN = 'me'; return open() } } else { if (save.uid && !mine) return adopt(null); synced = true }
    await after()
  }
  async function after() { if (synced) { store(); await push(true) } crew = await rpc('my_crew'); beat()?.then(who); if (window.Isles) Isles.login().catch(() => { }).then(() => window.Casino && Casino.login()).catch(() => { }); else if (window.Casino) Casino.login().catch(() => { }); if (invite) { tabN = 'crew'; open() } draw() }
  const act = f => async e => { const b = e && e.currentTarget; if (b) b.disabled = true; say(''); try { await f() } catch (x) { say(x.message || 'That didn’t work. Try again.') } if (b) b.disabled = false; draw() };
  const say = t => setT('netMsg', t);

  /* ---------- screens ---------- */
  const btn = (t, f, c) => { const b = el('button', c || '', t); b.type = 'button'; b.onclick = f; return b }, line = (...k) => { const d = el('div', 'row'); d.append(...k); return d }, p = t => el('p', '', t);
  const form = (label, id, max, go, f, val) => { const w = el('form', 'nf'), l = el('label', '', label), i = el('input'); l.htmlFor = i.id = id; i.maxLength = max; i.autocomplete = 'off'; i.required = true; i.value = val || ''; const b = el('button', 'go', go); w.append(l, i, b); w.onsubmit = async e => { e.preventDefault(); b.disabled = true; say(''); try { await f(i.value) } catch (x) { say(x.message); b.disabled = false; return } draw() }; return w };
  const signIn = why => { const o = [p(why)]; o.push(line(...(cfg.providers || []).map(n => btn('Sign in with ' + (LABEL[n] || n), act(async () => { base(); const { error } = await sb.auth.signInWithOAuth({ provider: n, options: { redirectTo: home() } }); if (error) throw error }), 'go')))); if (cfg.email) o.push(form('Or get a sign-in link by email', 'netMail', 120, 'Send link', async v => { const { error } = await sb.auth.signInWithOtp({ email: v.trim(), options: { emailRedirectTo: home() } }); if (error) throw error; say('Check your email and open the link in this browser.') })); return o };
  const nameForm = t => form(t, 'netName', 20, captain ? 'Rename' : 'Save name', async v => { await rpc('set_captain', { p_name: v }); const first = !captain; captain = { ...(captain || { earned: 0, sunk: 0 }), name: v.trim().replace(/\s+/g, ' ') }; if (first) await load() }, captain && captain.name);
  let sure = null; const twice = (id, t, ask, f) => btn(sure === id ? ask : t, sure === id ? act(async () => { sure = null; await f() }) : () => { sure = id; draw() });

  const SCREENS = {
    ranks() {
      const out = [line(...[['crewsWeek', 'Crews this week'], ['crews', 'Crews all time'], ['captainsWeek', 'Captains this week'], ['captains', 'Captains all time']].map(([k, t]) => { const b = btn(t, () => { view = k; draw() }); b.setAttribute('aria-pressed', view === k); return b }))]; if (!boards) return [...out, p('Loading the boards…')]; const rows = boards[view] || []; if (!rows.length) return [...out, p('No one has scored here yet. Earn some gold and you’ll be first.')];
      const t = el('table'), h = el('tr'), team = /^crews/.test(view); ['', team ? 'Crew' : 'Captain', team ? 'Sailors' : 'Crew', 'Gold earned'].forEach(x => { const c = el('th', '', x); c.scope = 'col'; h.append(c) }); t.append(h); rows.forEach((r, i) => { const x = el('tr', r.name === (team ? crew && crew.name : captain && captain.name) ? 'me' : ''); x.append(el('td', '', i + 1), el('td', '', r.name), el('td', '', team ? r.members : r.crew || '–'), el('td', '', Number(r.earned).toLocaleString())); t.append(x) }); return [...out, t]
    },
    crew() {
      if (!user) return signIn(invite ? 'You’ve been invited to a crew. Sign in to join it.' : 'Sign in to start a crew or join a friend’s.'); if (!captain) return [nameForm('First, pick your captain name')];
      const ask = invite ? [p(crew ? 'You have a crew invite waiting. You’ll need to leave your current crew first.' : 'You’ve been invited to a crew.'), line(...(crew ? [] : [btn('Join the crew', act(async () => { const n = await rpc('join_crew', { p_code: invite }); dropInvite(); crew = await rpc('my_crew'); boards = null; toast(`Welcome to ${n}`) }), 'go')]), btn('Ignore invite', () => { dropInvite(); draw() }))] : [];
      if (!crew) return [...ask, p('A crew is up to 12 captains. Gold you earn while you’re in it counts toward its rank.'), form('Start a crew', 'netCrew', 24, 'Create crew', async v => { await rpc('create_crew', { p_name: v }); crew = await rpc('my_crew') }), form('Have an invite code?', 'netCode', 20, 'Join', async v => { await rpc('join_crew', { p_code: v.replace(/^.*join-/, '') }); dropInvite(); crew = await rpc('my_crew'); boards = null })];
      const t = el('table'), h = el('tr'); ['Sailor', 'Gold for the crew', ''].forEach(x => h.append(el('th', '', x))); t.append(h); for (const m of crew.members) { const x = el('tr', m.me ? 'me' : ''), k = el('td'); if (crew.leader && !m.me) k.append(twice('k' + m.id, 'Remove', 'Really remove?', async () => { await rpc('kick_member', { p_captain: m.id }); crew = await rpc('my_crew') })); x.append(el('td', '', m.name + (m.leader ? ' (leader)' : '')), el('td', '', Number(m.earned).toLocaleString()), k); t.append(x) }
      const inp = el('input'); inp.readOnly = true; inp.value = link(); inp.id = 'netLink'; inp.setAttribute('aria-label', 'Invite link'); inp.onfocus = () => inp.select();
      return [...ask, el('h3', '', `${crew.name}, rank ${crew.rank}`), p(`${Number(crew.earned).toLocaleString()} gold earned and ${crew.sunk} ships sunk.`), t, el('h3', '', 'Invite friends'), p('Anyone with this link can join your crew.'), inp, line(btn('Copy invite link', () => navigator.clipboard ? navigator.clipboard.writeText(link()).then(() => toast('Invite link copied'), () => { inp.focus(); toast('Copy the selected link by hand') }) : inp.focus(), 'go'), ...(crew.leader ? [twice('n', 'Make a new link', 'Old link will stop working. Sure?', async () => { crew.code = await rpc('new_invite') })] : []), twice('l', 'Leave crew', 'Really leave?', async () => { await rpc('leave_crew'); crew = null; boards = null }))]
    },
    me() {
      if (!user) return signIn('Sign in to keep your ship on every device, join crews and get on the leaderboards. You can also keep playing as a guest.'); if (!captain) return [nameForm('Pick your captain name'), p('Other players will see this name, so don’t use your real one if you’d rather not.')];
      if (pendingCloud) { const c = pendingCloud; return [el('h3', '', 'You have two saves'), p(`Your account has ${Number(c.gold) || 0} gold. This device has ${save.gold} gold. Which one do you want to keep? The other will be replaced.`), line(btn('Keep my account’s save', () => adopt(c), 'go'), btn('Keep this device’s save', act(async () => { pendingCloud = null; synced = true; await after() })))] }
      return [p(`Signed in as ${captain.name}. Your game saves to your account about once a minute, and whenever you leave the page.`), nameForm('Captain name'), line((() => { const b = btn(shown ? 'Other captains can see you' : 'Hidden from other captains', act(async () => { shown = !shown; try { localStorage.setItem('blockwake.hide', shown ? '0' : '1') } catch (e) { } await beat(); who() })); b.setAttribute('aria-pressed', shown); return b })()), line(btn('Sign out', act(async () => { await push(true); if (dirty) throw new Error('Couldn’t save your latest progress, so you’re still signed in. Try again in a moment.'); await sb.auth.signOut(); adopt2() })), ...Object.entries(window.Chat ? Chat.muted() : {}).map(([t, n]) => btn(`Unmute ${n}`, () => { Chat.unmute(t); draw() })), twice('d', 'Delete account', 'Delete my account and online save for good', async () => { await rpc('delete_account'); await sb.auth.signOut().catch(() => { }); adopt2() }))]
    }
  };
  const adopt2 = () => { store = () => { }; synced = false; user = null; try { localStorage.removeItem(SK) } catch (e) { } location.reload() };
  function draw() { const ttl = captain ? captain.name : 'Sign in'; setT('tNet', captain ? 'Crews and ranks' : 'Sign in and crews'); setT('netWho', user ? ttl : 'Playing as a guest'); if (modal !== 'net') return; document.querySelectorAll('[data-net]').forEach(b => b.setAttribute('aria-pressed', b.dataset.net === tabN)); $('netBody').replaceChildren(...SCREENS[tabN]()) }
  async function open(t) { if (!on) return; if (t) tabN = t; sure = null; say(''); if (modal !== 'net') open_('net'); draw(); if (tabN === 'ranks') { try { await push(); boards = await rpc('leaderboards') } catch (e) { say(e.message) } draw() } if (tabN === 'crew' && captain) { try { crew = await rpc('my_crew') } catch (e) { say(e.message) } draw() } }

  /* ---------- who's online ---------- */
  const DOING = { port: 'in port', sea: 'at sea', island: 'ashore', casino: 'in a casino', kraken: 'fighting the kraken', build: 'building a ship' }; let shown = true, online = null; try { shown = localStorage.getItem('blockwake.hide') !== '1' } catch (e) { }
  const shownNow = () => shown, doing = () => mode === 'title' || modal === 'port' ? 'port' : mode === 'yard' ? 'build' : pl.mode === 'room' ? Bank.in ? 'port' : Hall.in ? 'island' : 'casino' : Kraken.info() ? 'kraken' : pl.mode === 'land' ? (Math.hypot(pl.p.x, pl.p.z) < 110 ? 'port' : 'island') : 'sea';
  const beat = () => { if (user && captain && !document.hidden && window.Live) return Live.check() };
  async function who() { if (mode !== 'title' || document.hidden || !me) return; try { online = await rpc('who_online'); if (!online || !Array.isArray(online.captains)) return } catch (e) { if (!online) show('onl', false); return }
    const n = online.count, l = online.captains, b = $('onl'); show('onl'); b.classList.toggle('none', !n); setT('onlN', n ? `${n} captain${n === 1 ? '' : 's'} online` : 'No captains online right now'); $('onlL').replaceChildren(...l.map(c => { const d = el('li', captain && c.name === captain.name ? 'me' : ''), t = el('span', '', c.name); if (c.crew) t.append(el('small', '', ` of ${c.crew}`)); d.append(t, el('span', 'do', DOING[c.doing] || 'at sea')); return d }), ...(n > l.length ? [el('li', '', `and ${n - l.length} more`)] : [])); setT('onlP', n ? (user ? '' : 'Sign in to show up here and join a crew.') : user ? 'Send a friend your crew invite and sail at the same time.' : 'Sign in and you’ll be the first on the list.'); $('onlP').hidden = !$('onlP').textContent }
  const pop = o => { $('onlB').hidden = !o; $('onlT').setAttribute('aria-expanded', !!o) };

  if (on) {
    { const w = $('onl'); let pin = false; w.onmouseenter = () => pop(true); w.onmouseleave = () => { if (!pin) pop(false) }; $('onlT').onclick = () => { pin = !pin; pop(pin) }; $('onlT').onfocus = () => pop(true); w.addEventListener('focusout', e => { if (!w.contains(e.relatedTarget)) { pin = false; pop(false) } }); w.onkeydown = e => { if (e.key === 'Escape') { pin = false; pop(false) } } } setInterval(who, 20000);
    readInvite(); sb = window.supabase.createClient(cfg.url, cfg.key, { auth: { flowType: 'pkce' } }); show('tNet'); show('bNet'); $('tNet').onclick = () => open(user ? 'crew' : 'me'); $('bNet').onclick = () => open('ranks'); document.querySelectorAll('[data-net]').forEach(b => b.onclick = () => open(b.dataset.net));
    // Wait for the game to load its own save before touching it
    const ready = setInterval(() => { if (!me) return; clearInterval(ready); who(); lastGold = save.gold; sb.auth.onAuthStateChange((ev, s) => setTimeout(() => { const u = s && s.user; if (!u) { user = captain = crew = null; draw(); if (invite && ev === 'INITIAL_SESSION') open('crew'); return } if (loadedFor === u.id) return; loadedFor = u.id; user = u; load().catch(() => { loadedFor = null; toast('Couldn’t reach your online save. Playing offline for now.') }) }, 0)) }, 100);
    setInterval(push, 60000); document.addEventListener('visibilitychange', () => { if (document.hidden && me) { store(); push() } })
  }
  // A live channel. on = { event: handler }. Private, so the database decides who may listen and send
  const chan = (topic, on_, st) => { const c = sb.channel(topic, { config: { private: true, broadcast: { self: false, ack: false } } }); for (const k in on_) c.on('broadcast', { event: k }, m => { try { on_[k](m.payload) } catch (e) { } }); c.subscribe(s => { c.state_ = s; if (st) st(s) }); return c }, drop = c => { try { sb.removeChannel(c) } catch (e) { } };
  return { open, push, on, auth: async () => { if (sb.realtime) await sb.realtime.setAuth() }, chan, drop, doing, shown: shownNow, call: (fn, args) => { if (!sb || !user) throw new Error('Sign in first'); return rpc(fn, args) }, ask: (fn, args) => { if (!sb) throw new Error('Offline'); return rpc(fn, args || {}) }, signed: () => !!(on && user && captain && synced), name: () => captain ? captain.name : 'Captain', skip: n => { if (lastGold !== null) lastGold += n } }
})();
