'use strict';
/* Blockwake menu kit: the same few pieces on every screen, so menus read like a game's rather than a page of text.
   card: an icon tile, a title, one short line, numbers as chips, one big button (more tucked behind "i").
   tabs: a row of big tab buttons. tiles: a grid of big square shortcuts. strip: key numbers at the top. */
const UK = (() => {
  const K = {};
  const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e };
  /* a number with an icon: ['💰', '4,200'] or ['⏱', '35 min', 'dim'] */
  K.chip = (ic, txt, tone) => { const c = mk('span', 'ukChip' + (tone ? ' ' + tone : '')); c.append(mk('i', '', ic), mk('span', '', txt)); return c };
  K.btn = (t, f, o = {}) => { const b = mk('button', 'ukB' + (o.go ? ' go' : '') + (o.warn ? ' warn' : '') + (o.small ? ' sm' : ''), t); b.disabled = !!o.off; if (o.title) b.title = o.title; b.onclick = e => { if (!b.disabled) f(e) }; return b };
  /* { ic, t, s, chips: [[ic, txt, tone]], btns: [[label, fn, {go, off, warn}]], info, tone: 'gold' | 'bad' | 'good', note } */
  K.card = o => { const c = mk('div', 'ukCard' + (o.tone ? ' ' + o.tone : '')), ic = mk('div', 'ukIc', o.ic || '•'), body = mk('div', 'ukBody'), h = mk('div', 'ukT');
    h.append(mk('b', '', o.t)); if (o.tag) h.append(mk('em', '', o.tag)); body.append(h); if (o.s) body.append(mk('div', 'ukS', o.s));
    if (o.chips && o.chips.length) { const r = mk('div', 'ukChips'); for (const q of o.chips) if (q) r.append(K.chip(...q)); body.append(r) }
    if (o.extra) body.append(o.extra);
    if (o.info) { const more = mk('div', 'ukInfo', o.info); more.hidden = true; const t = mk('button', 'ukI', 'i'); t.title = 'More about this'; t.setAttribute('aria-label', 'More about this'); t.onclick = () => { more.hidden = !more.hidden; t.classList.toggle('on', !more.hidden) }; h.append(t); body.append(more) }
    c.append(ic, body); const bs = (o.btns || []).filter(Boolean); if (bs.length) { const r = mk('div', 'ukBtns'); for (const [t, f, oo] of bs) r.append(K.btn(t, f, oo)); c.append(r) } return c };
  /* tabs: [{ k, ic, t, n }] ; returns the bar; calls pick(k) */
  K.tabs = (list, cur, pick) => { const bar = mk('div', 'ukTabs'); for (const q of list) { const b = mk('button', 'ukTab' + (q.k === cur ? ' on' : '')); b.append(mk('i', '', q.ic), mk('span', '', q.t)); if (q.n) b.append(mk('em', '', String(q.n))); b.setAttribute('aria-pressed', q.k === cur); b.onclick = () => pick(q.k); bar.append(b) } return bar };
  /* tiles: [[ic, label, key, fn]] */
  K.tiles = list => { const g = mk('div', 'ukTiles'); for (const [ic, t, k, f, off] of list) { const b = mk('button', 'ukTile'); b.append(mk('i', '', ic), mk('span', '', t)); if (k) b.append(mk('kbd', '', k)); b.disabled = !!off; b.onclick = f; g.append(b) } return g };
  /* strip: [[ic, label, value, tone]] */
  K.strip = list => { const s = mk('div', 'ukStrip'); for (const [ic, l, v, tone] of list) { const d = mk('div', 'ukSt' + (tone ? ' ' + tone : '')); d.append(mk('i', '', ic), mk('b', '', v), mk('small', '', l)); s.append(d) } return s };
  K.head = t => mk('h3', 'ukH', t);
  K.note = (t, tone) => mk('div', 'ukNote' + (tone ? ' ' + tone : ''), t);
  return K
})();
