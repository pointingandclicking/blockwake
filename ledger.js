'use strict';
/* Blockwake ledger: where all your gold is, what you're making, and what other captains are offering right now */
const Ledger = (() => {
  const K = {}, num = n => Math.round(n).toLocaleString(), day = () => Math.floor(Date.now() / 864e5);
  // Everything that's yours in gold: purse, vault, bond, island takings, goods at the harbour's buying price, less loans
  const goods = () => ['planks', 'iron', 'cloth', 'shot'].reduce((a, g) => a + (g === 'planks' ? save.planks : g === 'shot' ? save.shot : save.goods[g] || 0) * Trade.pays(g), 0);
  K.worth = () => save.gold + (save.vault || 0) + Bank.bonded() + (save.isle ? save.isle.bank || 0 : 0) + loot.reduce((a, l) => a + l.v, 0) + goods() - Bank.owed();
  // a sample a minute, so "the last hour" and "today" mean what they say
  let marks = []; try { marks = JSON.parse(localStorage.getItem('blockwake.marks') || '[]').filter(m => Array.isArray(m) && Date.now() - m[0] < 864e5 * 2) } catch (e) { }
  const mark = () => { if (!me || mode === 'title') return; marks.push([Date.now(), Math.round(K.worth())]); marks = marks.filter(m => Date.now() - m[0] < 864e5 * 2).slice(-3000); try { localStorage.setItem('blockwake.marks', JSON.stringify(marks)) } catch (e) { } };
  setInterval(mark, 60000); setTimeout(mark, 5000);
  const since = ms => { const t = Date.now() - ms, m = marks.find(q => q[0] >= t); return m ? K.worth() - m[1] : null }, today = () => { const s = day() * 864e5, m = marks.find(q => q[0] >= s); return m ? K.worth() - m[1] : null };
  const sign = n => n == null ? 'not enough to tell yet' : `${n >= 0 ? '+' : '−'}${num(Math.abs(n))} gold`;
  K.open = () => { K.ui(); open_('cash') };
  K.ui = () => { const out = [], grid = rows => { const d = el('div', 'cg'); for (const [a, b] of rows) d.append(el('span', '', a), el('b', '', b)); out.push(d) }, h = t => out.push(el('h3', '', t)), I = save.isle, w = Trade.works ? Trade.works() : null;
    h('Where your gold is'); grid([['In your purse', `${num(save.gold)}`], ['In the bank vault', `${num(save.vault || 0)}`], ...(save.bonds.length ? [['In savings bonds', `${num(Bank.bonded())}`]] : []), ...(I ? [['Waiting on your island', `${num(I.bank || 0)}${bankCap() ? ` of ${num(bankCap())}` : ''}`]] : []), ...(loot.length ? [['Loot in your hold', `${num(loot.reduce((a, l) => a + l.v, 0))}`]] : []), ['Your goods, at harbour prices', `${num(goods())}`], ...(save.loans.length ? [['You owe the bank', `−${num(Bank.owed())}${Bank.late() ? ', overdue' : ''}`]] : []), ['All together', `${num(K.worth())}`]]);
    h('What you’re making'); grid([['Last hour', sign(since(36e5))], ['Today', sign(today())], ...(I ? [['Your island’s buildings', `${num(income() * 60)} gold an hour while you sail`]] : []), ...(w ? [[`Your ${w.n.toLowerCase()}`, w.q > 0 ? `${num(w.rate * 60)} ${w.g} an hour, ${num(w.q)} still to make` : 'idle. Order more at the works']] : [])]);
    h('Materials'); grid(['planks', 'iron', 'cloth', 'shot'].map(g => { const have = g === 'planks' ? save.planks : g === 'shot' ? save.shot : save.goods[g] || 0, wait = save.wait[g] || 0, yard = w && w.key === g ? w.ready : 0, up = Trade.offers().filter(o => o.mine && o.good === g && o.kind === 'sell').reduce((a, o) => a + o.qty, 0); return [{ planks: 'Planks', iron: 'Iron', cloth: 'Canvas', shot: 'Fire shot' }[g], `${num(have)} of ${num(Trade.cap(g))} aboard${yard ? `, ${num(yard)} in your yard` : ''}${wait ? `, ${num(wait)} at the trading post` : ''}${up ? `, ${num(up)} up for sale` : ''}`] }));
    $('cashL').replaceChildren(...out) };
  $('hCash').onclick = K.open;
  // The ticker: what other captains have up, one at a time
  let n = 0; setInterval(() => { const b = $('tick'), l = (Trade.offers() || []).filter(o => !o.mine); b.hidden = !l.length || mode === 'title'; if (b.hidden) return; const o = l[n++ % l.length], g = { planks: 'planks', iron: 'iron', cloth: 'canvas', shot: 'fire shot' }[o.good]; b.textContent = o.kind === 'sell' ? `${o.name} sells ${num(o.qty)} ${g} at ${o.price}` : `${o.name} wants ${num(o.qty)} ${g}, pays ${o.price}`; b.title = 'Open the goods market'; }, 5000);
  $('tick').onclick = () => { if (mode === 'sea' || mode === 'yard') UI.port('', 'goods') };
  /* ---------- the sea menu (Tab): everything you'd check mid-voyage, in one place ---------- */
  const side = () => { let v = TOUCH; try { const s = localStorage.getItem('blockwake.side'); if (s !== null) v = s === '1' } catch (e) { } return v };
  const lean = () => document.body.classList.toggle('lean', !side()); lean();
  let mTab = 'now';
  K.menu = () => { if (mode !== 'sea') return; const out = [], I = save.isle, w = Trade.works ? Trade.works() : null, n = Navy.stars(), b = Navy.bounty();
    /* old-style sections (rank, estates, harbour, king...) render into a card-like block */
    const legacy = f => { const box = el('div', 'ukLegacy'), o2 = [], h = t => o2.push(el('h3', 'ukH', t)), grid = rows => { const d = el('div', 'cg'); for (const [a, b] of rows) d.append(el('span', '', a), el('b', '', b)); o2.push(d) }; f(h, grid, o2); box.append(...o2); return box };
    const go = id => () => { closeM(); $(id).click() };
    out.push(UK.tiles([['🗺️', 'Chart', 'M', go('hMap')], ['💰', 'Money', 'L', go('hCash')], ...(!$('hIsle').hidden ? [['🏝️', $('hIsle').textContent.split(':')[0], 'I', go('hIsle')]] : []), ['⚓', 'Go home', '', go('hTow')], ...(!$('hDecor').hidden ? [['🎨', 'Decorate', 'N', go('hDecor')]] : []), ['🔊', 'Sound', 'K', go('hSnd')], ['⌨️', 'Keys', 'H', go('hKeys')], ['💬', $('hChat').textContent || 'Hide chat', 'C', go('hChat')]]));
    out.push(UK.strip([['💰', 'In your purse', num(save.gold), 'gold'], ['⭐', 'Wanted', n ? '★'.repeat(n) : 'No', n ? 'bad' : 'good'], ...(I ? [['🏝️', 'Island earns', `${num(income() * 60)}/hr`], ['🏦', 'Island bank', num(I.bank || 0)]] : []), ...(boxVal() ? [['📦', 'Strongbox', num(boxVal()), 'gold']] : []), ['💎', 'All together', num(K.worth())]]));
    const ports = typeof Port !== 'undefined' && Port.info() ? Port.info() : null;
    out.push(UK.tabs([{ k: 'now', ic: '🧭', t: 'Right now' }, { k: 'isle', ic: '🏝️', t: 'Island' }, { k: 'world', ic: '👑', t: 'Rank & world' }, { k: 'trade', ic: '⚖️', t: 'Captains & trade' }], mTab, k => { mTab = k; K.menu() }));
    if (mTab === 'now') { if (typeof Raid !== 'undefined') { const rc = Raid.card(); if (rc) out.push(rc) }
      out.push(UK.card({ ic: '📜', t: 'Your job', s: save.job && typeof jobText === 'function' ? jobText() : 'No job right now. The harbour board has work when you dock.' }));
      out.push(UK.card({ ic: '⚖️', t: 'Trade at sea', s: Tender.on() ? 'The guild tender is on her way or alongside.' : 'Call a guild tender to your ship. Buy and sell goods and use the captains’ market without sailing to port.', chips: [['🪙', `${num(Tender.fee)} to call`], ['⏱', 'about 30 s'], ['📈', 'prices 15% worse', 'dim']], btns: [['Call a tender', () => { if (Tender.call()) closeM() }, { go: 1, off: !Tender.can() || purse() < Tender.fee }]] }));
      { const c = typeof Port !== 'undefined' ? Port.hudLine() : ''; out.push(UK.card({ ic: '🚢', t: 'Cargo runs', s: c || 'No cargo runs going. Buy cargo ships at Port Meridian (lower right of the chart).', btns: c ? [] : [] })) }
      if (n || b) out.push(UK.card({ ic: '🎯', t: 'The Royal Navy', tone: n >= 3 ? 'bad' : '', s: b >= 1500 ? 'There’s a price on your head. Bounty hunters are looking.' : n ? 'The navy wants you. Lie low, or pay off your heat at Harbour Rest.' : 'Not wanted.', chips: [['⭐', n ? '★'.repeat(n) + '☆'.repeat(5 - n) : 'not wanted', n ? 'bad' : ''], b ? ['💰', `${num(b)} bounty`, 'bad'] : null, Bank.late() ? ['🏦', `overdue loans ${num(Bank.owed())}`, 'bad'] : null] }));
      { const m = Navy.marque(); if (m) out.push(UK.card({ ic: '📃', t: 'Letter of marque', s: 'Sink pirates for the Crown before time runs out.', chips: [['☠', `${m.got} of ${m.need}`], ['⏱', `${Math.ceil(m.t / 60)} min left`]] })) }
      if (save.loans.length) out.push(UK.card({ ic: '🏦', t: 'Loans', tone: Bank.late() ? 'bad' : '', s: Bank.late() ? 'Overdue. The navy is collecting.' : 'Repay at the bank in Harbour Rest.', chips: [['💰', `${num(Bank.owed())} owed`, Bank.late() ? 'bad' : '']] })) }
    else if (mTab === 'isle') {
      if (!I) out.push(UK.card({ ic: '🏝️', t: 'No island yet', s: 'Buy one at Harbour Rest. Islands earn gold while you sail.' }));
      else { out.push(UK.card({ ic: '🏝️', t: window.Show ? Show.name(islands[I.id]) : 'Your island', s: 'Press O at your island to manage it: build, upgrade, collect gold.', chips: [['🏠', `${(I.b || []).length} buildings`], ['💰', `${num(income() * 60)} an hour`, 'gold'], ['🏦', `${num(I.bank || 0)} in the bank`]] }));
        if (w) out.push(UK.card({ ic: '🛠️', t: `Your ${w.n.toLowerCase()}`, s: w.q > 0 ? 'Working through its order.' : 'Idle. Give it work in the island view.', chips: w.q > 0 ? [['⚙', `${num(w.rate * 60)} ${w.g} an hour`], ['📦', `${num(w.q)} to go`]] : [] }));
        out.push(UK.card({ ic: '📦', t: 'Getting your gold home', s: 'Load your island bank into the strongbox from the island view (O), then bank it at Harbour Rest. Sink on the way and it’s up for grabs.' })) }
      out.push(legacy((h, grid) => { Homes.menu(h, grid); Gov.menu(h, grid) })) }
    else if (mTab === 'world') out.push(legacy((h, grid, o2) => { if (typeof Territory !== 'undefined') Territory.menu(h, grid, o2); Standing.menu(h, grid, o2); Harbour.menu(h, grid); King.menu(h, grid) }));
    else { const nb = Bots.near(4);
      const l = (Trade.offers() || []).filter(o => !o.mine).slice(0, 8), G = { planks: 'planks', iron: 'iron', cloth: 'canvas', shot: 'fire shot' }; out.push(UK.head('Buy from other captains’ offers')); if (!l.length) out.push(UK.note('Nobody has goods up for sale right now. Captains post offers from the Goods tab in port.'));
      const atSea = !(typeof inPort === 'function' && (inPort() || haven())), buy_ = (o, n) => async () => { await Trade.fill(o, n, atSea)(); toast(Trade.note()); K.menu() };
      for (const o of l) { const rm = o.kind === 'sell' ? Math.min(o.qty, Trade.room(o.good), Math.floor(purse() / o.price)) : 0, small = Math.min(rm, o.good === 'planks' ? 50 : o.good === 'iron' ? 10 : 20);
        out.push(UK.card({ ic: o.kind === 'sell' ? '🏷️' : '🛒', t: `${o.name} ${o.kind === 'sell' ? 'sells' : 'wants'} ${num(o.qty)} ${G[o.good] || o.good}`, s: o.kind === 'sell' ? (atSea ? 'Buy from here: a guild tender brings them out to your ship, no fee.' : 'Buy from here; they go straight into your hold.') : 'To sell to them, use the Goods tab in port or the guild tender.', chips: [['🪙', `${o.price} each`, 'gold'], o.kind === 'sell' ? ['📦', `room for ${num(Trade.room(o.good))}`, 'dim'] : null],
          btns: o.kind === 'sell' ? [[`Buy ${num(small)} (${num(small * o.price)})`, buy_(o, small), { off: small < 1 }], ...(rm > small ? [[`Buy ${num(rm)} (${num(rm * o.price)})`, buy_(o, rm), { go: 1 }]] : [])] : [] })) }
      if (!l.length && typeof Trade.refresh === 'function') Trade.refresh();
      /* buy and sell goods from here: at sea it's the guild tender; in port, the counter */
      out.push(UK.head('Or buy from the guild'));
      if (typeof inPort === 'function' && (inPort() || haven())) out.push(UK.card({ ic: '⚖️', t: 'The trading counter', s: 'You’re in port. Dock (E at the helm) and open the Goods tab to buy planks, iron, canvas and fire shot.' }));
      else if (Tender.here()) out.push(UK.card({ ic: '⚖️', t: 'The guild tender is alongside', s: `Buy planks, iron, canvas and fire shot, or sell yours, right here. ${Tender.hud().replace(/^.*\((.*)\)$/, '$1 left')}.`, tone: 'gold', btns: [['Open her market', () => { closeM(); Trade.open({ k: 'tender', name: 'Guild tender' }) }, { go: 1 }]] }));
      else out.push(UK.card({ ic: '⚖️', t: 'Buy planks and goods at sea', s: Tender.on() ? `${Tender.hud() || 'The guild tender is on her way.'} When she’s alongside, open her market from here or press E.` : 'Call a guild tender: she sails out to your ship and you can buy planks, iron, canvas and fire shot, sell goods, and use the captains’ market. Stay slow while she’s alongside.', chips: [['🪙', `${num(Tender.fee)} to call`], ['⏱', 'about 30 s'], ['📈', 'prices 15% worse', 'dim']], btns: Tender.on() ? [] : [['Call a tender', () => { if (Tender.call()) closeM() }, { go: 1, off: !Tender.can() || purse() < Tender.fee }]] }));
      out.push(UK.head('Captains at sea')); if (!nb.length) out.push(UK.note('No bot captains close by.')); for (const { b: bb, d, at: wh } of nb) out.push(UK.card({ ic: '🏴‍☠️', t: bb.n, tag: 'Bot', s: `${Bots.SIDE[bb.side]}, near ${wh}${bb.fight ? '. Fighting you!' : ''}`, tone: bb.fight ? 'bad' : '', chips: [['📍', d < 1000 ? `${Math.round(d)} m away` : 'far off']] }));
      out.push(UK.note('Buying from another captain at sea? A guild tender brings the goods out free. Selling to them works in port or from a called tender.')) }
    $('seaL').replaceChildren(...out); $('seaB').replaceChildren(); $('seaG').textContent = `${num(save.gold)} gold`; const c = $('seaSide'); c.checked = side(); c.onchange = () => { try { localStorage.setItem('blockwake.side', c.checked ? '1' : '0') } catch (e) { } lean() }; if (modal !== 'seaM') open_('seaM') };
  $('hMenu').onclick = () => K.menu();
  return K
})();
