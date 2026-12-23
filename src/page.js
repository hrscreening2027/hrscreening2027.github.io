/** Puts the pieces of a page back into reading order, including pages with a side column. */
export function pageLines(items, width) {
  const its = items.filter((i) => i.str && i.str.trim()).map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || Math.abs(i.transform[1]) || i.height || 10 }));
  if (!its.length) return [];
  // A side column: an empty vertical strip with plenty of text on both sides. Dates on the right edge do not count as a column.
  // When several strips qualify, the best one leaves the fewest dates cut off from the text on their left.
  let split = 0, fewest = Infinity;
  const isDate = (s) => /\d{4}|present|current/i.test(s) && /^[\s\d\W]*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|present|to|till|date|current)[a-z]*[\s\d\W]*)*$/i.test(s);
  for (let x = width * 0.22; x < width * 0.75; x += width * 0.01) {
    const cross = its.filter((i) => i.x < x - 1 && i.x + i.w > x + 1).length;
    if (cross > its.length * 0.04) continue;
    const L = its.filter((i) => i.x + i.w <= x + 1), R = its.filter((i) => i.x >= x - 1);
    const len = (a) => a.reduce((n, i) => n + i.s.length, 0), total = len(its);
    const words = R.filter((i) => !/^[\s\d\W]*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|present|to|till|date|current)[a-z]*[\s\d\W]*)*$/i.test(i.s));
    if (len(L) > total * 0.15 && len(words) > total * 0.22 && new Set(words.map((i) => Math.round(i.y / 6))).size >= 8 && new Set(L.map((i) => Math.round(i.y / 6))).size >= 8) {
      // rows that sit side by side as label and value belong together
      const pairs = L.filter((l) => /:\s*$/.test(l.s) && R.some((r) => Math.abs(r.y - l.y) < 3)).length;
      const cut = R.filter((r) => isDate(r.s) && L.some((l) => Math.abs(l.y - r.y) < 3)).length;
      if (pairs < 5 && cut < fewest) { split = x; fewest = cut; }
    }
  }
  const lines = (list) => {
    const out = [];
    for (const i of [...list].sort((a, b) => b.y - a.y || a.x - b.x)) {
      const l = out.at(-1);
      if (l && Math.abs(l.y - i.y) < Math.max(3, Math.min(l.h, i.h) * 0.5)) l.p.push(i); else out.push({ y: i.y, h: i.h, p: [i] });
    }
    return out.map((l) => {
      let t = '', end = null;
      l.p.sort((a, b) => a.x - b.x);
      // Headings with s p a c e d letters: join the letters, and start a new word only at the clearly larger gaps.
      const one = l.p.filter((i) => i.s.trim().length === 1).length;
      if (l.p.length >= 4 && one >= l.p.length * 0.8) {
        const gaps = l.p.slice(1).map((i, n) => i.x - l.p[n].x - l.p[n].w), usual = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
        return l.p.map((i, n) => (n && gaps[n - 1] > usual + i.h * 0.2 ? ' ' : '') + i.s.trim()).join('');
      }
      for (const i of l.p) { if (end !== null) { const g = i.x - end; t += g > i.h * 2.2 ? ' | ' : g > i.h * 0.12 && !t.endsWith(' ') ? ' ' : ''; } t += i.s; end = i.x + i.w; }
      return t;
    });
  };
  if (!split) return lines(its);
  const crossing = its.filter((i) => i.x < split - 1 && i.x + i.w > split + 1), topY = Math.max(...its.filter((i) => !crossing.includes(i)).map((i) => i.y));
  const top = crossing.filter((i) => i.y > topY), rest = its.filter((i) => !top.includes(i));
  const L = rest.filter((i) => i.x < split - 1), R = rest.filter((i) => i.x >= split - 1);
  // The largest text is normally the name, so the column that holds it is read first.
  const big = (a) => Math.max(0, ...a.map((i) => i.h));
  const [first, then] = big(R) > big(L) * 1.15 ? [R, L] : [L, R];
  return [...lines(top), ...lines(first), '', ...lines(then)];
}
