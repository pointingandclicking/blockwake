'use strict';
/* Blockwake ledger: where all your gold is, what you're making, and what other captains are offering right now */
const Ledger = (() => {
  const K = {}, num = n => Math.round(n).toLocaleString(), day = () => Math.floor(Date.now() / 864e5);
  // Everything that's yours in gold: purse, vault, bond, island takings, goods at the harbour's buying price, less loans
  const goods = () => ['planks', 'iron', 'cloth', 'shot'].reduce((a, g) => a + (g === 'planks' ? save.planks : g === 'shot' ? save.shot : save.goods[g] || 0) * Trade.pays(g), 0);
  K.worth = () => save.gold + (save.vault || 0) + (save.bond ? save.bond.g : 0) + (save.isle ? save.isle.bank || 0 : 0) + loot.reduce((a, l) => a + l.v, 0) + goods() - (save.loan ? save.loan.g : 0);
  // a sample a minute, so "the last hour" and "today" mean what they say
  let marks = []; try { marks = JSON.parse(localStorage.getItem('blockwake.marks') || '[]').filter(m => Array.isArray(m) && Date.now() - m[0] < 864e5 * 2) } catch (e) { }
  const mark = () => { if (!me || mode === 'title') return; marks.push([Date.now(), Math.round(K.worth())]); marks = marks.filter(m => Date.now() - m[0] < 864e5 * 2).slice(-3000); try { localStorage.setItem('blockwake.marks', JSON.stringify(marks)) } catch (e) { } };
  setInterval(mark, 60000); setTimeout(mark, 5000);
  const since = ms => { const t = Date.now() - ms, m = marks.find(q => q[0] >= t); return m ? K.worth() - m[1] : null }, today = () => { const s = day() * 864e5, m = marks.find(q => q[0] >= s); return m ? K.worth() - m[1] : null };
  const sign = n => n == null ? 'not enough to tell yet' : `${n >= 0 ? '+' : '−'}${num(Math.abs(n))} gold`;
  K.open = () => { K.ui(); open_('cash') };
  K.ui = () => { const out = [], grid = rows => { const d = el('div', 'cg'); for (const [a, b] of rows) d.append(el('span', '', a), el('b', '', b)); out.push(d) }, h = t => out.push(el('h3', '', t)), I = save.isle, w = Trade.works ? Trade.works() : null;
    h('Where your gold is'); grid([['In your purse', `${num(save.gold)}`], ['In the bank vault', `${num(save.vault || 0)}`], ...(save.bond ? [['In a savings bond', `${num(save.bond.g)}, back ${Date.now() >= save.bond.t ? 'now' : `in ${Math.ceil((save.bond.t - Date.now()) / 36e5)} h`}`]] : []), ...(I ? [['Waiting on your island', `${num(I.bank || 0)}${bankCap() ? ` of ${num(bankCap())}` : ''}`]] : []), ...(loot.length ? [['Loot in your hold', `${num(loot.reduce((a, l) => a + l.v, 0))}`]] : []), ['Your goods, at harbour prices', `${num(goods())}`], ...(save.loan ? [['You owe the bank', `−${num(save.loan.g)}`]] : []), ['All together', `${num(K.worth())}`]]);
    h('What you’re making'); grid([['Last hour', sign(since(36e5))], ['Today', sign(today())], ...(I ? [['Your island’s buildings', `${num(income() * 60)} gold an hour while you sail`]] : []), ...(w ? [[`Your ${w.n.toLowerCase()}`, w.q > 0 ? `${num(w.rate * 60)} ${w.g} an hour, ${num(w.q)} still to make` : 'idle. Order more at the works']] : [])]);
    h('Materials'); grid(['planks', 'iron', 'cloth', 'shot'].map(g => { const have = g === 'planks' ? save.planks : g === 'shot' ? save.shot : save.goods[g] || 0, wait = save.wait[g] || 0, yard = w && w.key === g ? w.ready : 0, up = Trade.offers().filter(o => o.mine && o.good === g && o.kind === 'sell').reduce((a, o) => a + o.qty, 0); return [{ planks: 'Planks', iron: 'Iron', cloth: 'Canvas', shot: 'Fire shot' }[g], `${num(have)} of ${num(Trade.cap(g))} aboard${yard ? `, ${num(yard)} in your yard` : ''}${wait ? `, ${num(wait)} at the trading post` : ''}${up ? `, ${num(up)} up for sale` : ''}`] }));
    $('cashL').replaceChildren(...out) };
  $('hCash').onclick = K.open;
  // The ticker: what other captains have up, one at a time
  let n = 0; setInterval(() => { const b = $('tick'), l = (Trade.offers() || []).filter(o => !o.mine); b.hidden = !l.length || mode === 'title'; if (b.hidden) return; const o = l[n++ % l.length], g = { planks: 'planks', iron: 'iron', cloth: 'canvas', shot: 'fire shot' }[o.good]; b.textContent = o.kind === 'sell' ? `${o.name} sells ${num(o.qty)} ${g} at ${o.price}` : `${o.name} wants ${num(o.qty)} ${g}, pays ${o.price}`; b.title = 'Open the goods market'; }, 5000);
  $('tick').onclick = () => { if (mode === 'sea' || mode === 'yard') UI.port('', 'goods') };
  return K
})();
