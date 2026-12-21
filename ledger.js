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
  K.menu = () => { if (mode !== 'sea') return; const out = [], h = t => out.push(el('h3', '', t)), grid = rows => { const d = el('div', 'cg'); for (const [a, b] of rows) d.append(el('span', '', a), el('b', '', b)); out.push(d) }, I = save.isle, w = Trade.works ? Trade.works() : null;
    const B = [['Chart', 'M', 'hMap'], ['Money', 'L', 'hCash'], ['Sound', 'K', 'hSnd'], ['Keys', 'H', 'hKeys'], [$('hChat').textContent || 'Hide chat', 'C', 'hChat'], ['Go home', '', 'hTow'], ...(!$('hDecor').hidden ? [['Decorate', 'N', 'hDecor']] : []), ...(!$('hIsle').hidden ? [[$('hIsle').textContent, 'I', 'hIsle']] : [])];
    $('seaB').replaceChildren(...B.map(([n, k, id]) => { const b = el('button', '', n); if (k) { const q = el('kbd', '', k); b.append(q) } b.onclick = () => { closeM(); $(id).click() }; return b }));
    h('Money'); grid([['In your purse', num(save.gold)], ...(I ? [['Waiting on your island', num(I.bank || 0)]] : []), ...(save.loans.length ? [['You owe the bank', `${num(Bank.owed())}${Bank.late() ? ', overdue' : ''}`]] : []), ['All together', num(K.worth())]]);
    { const n = Navy.stars(), b = Navy.bounty(), m = Navy.marque(), late = Bank.late(); h('The Royal Navy'); grid([['Wanted', n ? '★'.repeat(n) + '☆'.repeat(5 - n) : 'not wanted'], ['Price on your head', b >= 1500 ? `${num(b)} gold. Bounty hunters are looking` : b > 0 ? `${num(b)} gold` : 'none'], ...(late ? [['Overdue loans', `${num(Bank.owed())} gold. The navy is collecting, and beating them won’t clear it`]] : []), ...(m ? [['Letter of marque', `${m.got} of ${m.need} pirates, ${Math.ceil(m.t / 60)} min left`]] : [])]) }
    { const nb = Bots.near(4); if (nb.length) { h('Captains at sea ⚓'); grid(nb.map(({ b, d, at: w }) => [`${b.n}, ${Bots.SIDE[b.side]}`, `${d < 1000 ? Math.round(d) + ' m away' : 'far off'}, near ${w}${b.fight ? ', fighting you' : ''}`])); out.push(el('small', 'gs', 'Bot captains sail the same routes for everyone. They’re computer-run, not real players.')) } }
    Standing.menu(h, grid, out); Homes.menu(h, grid); Harbour.menu(h, grid);
    h('Your job'); out.push(el('p', 'gs', save.job && typeof jobText === 'function' ? jobText() : 'No job right now. The harbour board has work when you dock.'));
    if (I) { h(window.Show ? Show.name(islands[I.id]) : 'Your island'); grid([['Buildings', `${(I.b || []).length}`], ['Earning', `${num(income() * 60)} gold an hour`], ...(w ? [[`Your ${w.n.toLowerCase()}`, w.q > 0 ? `${num(w.rate * 60)} ${w.g} an hour, ${num(w.q)} to go` : 'idle']] : []), ['Strongbox', (I.bank || 0) >= 100 ? `${num(I.bank)} ready. Load it at your island with E` : 'nothing worth carrying yet']]) }
    const l = (Trade.offers() || []).filter(o => !o.mine).slice(0, 6), G = { planks: 'planks', iron: 'iron', cloth: 'canvas', shot: 'fire shot' }; h('Other captains’ offers'); if (l.length) grid(l.map(o => [o.name, o.kind === 'sell' ? `selling ${num(o.qty)} ${G[o.good] || o.good} at ${o.price}` : `wants ${num(o.qty)} ${G[o.good] || o.good}, pays ${o.price}`])); out.push(el('p', 'gs', `${l.length ? '' : 'Nothing up right now. '}You can trade at Harbour Rest, the two trading posts, or another captain’s jetty.`));
    $('seaL').replaceChildren(...out); $('seaG').textContent = `${num(save.gold)} gold`; const c = $('seaSide'); c.checked = side(); c.onchange = () => { try { localStorage.setItem('blockwake.side', c.checked ? '1' : '0') } catch (e) { } lean() }; open_('seaM') };
  $('hMenu').onclick = () => K.menu();
  return K
})();
