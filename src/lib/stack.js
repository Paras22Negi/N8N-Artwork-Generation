// lib/stack.js - top-down stacker and the carton Face 2 / Face 4 content lists (label and foil may reuse them).
// ---------- stacker: lays items top-down inside a box ------------------------------------------
// item: {k:'text', runs|text, b, align, pt?, gap?} | {k:'kv', rows:[[label,value]]} | {k:'comp'} | {k:'barcode'} | {k:'addr'}
function stack(items, w, pt, availH) {
  const blocks = [], extras = []; let y = 0, over = false;
  const gap = g => y += (g === undefined ? 0.45 : g) * lhOf(pt);
  const add = b => { blocks.push(b); y += b.h; if (b.tooWide) over = true; };
  let first = true;
  for (const it of items) {
    if (!first) gap(it.gap); first = false;
    if (it.k === 'text') {
      add(T(0, y, w, it.runs || [{ t: it.text, b: !!it.b }], it.pt || pt, it.align, it.lines));
    } else if (it.k === 'kv') {
      const lw = Math.max(...it.rows.map(r => tw(r[0], pt, false)));
      const colX = lw + 0.6, valX = colX + tw(':', pt, false) + 1.2;
      for (const [k, v] of it.rows) {
        const a = T(0, y, lw + 0.5, [{ t: k }], pt, 'left'); const c = T(colX, y, 2, [{ t: ':' }], pt, 'left');
        const bl = [a, c]; if (v) bl.push(T(valX, y, Math.max(1, w - valX), [{ t: v }], pt, 'left'));
        bl.forEach(x => { blocks.push(x); if (x.tooWide) over = true; }); y += a.h;
      }
    } else if (it.k === 'comp') {
      const claimW = Math.max(0, ...COMP.rows.map(r => r.right ? tw(r.right, pt, false) : 0)) + 1.5;
      for (const r of COMP.rows) {
        const y0 = y, left = T(0, y0, r.right ? Math.max(5, w - claimW - 1) : w, [{ t: r.left }], pt, 'left');
        add(left);
        if (r.right) { const rt = T(w - claimW, y0, claimW, [{ t: r.right }], pt, 'right'); blocks.push(rt); if (rt.tooWide) over = true; }
      }
    } else if (it.k === 'barcode') {
      const digits = spec.barcode, m = Math.min(0.33, 0.8 * w / 95), bw = 95 * m, bh = Math.min(11, Math.max(5, availH * 0.12));
      const x0 = (w - bw) / 2;
      extras.push({ kind: 'barcode', x: x0, y, m, bh, digits, bw }); y += bh;
      add(T(0, y, w, [{ t: digits }], pt, 'center'));
      if (m < 0.264) over = true;
    } else if (it.k === 'addr') {
      const lines = it.lines, bl = T(0, y, w, null, pt, 'left', lines);
      const logoW = Math.min(0.3 * w, 30), logoH = logoW * 3.5 / 15;
      const rightEdge = Math.min(w, tw('Fabricado en la', pt, false));      // SOP 1.1.8: right edge at first "la" of the address
      extras.push({ kind: 'logo', x: Math.max(0, rightEdge - logoW), y, w: logoW, h: logoH, fill: BLUE, color: '#ffffff', onBlue: false, textColor: '#231f20' });
      y += logoH + 0.4 * lhOf(pt); bl.y = y; add(bl);
    }
  }
  return { blocks, extras, h: y, over: over || y > availH + 0.001 };
}

function faceItems(face, pt) {
  const t = (text, o) => Object.assign({ k: 'text', text }, o || {});
  const dryForm = /powder|dry/i.test(spec.dosage_form);
  const ADDR = { k: 'addr', lines: L.addr, gap: 0.8 };
  const f2 = [t(L.composicion, { b: true }), t(COMP.intro), { k: 'comp', gap: 0.2 }];
  COMP.extra.forEach(x => f2.push(t(x, { gap: 0.2 })));
  if (excHits.length) {
    f2.push(t(L.excHead, { b: true })); excHits.forEach(h => f2.push(t(h[1], { gap: 0.15 })));
  }
  f2.push(t('Vía de administración: ' + spec.route.short));
  f2.push(t(L.storage)); if (/powder.*inject/i.test(spec.dosage_form)) f2.push(t(L.discard));
  excHits.forEach(h => f2.push(t(h[1] + ': ' + h[2])));
  f2.push(t(L.pediatric)); f2.push(t(L.addInfo, { gap: 0.2 })); if (dryForm) { if (spec.diluent_line) f2.push(t(spec.diluent_line, { gap: 0.2 })); f2.push(t(L.method, { gap: 0.2 })); }
  f2.push(t(spec.rx ? L.rx : L.otc, { b: true, align: 'center', gap: 0.7 }));
  const f4 = [{ k: 'kv', rows: BATCH }, t('Registro Sanitario', { b: false, gap: 0.8 }),
    { k: 'kv', rows: spec.registrations.map(r => [r.label, r.number]), gap: 0.1 }, { k: 'barcode', gap: 0.9 }, ADDR];
  return face === 'face2' ? f2 : f4;
}
