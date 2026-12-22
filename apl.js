// APL interpreter. It is one function so the page can also run it inside a worker made from its source text.
// An array is {s: shape, d: items in row-major order, f: fill used when empty}.
// An item is a number, a one-character string or another array.
function aplEngine() {
  'use strict';

  const CODES = { 'WS FULL': 1, 'SYNTAX ERROR': 2, 'INDEX ERROR': 3, 'RANK ERROR': 4, 'LENGTH ERROR': 5, 'VALUE ERROR': 6, 'LIMIT ERROR': 10, 'DOMAIN ERROR': 11, 'NONCE ERROR': 16 };
  const MAX = 4e6;
  let IO = 1, PP = 10, out = [], globals;

  class AplError extends Error {
    constructor(name, note) { super(name); this.apl = name; this.note = note; }
  }
  const err = (name, note) => { throw new AplError(name, note); };
  const domain = note => err('DOMAIN ERROR', note), rank = () => err('RANK ERROR'), length = () => err('LENGTH ERROR');
  const nonce = note => err('NONCE ERROR', note);

  // ---------- arrays ----------
  const prod = s => { let p = 1; for (const x of s) p *= x; return p; };
  const isA = x => typeof x === 'object' && x !== null && Array.isArray(x.s);
  const un = x => isA(x) ? x : { s: [], d: [x] };
  const box = w => w.s.length === 0 && !isA(w.d[0]) ? w.d[0] : w;
  const proto = x => isA(x) ? { s: x.s, d: x.d.map(proto), f: x.f } : typeof x === 'string' ? ' ' : 0;
  const fill = w => w.d.length ? proto(w.d[0]) : w.f === undefined ? 0 : w.f;
  const arr = (s, d, from) => {
    if (!d.length) return { s, d, f: from === undefined ? 0 : isA(from) ? fill(from) : from };
    return { s, d };
  };
  const vec = (d, from) => arr([d.length], d, from);
  const str = t => vec([...t], ' ');
  const zilde = () => vec([]);
  const room = n => { if (!(n <= MAX)) err('WS FULL', 'The result is too large for this page'); return n; };
  const num = x => typeof x === 'number' ? x : domain('A number is needed');
  const near = (x, r) => Math.abs(x - r) <= 1e-13 * Math.max(1, Math.abs(x));
  const int = x => { num(x); const r = Math.round(x); return near(x, r) ? r + 0 : domain('A whole number is needed'); };
  const bool = x => x === 0 || x === 1 ? x : typeof x === 'number' && (near(x, 0) || near(x, 1)) ? Math.round(x) : domain('Only 0 and 1 are allowed');
  const ints = w => { if (w.s.length > 1) rank(); return w.d.map(int); };
  const one = w => { if (w.d.length !== 1) length(); return w.d[0]; };
  const simple = w => !w.d.some(isA);

  const eq = (a, b) => typeof a === 'number' && typeof b === 'number'
    ? a === b || Math.abs(a - b) <= 1e-14 * Math.max(Math.abs(a), Math.abs(b)) : a === b;
  const same = (a, b) => {
    if (!isA(a) || !isA(b)) return !isA(a) && !isA(b) && eq(a, b);
    if (a.s.length !== b.s.length || a.s.some((n, i) => n !== b.s[i])) return false;
    if (!a.d.length) return same(fill(a), fill(b));
    return a.d.every((x, i) => same(x, b.d[i]));
  };
  const order = (a, b) => {
    if (!isA(a) && !isA(b)) {
      if (typeof a === typeof b) return typeof a === 'number' ? a - b : a.codePointAt(0) - b.codePointAt(0);
      return typeof a === 'number' ? -1 : 1;
    }
    a = un(a); b = un(b);
    for (let i = 0; i < a.d.length && i < b.d.length; i++) { const c = order(a.d[i], b.d[i]); if (c) return c; }
    return a.d.length - b.d.length || a.s.length - b.s.length;
  };

  // Splits a shape around one axis
  const around = (s, k) => [prod(s.slice(0, k)), s[k], prod(s.slice(k + 1))];
  const cells = w => {
    if (!w.s.length) return [w];
    const s = w.s.slice(1), n = prod(s), o = [];
    for (let i = 0; i < w.s[0]; i++) o.push(arr(s, w.d.slice(i * n, i * n + n), w));
    return o;
  };
  const items = w => w.s.length > 1 ? cells(w) : w.d;
  const pick = (w, rows) => {
    const s = w.s.slice(1), n = prod(s), d = [];
    for (const r of rows) for (let j = 0; j < n; j++) d.push(w.d[r * n + j]);
    return arr([rows.length, ...s], d, w);
  };
  // Fast lookup for whole numbers and characters, slow exact comparison for the rest
  const finder = list => {
    const quick = list.every(x => typeof x === 'string' || Number.isInteger(x));
    const map = new Map();
    if (quick) list.forEach((x, i) => { if (!map.has(x)) map.set(x, i); });
    return x => quick && (typeof x === 'string' || Number.isInteger(x)) ? (map.has(x) ? map.get(x) : -1) : list.findIndex(y => same(x, y));
  };
  const uniqueAt = list => {
    const seen = new Set(), quick = list.every(x => typeof x === 'string' || Number.isInteger(x)), at = [];
    list.forEach((x, i) => {
      if (quick ? !seen.has(x) : !at.some(j => same(list[j], x))) { seen.add(x); at.push(i); }
    });
    return at;
  };

  // ---------- scalar functions ----------
  const clean = r => {
    if (typeof r === 'number') { if (!Number.isFinite(r)) domain('The result is above the largest number'); return r + 0; }
    return r;
  };
  const each1 = f => { const g = x => isA(x) ? arr(x.s, x.d.map(g), x) : clean(f(x)); return g; };
  const each2 = f => {
    const g = (a, b) => {
      const p = isA(a), q = isA(b);
      if (!p && !q) return clean(f(a, b));
      if (!p) return arr(b.s, b.d.map(y => g(a, y)), 0);
      if (!q) return arr(a.s, a.d.map(x => g(x, b)), 0);
      if (a.d.length === 1 && (b.d.length !== 1 || a.s.length <= b.s.length)) return arr(b.s, b.d.map(y => g(a.d[0], y)), 0);
      if (b.d.length === 1) return arr(a.s, a.d.map(x => g(x, b.d[0])), 0);
      if (a.s.length !== b.s.length) rank();
      if (a.s.some((n, i) => n !== b.s[i])) length();
      return arr(a.s, a.d.map((x, i) => g(x, b.d[i])), 0);
    };
    return g;
  };
  const floor = x => { const r = Math.round(num(x)); return near(x, r) ? r : Math.floor(x); };
  const residue = (a, w) => {
    num(a); num(w);
    if (a === 0) return w;
    if (Number.isInteger(a) && Number.isInteger(w)) { const r = w % a; return r && r < 0 !== a < 0 ? r + a : r; }
    const q = w / a;
    return near(q, Math.round(q)) ? 0 : w - a * Math.floor(q);
  };
  const divide = (a, w) => num(w) === 0 ? num(a) === 0 ? 1 : domain('Division by zero') : num(a) / w;
  const power = (a, w) => { const r = Math.pow(num(a), num(w)); return Number.isNaN(r) ? domain('The result is a complex number, not available here') : r; };
  const log = w => num(w) > 0 ? Math.log(w) : domain('The logarithm needs a positive number');
  const gamma = x => {
    if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x));
    const g = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    x -= 1;
    let a = g[0];
    for (let i = 1; i < 9; i++) a += g[i] / (x + i);
    const t = x + 7.5;
    return Math.sqrt(2 * Math.PI) * Math.pow(t, x + 0.5) * Math.exp(-t) * a;
  };
  const factorial = w => {
    if (!Number.isInteger(num(w))) return gamma(w + 1);
    if (w < 0) domain('Factorial of a negative whole number');
    let r = 1;
    for (let i = 2; i <= w && r < Infinity; i++) r *= i;
    return r;
  };
  const binomial = (a, w) => {
    num(a); num(w);
    if (Number.isInteger(a) && Number.isInteger(w) && w >= 0) {
      if (a < 0 || a > w) return 0;
      let r = 1;
      for (let i = 1, k = Math.min(a, w - a); i <= k; i++) r = r * (w - k + i) / i;
      return Math.round(r) === r || r > 9e15 ? r : Math.round(r);
    }
    return gamma(w + 1) / (gamma(a + 1) * gamma(w - a + 1));
  };
  const gcd = (a, b) => { a = Math.abs(num(a)); b = Math.abs(num(b)); while (b > 1e-10 * Math.max(a, 1e-300)) [a, b] = [b, a % b]; return a; };
  const circle = (a, w) => {
    num(w);
    const f = { 0: x => Math.sqrt(1 - x * x), 1: Math.sin, 2: Math.cos, 3: Math.tan, 4: x => Math.sqrt(1 + x * x), 5: Math.sinh, 6: Math.cosh, 7: Math.tanh,
      '-1': Math.asin, '-2': Math.acos, '-3': Math.atan, '-4': x => Math.sqrt(x * x - 1), '-5': Math.asinh, '-6': Math.acosh, '-7': Math.atanh }[int(a)];
    const r = f ? f(w) : domain('Unknown code for ○');
    return Number.isNaN(r) ? domain('Value outside the range of the function') : r;
  };
  const roll = w => { const n = int(w); if (n < 0) domain(); return n === 0 ? Math.random() : IO + Math.floor(Math.random() * n); };
  const compare = f => (a, w) => f(num(a), num(w), eq(a, w)) ? 1 : 0;

  // ---------- function objects: m is the one-argument call, d the two-argument call ----------
  const missing = n => () => err('SYNTAX ERROR', n);
  const fn = (src, m, d, extra) => ({ F: 1, src, m: m || missing('This function needs two arguments'), d: d || missing('This function takes only one argument'), ...extra });
  const P = {};
  const scalar = (g, m, d, id) => {
    const p = m && each1(m), q = each2(d);
    P[g] = fn(g, p, q, { item: q, id });
  };
  scalar('+', x => num(x), (a, w) => num(a) + num(w), 0);
  scalar('-', x => -num(x), (a, w) => num(a) - num(w), 0);
  scalar('×', x => Math.sign(num(x)), (a, w) => num(a) * num(w), 1);
  scalar('÷', x => divide(1, num(x) === 0 ? domain('Division by zero') : x), divide, 1);
  scalar('*', x => Math.exp(num(x)), power, 1);
  scalar('⍟', log, (a, w) => a === 1 ? domain('Logarithm to base 1') : log(w) / log(a));
  scalar('○', x => Math.PI * num(x), circle);
  scalar('!', factorial, binomial, 1);
  scalar('|', x => Math.abs(num(x)), residue, 0);
  scalar('⌈', x => -floor(-num(x)), (a, w) => Math.max(num(a), num(w)), -Number.MAX_VALUE);
  scalar('⌊', floor, (a, w) => Math.min(num(a), num(w)), Number.MAX_VALUE);
  scalar('=', null, (a, w) => eq(a, w) ? 1 : 0, 1);
  scalar('≠', null, (a, w) => eq(a, w) ? 0 : 1, 0);
  scalar('<', null, compare((a, w, e) => a < w && !e), 0);
  scalar('≤', null, compare((a, w, e) => a < w || e), 1);
  scalar('>', null, compare((a, w, e) => a > w && !e), 0);
  scalar('≥', null, compare((a, w, e) => a > w || e), 1);
  scalar('∧', null, (a, w) => { const g = gcd(a, w); return g ? Math.abs(a * w) / g : 0; }, 1);
  scalar('∨', null, gcd, 0);
  scalar('⍲', null, (a, w) => 1 - bool(a) * bool(w));
  scalar('⍱', null, (a, w) => 1 - Math.max(bool(a), bool(w)));
  scalar('~', x => 1 - bool(x), () => 0);
  scalar('?', roll, () => 0);
  for (const g of '~?') { delete P[g].item; delete P[g].id; }

  // ---------- structure ----------
  const reshape = (a, w) => {
    const s = ints(a);
    if (s.some(n => n < 0)) domain('A shape cannot be negative');
    const n = room(prod(s)), d = new Array(n), src = w.d.length ? w.d : [fill(w)];
    for (let i = 0; i < n; i++) d[i] = src[i % src.length];
    return arr(s, d, w);
  };
  const reverse = (w, k) => {
    if (!w.s.length) return w;
    const [p, n, q] = around(w.s, k), d = [];
    for (let i = 0; i < p; i++) for (let j = n - 1; j >= 0; j--) for (let h = 0; h < q; h++) d.push(w.d[(i * n + j) * q + h]);
    return arr(w.s, d, w);
  };
  const rotate = (a, w, k) => {
    if (!w.s.length) return w;
    const [p, n, q] = around(w.s, k), d = [], by = a.d.map(int);
    if (by.length !== 1 && by.length !== p * q) length();
    for (let i = 0; i < p; i++) for (let j = 0; j < n; j++) for (let h = 0; h < q; h++) {
      const r = by.length === 1 ? by[0] : by[i * q + h];
      d.push(w.d[(i * n + ((j + r) % n + n) % n) * q + h]);
    }
    return arr(w.s, d, w);
  };
  const transpose = (a, w) => {
    const r = w.s.length, axes = a ? ints(a).map(x => x - IO) : w.s.map((_, i) => r - 1 - i);
    if (axes.length !== r) length();
    const m = r ? Math.max(...axes) + 1 : 0, s = [];
    for (let i = 0; i < m; i++) {
      const n = w.s.filter((_, j) => axes[j] === i);
      if (!n.length) domain('The axes must be consecutive');
      s.push(Math.min(...n));
    }
    const step = new Array(m).fill(0);
    for (let j = r - 1, p = 1; j >= 0; p *= w.s[j--]) step[axes[j]] += p;
    const d = [], at = new Array(m).fill(0), n = prod(s);
    for (let i = 0, o = 0; i < n; i++) {
      d.push(w.d[o]);
      for (let k = m - 1; k >= 0; k--) { o += step[k]; if (++at[k] < s[k]) break; o -= step[k] * s[k]; at[k] = 0; }
    }
    return arr(s, d, w);
  };
  const catenate = (a, w, k) => {
    const r = Math.max(a.s.length, w.s.length, 1);
    if (k === undefined) k = r - 1;
    if (!Number.isInteger(k)) {
      const at = Math.ceil(k), base = a.s.length ? a : w;
      if (a.s.length && w.s.length && a.s.join() !== w.s.join()) length();
      const grow = x => { x = x.s.length ? x : reshape(vec(base.s), x); const s = [...x.s]; s.splice(at, 0, 1); return { ...x, s }; };
      return catenate(grow(a), grow(w), at);
    }
    if (k < 0 || k >= r) err('INDEX ERROR', 'There is no such axis');
    const other = a.s.length === r ? a : w;
    const fit = x => {
      if (x.s.length === r) return x;
      if (!x.s.length) return !other.s.length ? { ...x, s: [1] } : reshape(vec(other.s.map((n, i) => i === k ? 1 : n)), x);
      if (x.s.length !== r - 1) rank();
      const s = [...x.s]; s.splice(k, 0, 1);
      return { ...x, s };
    };
    a = fit(a); w = fit(w);
    if (a.s.some((n, i) => i !== k && n !== w.s[i])) length();
    const [p, na, q] = around(a.s, k), nw = w.s[k], d = [];
    for (let i = 0; i < p; i++) {
      for (let j = 0; j < na * q; j++) d.push(a.d[i * na * q + j]);
      for (let j = 0; j < nw * q; j++) d.push(w.d[i * nw * q + j]);
    }
    return arr(a.s.map((n, i) => i === k ? na + nw : n), d, a.d.length || a.f !== undefined ? a : w);
  };
  // Copies a window of w that may start before it or end after it; missing places get the fill
  const windowOf = (w, from, s) => {
    const d = [], n = room(prod(s)), at = s.map(() => 0), f = fill(w), step = [];
    for (let i = w.s.length - 1, p = 1; i >= 0; p *= w.s[i--]) step[i] = p;
    for (let i = 0; i < n; i++) {
      let o = 0, ok = true;
      for (let k = 0; k < s.length; k++) { const x = from[k] + at[k]; if (x < 0 || x >= w.s[k]) { ok = false; break; } o += x * step[k]; }
      d.push(ok ? w.d[o] : f);
      for (let k = s.length - 1; k >= 0 && ++at[k] === s[k]; k--) at[k] = 0;
    }
    return arr(s, d, w);
  };
  const take = (a, w) => {
    const n = ints(a);
    if (!w.s.length) w = { ...w, s: n.map(() => 1) };
    if (n.length > w.s.length) length();
    const s = w.s.map((x, i) => i < n.length ? Math.abs(n[i]) : x);
    return windowOf(w, s.map((x, i) => i < n.length && n[i] < 0 ? w.s[i] - x : 0), s);
  };
  const drop = (a, w) => {
    const n = ints(a);
    if (!w.s.length) w = { ...w, s: n.map(() => 1) };
    if (n.length > w.s.length) length();
    const s = w.s.map((x, i) => i < n.length ? Math.max(0, x - Math.abs(n[i])) : x);
    return windowOf(w, s.map((_, i) => i < n.length && n[i] > 0 ? n[i] : 0), s);
  };
  const mix = w => {
    const list = (w.d.length ? w.d : [fill(w)]).map(un), r = Math.max(...list.map(x => x.s.length));
    if (!r) return arr(w.s, list.slice(0, w.d.length).map(x => x.d[0]), w);
    const full = list.map(x => ({ ...x, s: [...new Array(r - x.s.length).fill(1), ...x.s] }));
    const s = full[0].s.map((_, i) => Math.max(...full.map(x => x.s[i])));
    if (!w.d.length) return arr([...w.s, ...s], [], list[0]);
    room(w.d.length * prod(s));
    const d = [];
    for (const x of full) for (const y of x.s.every((n, i) => n === s[i]) ? x.d : windowOf(x, s.map(() => 0), s).d) d.push(y);
    return arr([...w.s, ...s], d, list[0]);
  };
  const split = (w, k) => {
    if (!w.s.length) return w;
    const [p, n, q] = around(w.s, k), d = [];
    for (let i = 0; i < p; i++) for (let h = 0; h < q; h++) { const c = []; for (let j = 0; j < n; j++) c.push(w.d[(i * n + j) * q + h]); d.push(vec(c, w)); }
    return arr(w.s.filter((_, i) => i !== k), d, vec([], w));
  };
  const enclose = w => ({ s: [], d: [box(w)] });
  const partitionedEnclose = (a, w) => {
    if (a.s.length > 1 || w.s.length !== 1) rank();
    let m = ints(a);
    if (m.length === 1 && !a.s.length) m = w.d.map(() => m[0]);
    if (m.length > w.d.length + 1) length();
    const d = [];
    w.d.forEach((x, i) => { for (let k = 0; k < (m[i] || 0); k++) d.push([]); if (d.length) d[d.length - 1].push(x); });
    for (let k = 0; k < (m[w.d.length] || 0); k++) d.push([]);
    return vec(d.map(c => vec(c, w)), vec([], w));
  };
  const partition = (a, w) => {
    if (a.s.length > 1 || w.s.length !== 1) rank();
    const m = a.s.length ? ints(a) : w.d.map(() => int(a.d[0])), d = [];
    if (m.length !== w.d.length) length();
    m.forEach((n, i) => { if (n > 0) { if (i === 0 || n > m[i - 1]) d.push([]); d[d.length - 1].push(w.d[i]); } });
    return vec(d.map(c => vec(c, w)), vec([], w));
  };
  const enlist = w => { const d = [], go = x => { if (isA(x)) x.d.forEach(go); else d.push(x); }; go(w); let f = fill(w); while (isA(f)) f = fill(f); return vec(d, f); };
  const depth = w => {
    const go = x => {
      if (!isA(x)) return [0, true];
      const c = x.d.length ? x.d.map(go) : [[0, true]];
      return [1 + Math.max(...c.map(y => y[0])), c.every(y => y[1] && y[0] === c[0][0])];
    };
    const [n, even] = w.s.length || isA(w.d[0]) ? go(w) : [0, true];
    return even ? n : -n;
  };
  const tally = w => w.s.length ? w.s[0] : 1;
  const iota = w => {
    if (w.s.length > 1) rank();
    const s = w.d.map(int);
    if (s.some(n => n < 0)) domain('⍳ needs numbers from 0 up');
    const n = room(prod(s)), d = [];
    if (s.length === 1) { for (let i = 0; i < n; i++) d.push(i + IO); return vec(d); }
    for (let i = 0; i < n; i++) d.push(vec(unravel(i, s)));
    return arr(s, d.length && !s.length ? [zilde()] : d);
  };
  const unravel = (i, s) => { const r = []; for (let k = s.length - 1; k >= 0; k--) { r[k] = i % s[k] + IO; i = Math.floor(i / s[k]); } return r; };
  const indexOf = (a, w) => {
    if (!a.s.length) rank();
    const list = items(a), find = finder(list), n = a.s[0];
    const look = x => { const i = find(x); return (i < 0 ? n : i) + IO; };
    if (a.s.length === 1) return arr(w.s, w.d.map(look));
    const r = a.s.length - 1, s = w.s.slice(0, w.s.length - r);
    if (w.s.length < r || w.s.slice(w.s.length - r).join() !== a.s.slice(1).join()) length();
    const m = prod(a.s.slice(1)), d = [];
    for (let i = 0; i < prod(s); i++) d.push(look(arr(a.s.slice(1), w.d.slice(i * m, i * m + m), w)));
    return arr(s, d);
  };
  const where = w => {
    const d = [];
    if (!w.s.length) rank();
    w.d.forEach((x, i) => { for (let k = int(x); k > 0; k--) d.push(w.s.length === 1 ? i + IO : vec(unravel(i, w.s))); });
    return vec(d, w.s.length === 1 ? 0 : vec(w.s.map(() => 0)));
  };
  const intervalIndex = (a, w) => {
    if (a.s.length !== 1) rank();
    return arr(w.s, w.d.map(x => { let n = 0; for (const y of a.d) if (order(y, x) <= 0) n++; return n - 1 + IO; }));
  };
  const find = (a, w) => {
    const r = w.s.length, s = [...new Array(Math.max(0, r - a.s.length)).fill(1), ...a.s], d = new Array(w.d.length).fill(0);
    if (a.s.length > r || s.some((n, i) => n > w.s[i])) return arr(w.s, d);
    for (let i = 0; i < d.length; i++) {
      const at = unravel(i, w.s).map(x => x - IO);
      if (at.every((x, k) => x + s[k] <= w.s[k]) && windowOf(w, at, s).d.every((x, j) => same(x, a.d[j]))) d[i] = 1;
    }
    return arr(w.s, d);
  };
  const grade = down => w => {
    if (!w.s.length) rank();
    const list = items(w), at = list.map((_, i) => i);
    at.sort((i, j) => (down ? order(list[j], list[i]) : order(list[i], list[j])) || i - j);
    return vec(at.map(i => i + IO));
  };
  const decode = (a, w) => {
    const n = w.s.length ? w.s[0] : 1, q = w.s.length ? prod(w.s.slice(1)) : 1;
    const m = a.s.length ? a.s[a.s.length - 1] : 1, p = a.s.length ? prod(a.s.slice(0, -1)) : 1, len = m === 1 ? n : m, d = [];
    if (n !== 1 && m !== 1 && n !== m) length();
    for (let i = 0; i < p; i++) for (let j = 0; j < q; j++) {
      let r = 0;
      for (let k = 0; k < len; k++) r = r * num(a.d[i * m + (m === 1 ? 0 : k)]) + num(w.d[(n === 1 ? 0 : k) * q + j]);
      d.push(clean(r));
    }
    return arr([...a.s.slice(0, -1), ...w.s.slice(1)], d);
  };
  const encode = (a, w) => {
    const n = a.s.length ? a.s[0] : 1, q = prod(a.s.slice(1)), d = new Array(room(a.d.length * w.d.length));
    for (let j = 0; j < q; j++) w.d.forEach((x, i) => {
      let r = num(x);
      for (let k = n - 1; k >= 0; k--) {
        const b = num(a.d[k * q + j]), v = residue(b, r);
        d[(k * q + j) * w.d.length + i] = clean(v);
        r = b === 0 ? 0 : (r - v) / b;
      }
    });
    return arr([...a.s, ...w.s], d);
  };
  // Least squares with Householder reflections; a square system is the special case with no leftover
  const solve = (w, a) => {
    if (w.s.length > 2 || a.s.length > 2) rank();
    const m = w.s.length ? w.s[0] : 1, n = w.s.length === 2 ? w.s[1] : 1, c = a.s.length === 2 ? a.s[1] : 1;
    if (m < n || (a.s.length ? a.s[0] : 1) !== m) length();
    const R = [];
    for (let i = 0; i < m; i++) R.push([...w.d.slice(i * n, i * n + n).map(num), ...a.d.slice(i * c, i * c + c).map(num)]);
    const size = Math.max(...w.d.map(Math.abs));
    for (let k = 0; k < n; k++) {
      let len = 0;
      for (let i = k; i < m; i++) len = Math.hypot(len, R[i][k]);
      if (len <= 1e-13 * size) domain('The matrix is singular');
      if (m > k + 1) {
        const v = R.slice(k).map(r => r[k]);
        v[0] += v[0] < 0 ? -len : len;
        const h = v.reduce((t, x) => t + x * x, 0);
        for (let j = k; j < n + c; j++) {
          let t = 0;
          for (let i = 0; i < v.length; i++) t += v[i] * R[k + i][j];
          for (let i = 0; i < v.length; i++) R[k + i][j] -= 2 * t / h * v[i];
        }
      }
    }
    const x = Array.from({ length: n }, () => []);
    for (let j = 0; j < c; j++) for (let i = n - 1; i >= 0; i--) {
      let t = R[i][n + j];
      for (let k = i + 1; k < n; k++) t -= R[i][k] * x[k][j];
      x[i][j] = clean(t / R[i][i]);
    }
    const top = Math.max(0, ...x.flat().map(Math.abs));
    return arr([...w.s.slice(1), ...a.s.slice(1)], x.flat().map(y => Math.abs(y) <= 1e-15 * top ? 0 : y));
  };
  const inverse = w => {
    const m = w.s.length ? w.s[0] : 1, d = [];
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) d.push(i === j ? 1 : 0);
    const r = solve(w, { s: [m, m], d });
    return arr(w.s.length === 2 ? r.s : w.s, r.d);
  };
  const deal = (a, w) => {
    const k = int(one(a)), n = int(one(w)), d = [], moved = new Map();
    if (k < 0 || k > n) domain('There are not enough numbers to draw from');
    for (let i = 0; i < room(k); i++) {
      const j = i + Math.floor(Math.random() * (n - i)), x = moved.has(j) ? moved.get(j) : j;
      moved.set(j, moved.has(i) ? moved.get(i) : i);
      d.push(x + IO);
    }
    return vec(d);
  };

  // ---------- indexing ----------
  const place = (x, n) => { const i = int(x) - IO; return i >= 0 && i < n ? i : err('INDEX ERROR', `Index out of range: here it goes from ${IO} to ${n - 1 + IO}`); };
  const offsets = (w, idx) => {
    if (idx.length === 1 && idx[0] && idx[0].d.some(isA)) {
      return [idx[0].s, idx[0].d.map(p => { const q = un(p).d; if (q.length !== w.s.length) rank(); return q.reduce((o, x, k) => o * w.s[k] + place(x, w.s[k]), 0); })];
    }
    if (idx.length !== w.s.length) rank();
    let at = [0], s = [];
    idx.forEach((x, k) => {
      const n = w.s[k], list = x ? x.d.map(y => place(y, n)) : Array.from({ length: n }, (_, i) => i), next = [];
      s = s.concat(x ? x.s : [n]);
      room(at.length * list.length);
      for (const o of at) for (const i of list) next.push(o * n + i);
      at = next;
    });
    return [s, at];
  };
  const index = (w, idx) => { const [s, at] = offsets(w, idx); return arr(s, at.map(i => w.d[i]), w); };
  const squad = (a, w) => {
    if (a.s.length > 1 || a.d.length > w.s.length) rank();
    return index(w, w.s.map((_, i) => i < a.d.length ? un(a.d[i]) : null));
  };
  const deepPick = (a, w) => {
    for (const p of a.d) {
      const q = un(p).d;
      if (q.length !== w.s.length) rank();
      w = un(w.d[q.reduce((o, x, k) => o * w.s[k] + place(x, w.s[k]), 0)]);
    }
    return w;
  };

  // ---------- replicate, reduce, scan ----------
  const replicate = (a, w, k) => {
    if (!w.s.length) w = { ...w, s: [1] };
    const [p, len, q] = around(w.s, k);
    let c = ints(a), n = len;
    if (c.length === 1) c = new Array(n).fill(c[0]);
    if (n === 1 && c.length !== 1) n = -c.filter(x => x >= 0).length;
    else if (c.filter(x => x >= 0).length !== n && c.length !== n) length();
    room(c.reduce((t, x) => t + Math.abs(x), 0) * p * q);
    const d = [], f = fill(w), wide = n < 0;
    let total = 0;
    c.forEach(x => { total += Math.abs(x); });
    for (let i = 0; i < p; i++) {
      let j = 0;
      for (const x of c) {
        for (let r = 0; r < Math.abs(x); r++) for (let h = 0; h < q; h++) d.push(x < 0 ? f : w.d[(i * len + (wide ? 0 : j)) * q + h]);
        if (x >= 0 || c.length === len) j++;
      }
    }
    return arr(w.s.map((y, i) => i === k ? total : y), d, w);
  };
  const expand = (a, w, k) => {
    if (!w.s.length) w = { ...w, s: [1] };
    const [p, n, q] = around(w.s, k), c = ints(a), d = [], f = fill(w);
    if (c.filter(x => x > 0).length !== n && n !== 1) length();
    let total = 0;
    c.forEach(x => { total += Math.max(1, Math.abs(x)); });
    for (let i = 0; i < p; i++) {
      let j = 0;
      for (const x of c) {
        for (let r = 0; r < Math.max(1, Math.abs(x)); r++) for (let h = 0; h < q; h++) d.push(x > 0 ? w.d[(i * n + (n === 1 ? 0 : j)) * q + h] : f);
        if (x > 0) j++;
      }
    }
    return arr(w.s.map((y, i) => i === k ? total : y), d, w);
  };
  const apply2 = f => f.item || ((a, w) => box(need(f.d(un(a), un(w)))));
  const reduce = (f, w, k) => {
    if (!w.s.length) return w;
    const [p, n, q] = around(w.s, k), s = w.s.filter((_, i) => i !== k), d = [], g = apply2(f);
    if (n === 0 && f.id === undefined && p * q) domain('This function has no identity element');
    for (let i = 0; i < p; i++) for (let h = 0; h < q; h++) {
      let r = n ? w.d[(i * n + n - 1) * q + h] : f.id;
      for (let j = n - 2; j >= 0; j--) r = g(w.d[(i * n + j) * q + h], r);
      d.push(r);
    }
    return arr(s, d, w);
  };
  const windowReduce = (f, a, w, k) => {
    if (!w.s.length) rank();
    const size = int(one(a)), m = Math.abs(size), [p, n, q] = around(w.s, k), c = n - m + 1, d = [], g = apply2(f);
    if (c < 0) length();
    for (let i = 0; i < p; i++) for (let j = 0; j < c; j++) for (let h = 0; h < q; h++) {
      const at = t => w.d[(i * n + j + (size < 0 ? m - 1 - t : t)) * q + h];
      let r = m ? at(m - 1) : f.id === undefined ? domain() : f.id;
      for (let t = m - 2; t >= 0; t--) r = g(at(t), r);
      d.push(r);
    }
    return arr(w.s.map((x, i) => i === k ? c : x), d, w);
  };
  const scan = (f, w, k) => {
    if (!w.s.length) return w;
    const [p, n, q] = around(w.s, k), d = new Array(w.d.length), g = apply2(f), quick = f.src.length === 1 && '+×⌈⌊∧∨≠='.includes(f.src);
    for (let i = 0; i < p; i++) for (let h = 0; h < q; h++) {
      const at = j => (i * n + j) * q + h;
      for (let j = 0; j < n; j++) {
        if (quick) { d[at(j)] = j ? g(d[at(j - 1)], w.d[at(j)]) : w.d[at(0)]; continue; }
        let r = w.d[at(j)];
        for (let t = j - 1; t >= 0; t--) r = g(w.d[at(t)], r);
        d[at(j)] = r;
      }
    }
    return arr(w.s, d, w);
  };
  const last = w => Math.max(0, w.s.length - 1);
  const axis = (x, w) => { const k = num(one(x)) - IO; if (Number.isInteger(k) && (k < 0 || k >= Math.max(1, w.s.length))) err('INDEX ERROR', 'There is no such axis'); return k; };

  // ---------- the other primitives ----------
  const prim = (g, m, d, extra) => { P[g] = fn(g, m, d, extra); };
  const along = (g, m, d, k) => prim(g, w => m(w, k(w)), (a, w) => d(a, w, k(w)), { ax: x => fn(g, w => m(w, axis(x, w)), (a, w) => d(a, w, axis(x, w))) });
  P['~'].d = (a, w) => { if (a.s.length > 1) rank(); const f = finder(w.d); return vec(a.d.filter(x => f(x) < 0), a); };
  P['?'].d = deal;
  P['≠'].m = w => { const at = new Set(uniqueAt(items(w))); return vec(items(w).map((_, i) => at.has(i) ? 1 : 0)); };
  prim('⍴', w => vec([...w.s]), reshape);
  prim(',', w => arr([w.d.length], w.d, w), (a, w) => catenate(a, w), { ax: x => fn(',', () => nonce(), (a, w) => catenate(a, w, num(one(x)) - IO)) });
  prim('⍪', w => arr([tally(w), prod(w.s.slice(1))], w.d, w), (a, w) => catenate(a, w, 0), { ax: x => fn('⍪', () => nonce(), (a, w) => catenate(a, w, num(one(x)) - IO)) });
  along('⌽', reverse, rotate, last);
  along('⊖', reverse, rotate, () => 0);
  prim('⍉', w => transpose(null, w), transpose);
  prim('↑', mix, take);
  prim('↓', w => split(w, last(w)), drop, { ax: x => fn('↓', w => split(w, axis(x, w)), () => nonce()) });
  prim('⊂', enclose, partitionedEnclose, { ax: x => fn('⊂', w => split(w, axis(x, w)), () => nonce()) });
  prim('⊃', w => un(w.d.length ? w.d[0] : fill(w)), deepPick);
  prim('⊆', w => simple(w) && w.s.length ? enclose(w) : w, partition);
  prim('⌷', w => w, squad);
  prim('⍋', grade(false), () => nonce('⍋ with a left argument is not available yet'));
  prim('⍒', grade(true), () => nonce('⍒ with a left argument is not available yet'));
  prim('⍳', iota, indexOf);
  prim('⍸', where, intervalIndex);
  prim('∊', enlist, (a, w) => { const f = finder(w.d); return arr(a.s, a.d.map(x => f(x) < 0 ? 0 : 1)); });
  prim('⍷', null, find);
  prim('∪', w => w.s.length ? pick(w, uniqueAt(items(w))) : vec(w.d), (a, w) => { if (a.s.length > 1 || w.s.length > 1) rank(); const f = finder(a.d); return vec([...a.d, ...w.d.filter(x => f(x) < 0)], a); });
  prim('∩', null, (a, w) => { if (a.s.length > 1 || w.s.length > 1) rank(); const f = finder(w.d); return vec(a.d.filter(x => f(x) >= 0), a); });
  prim('⊥', null, decode);
  prim('⊤', null, encode);
  prim('⊣', w => w, a => a);
  prim('⊢', w => w, (a, w) => w);
  prim('≡', w => un(depth(w)), (a, w) => un(same(a, w) ? 1 : 0));
  prim('≢', w => un(tally(w)), (a, w) => un(same(a, w) ? 0 : 1));
  prim('⌹', inverse, (a, w) => solve(w, a));
  prim('⍕', w => { const l = display(w); return w.s.length < 2 && l.length === 1 ? str(l[0]) : mix(vec(l.map(str), str(''))); }, (a, w) => {
    const c = ints(a), dec = c[c.length - 1], t = each => { const x = num(each).toFixed(Math.max(0, dec)).replace('-', '¯'); return c.length > 1 && c[0] ? x.padStart(c[0]) : x; };
    if (dec < 0) nonce();
    const n = w.s.length ? w.s[w.s.length - 1] : 1, rows = [];
    for (let i = 0; i < w.d.length; i += n) rows.push(w.d.slice(i, i + n).map(t));
    const wide = rows[0].map((_, j) => c.length > 1 && c[0] ? 0 : 1 + Math.max(...rows.map(r => r[j].length)));
    const lines = rows.map(r => r.map((x, j) => x.padStart(wide[j])).join(''));
    return w.s.length < 2 ? str(lines[0]) : arr([...w.s.slice(0, -1), lines[0].length], [...lines.join('')]);
  });
  along('/', () => err('SYNTAX ERROR'), replicate, last);
  along('⌿', () => err('SYNTAX ERROR'), replicate, () => 0);
  along('\\', () => err('SYNTAX ERROR'), expand, last);
  along('⍀', () => err('SYNTAX ERROR'), expand, () => 0);

  // ---------- operators ----------
  const isF = f => f && f.F;
  const wantF = f => isF(f) ? f : err('SYNTAX ERROR', 'A function is needed here');
  const need = v => v === undefined ? err('VALUE ERROR', 'The function gave no result') : v;
  const name = f => isF(f) ? f.train ? `(${f.src})` : f.src : isA(f) ? (t => f.s.length ? `(${t})` : t)(display(f).join(' ')) : '';
  const O1 = {}, O2 = {};
  const op1 = (g, f) => { O1[g] = { O: 1, src: g, f: (l, ...r) => { const h = f(l, ...r); if (isF(h)) h.src = name(l) + g; return h; } }; };
  const op2 = (g, f) => { O2[g] = { O: 2, src: g, f: (l, r) => { const h = f(l, r); if (isF(h)) h.src = name(l) + g + name(r); return h; } }; };
  const reducer = (run, wide, k) => l => {
    const f = wantF(l), make = q => fn('', w => run(f, w, q(w)), (a, w) => wide(f, a, w, q(w)));
    return { ...make(k), ax: x => make(w => axis(x, w)) };
  };
  op1('/', reducer(reduce, windowReduce, last));
  op1('⌿', reducer(reduce, windowReduce, () => 0));
  op1('\\', reducer(scan, () => err('SYNTAX ERROR'), last));
  op1('⍀', reducer(scan, () => err('SYNTAX ERROR'), () => 0));
  op1('¨', l => {
    const f = wantF(l);
    return fn('', w => arr(w.s, w.d.map(x => box(need(f.m(un(x))))), w), (a, w) => {
      const g = (x, y) => box(need(f.d(un(x), un(y))));
      if (a.d.length === 1 && a.s.length <= w.s.length) return arr(w.s, w.d.map(y => g(a.d[0], y)), w);
      if (w.d.length === 1) return arr(a.s, a.d.map(x => g(x, w.d[0])), a);
      if (a.s.length !== w.s.length) rank();
      if (a.s.join() !== w.s.join()) length();
      return arr(w.s, a.d.map((x, i) => g(x, w.d[i])), w);
    });
  });
  op1('⍨', l => isF(l) ? fn('', w => l.d(w, w), (a, w) => l.d(w, a)) : fn('', () => l, () => l));
  op1('⌸', l => {
    const f = wantF(l), go = (keys, w) => {
      const list = items(keys), find = finder(list), groups = new Map();
      list.forEach((x, i) => { const j = find(x); if (!groups.has(j)) groups.set(j, []); groups.get(j).push(i); });
      return mix(vec([...groups].map(([j, at]) => box(need(f.d(un(list[j]), w ? pick(w, at) : vec(at.map(i => i + IO))))))));
    };
    return fn('', w => go(w), (a, w) => tally(a) === tally(w) ? go(a, w) : length());
  });
  op2('⍣', (l, r) => {
    const f = wantF(l), go = (step, w) => {
      if (isF(r)) for (let i = 0; ; i++) { const n = need(step(w)); if (bool(one(r.d(n, w)))) return n; w = n; }
      const n = int(one(r));
      if (n < 0) nonce('Inverse functions are not available');
      for (let i = 0; i < n; i++) w = need(step(w));
      return w;
    };
    return fn('', w => go(x => f.m(x), w), (a, w) => go(x => f.d(a, x), w));
  });
  op2('∘', (l, r) => {
    if (isA(l)) { wantF(r); return fn('', w => r.d(l, w)); }
    if (isA(r)) return fn('', w => l.d(w, r));
    return fn('', w => l.m(need(r.m(w))), (a, w) => l.d(a, need(r.m(w))));
  });
  op2('⍛', (l, r) => { wantF(l); wantF(r); return fn('', w => r.d(need(l.m(w)), w), (a, w) => r.d(need(l.m(a)), w)); });
  op2('⍥', (l, r) => { wantF(l); wantF(r); return fn('', w => l.m(need(r.m(w))), (a, w) => { const y = need(r.m(w)); return l.d(need(r.m(a)), y); }); });
  op2('⍤', (l, r) => {
    const f = wantF(l);
    if (isF(r)) return fn('', w => f.m(need(r.m(w))), (a, w) => f.m(need(r.d(a, w))));
    const k = ints(r), ranks = k.length === 1 ? [k[0], k[0], k[0]] : k.length === 2 ? [k[1], k[0], k[1]] : k;
    const cut = (w, n) => {
      const c = n < 0 ? Math.max(0, w.s.length + n) : Math.min(n, w.s.length), s = w.s.slice(0, w.s.length - c), t = w.s.slice(w.s.length - c), m = prod(t);
      return [s, Array.from({ length: prod(s) }, (_, i) => arr(t, w.d.slice(i * m, i * m + m), w))];
    };
    return fn('', w => { const [s, c] = cut(w, ranks[0]); return mix(arr(s, c.map(x => box(need(f.m(x)))))); }, (a, w) => {
      const [s, x] = cut(a, ranks[1]), [t, y] = cut(w, ranks[2]);
      if (x.length !== 1 && y.length !== 1 && s.join() !== t.join()) length();
      const n = Math.max(x.length, y.length);
      return mix(arr(x.length === 1 ? t : s, Array.from({ length: n }, (_, i) => box(need(f.d(x[x.length === 1 ? 0 : i], y[y.length === 1 ? 0 : i]))))));
    });
  });
  op2('.', (l, r) => {
    const f = wantF(l), g = apply2(wantF(r)), h = apply2(f);
    return fn('', () => nonce('The determinant f.g is not available'), (a, w) => {
      const m = a.s.length ? a.s[a.s.length - 1] : 1, n = w.s.length ? w.s[0] : 1, len = m === 1 ? n : m, p = a.d.length / (m || 1), q = w.d.length / (n || 1), d = [];
      if (m !== n && m !== 1 && n !== 1) length();
      for (let i = 0; i < Math.floor(p); i++) for (let j = 0; j < Math.floor(q); j++) {
        let r0 = len ? undefined : f.id;
        for (let k = len - 1; k >= 0; k--) { const x = g(a.d[i * m + (m === 1 ? 0 : k)], w.d[(n === 1 ? 0 : k) * q + j]); r0 = r0 === undefined ? x : h(x, r0); }
        d.push(r0 === undefined ? domain() : r0);
      }
      return arr([...a.s.slice(0, -1), ...w.s.slice(1)], d);
    });
  });
  const outer = r => {
    const g = apply2(wantF(r));
    return fn('∘.' + name(r), null, (a, w) => { room(a.d.length * w.d.length); const d = []; for (const x of a.d) for (const y of w.d) d.push(g(x, y)); return arr([...a.s, ...w.s], d, a); });
  };
  op2('@', (l, r) => {
    const go = (a, w) => {
      const v = isF(r) ? need(r.m(w)) : r, m = prod(w.s.slice(1));
      let at, s;
      if (isF(r)) { if (v.d.length !== w.d.length) length(); at = []; v.d.forEach((x, i) => { if (bool(x)) at.push(i); }); s = [at.length]; }
      else if (v.d.some(isA)) [s, at] = offsets(w, [v]);
      else { at = v.d.flatMap(x => { const i = place(x, tally(w)); return Array.from({ length: m }, (_, j) => i * m + j); }); s = [...v.s, ...w.s.slice(1)]; }
      const old = arr(s, at.map(i => w.d[i]), w), put = isF(l) ? need(a ? l.d(a, old) : l.m(old)) : l, d = [...w.d];
      if (put.d.length !== 1 && put.d.length !== at.length && at.length % put.d.length) length();
      at.forEach((i, j) => { d[i] = put.d[j % put.d.length]; });
      return arr(w.s, d, w);
    };
    return fn('', w => go(null, w), go);
  });
  op2('⌺', (l, r) => {
    const f = wantF(l);
    if (r.s.length > 1) nonce('A stencil with steps is not available');
    const size = ints(r);
    return fn('', w => {
      if (size.length > w.s.length) rank();
      if (size.some(n => n % 2 === 0)) nonce('A stencil needs windows with odd sides');
      const s = w.s.slice(0, size.length), rest = w.s.slice(size.length), d = [];
      for (let i = 0; i < prod(s); i++) {
        const at = unravel(i, s).map((x, k) => x - IO - (size[k] - 1) / 2);
        const pad = at.map((x, k) => x < 0 ? -x : Math.min(0, s[k] - x - size[k]));
        d.push(box(need(f.d(vec(pad), windowOf(w, [...at, ...rest.map(() => 0)], [...size, ...rest])))));
      }
      return mix(arr(s, d));
    });
  });

  // ---------- text to tokens ----------
  const NAME = /[A-Za-zÀ-ÖØ-öø-ÿ_∆⍙]/, WORD = /[A-Za-zÀ-ÖØ-öø-ÿ_∆⍙0-9]/;
  function tokens(src) {
    const t = [];
    let i = 0;
    const bad = (note, p) => { const e = new AplError('SYNTAX ERROR', note); e.at = { src, p }; throw e; };
    const add = (type, n, more) => { t.push({ t: type, p: i, e: i + n, src, g: src.slice(i, i + n), ...more }); i += n; };
    while (i < src.length) {
      const c = src[i], m = /^¯?(?:\d+\.?\d*|\.\d+)(?:[Ee]¯?\d+)?/.exec(src.slice(i, i + 400));
      if (c === '\n' || c === '⋄') add('end', 1);
      else if (/\s/.test(c)) i++;
      else if (c === '⍝') while (i < src.length && src[i] !== '\n') i++;
      else if (m) {
        if (/[JjDdRr]/.test(src[i + m[0].length] || '')) bad('Complex numbers are not available', i);
        const v = Number(m[0].replace(/¯/g, '-'));
        if (!Number.isFinite(v)) bad('Number too large', i);
        // Numbers side by side are one list
        const l = t[t.length - 1];
        if (l && l.list && /^[^\S\n]+$/.test(src.slice(l.e, i))) { l.list.push(v + 0); l.v = vec(l.list); i += m[0].length; l.e = i; l.g = src.slice(l.p, i); }
        else add('val', m[0].length, { v: un(v + 0), list: [v + 0] });
      } else if (c === "'") {
        let j = i + 1, s = '';
        for (; ; j++) {
          if (j >= src.length || src[j] === '\n') bad('The quote that closes the text is missing', i);
          if (src[j] === "'") { if (src[j + 1] !== "'") break; j++; }
          s += src[j];
        }
        const l = [...s];
        add('val', j + 1 - i, { v: l.length === 1 ? un(l[0]) : str(s) });
      } else if (NAME.test(c)) { let j = i; while (j < src.length && WORD.test(src[j])) j++; add('name', j - i); }
      else if (c === '⎕') { let j = i + 1; while (j < src.length && WORD.test(src[j])) j++; add('name', j - i); t[t.length - 1].g = t[t.length - 1].g.toUpperCase(); }
      else if ('⍺⍵∇'.includes(c)) add('name', src[i + 1] === c ? 2 : 1);
      else if (c === '⍞') add('name', 1);
      else if (c === '⍬') add('val', 1, { v: zilde() });
      else if (c === '←') add('asg', 1);
      else if (c === ':') add('colon', src[i + 1] === ':' ? 2 : 1);
      else if ('()[]{};'.includes(c)) add(c, 1);
      else if ('/⌿\\⍀'.includes(c)) add('slash', 1);
      else if (P[c] || O1[c] || O2[c]) add('sym', 1);
      else if ('⍠⌶&→⍫⍙'.includes(c)) bad(`${c} is not available here yet`, i);
      else bad(`Unknown character: ${c}`, i);
    }
    return t;
  }
  // Groups brackets: () become 'par', [] 'idx' and {} 'dfn'
  function tree(t) {
    let i = 0;
    const fail = (tok, note) => { const e = new AplError('SYNTAX ERROR', note); e.at = { src: tok.src, p: tok.p }; throw e; };
    const until = close => {
      const from = t[i - 1], parts = [[]];
      for (; i < t.length;) {
        const k = t[i++];
        if (k.t === close) return [parts, k];
        if (k.t === '(') { const [p, z] = until(')'); if (p.length > 1) fail(k); parts[parts.length - 1].push({ ...k, t: 'par', k: p[0].filter(x => x.t !== 'end'), e: z.e }); }
        else if (k.t === '[') { const [p, z] = until(']'); parts[parts.length - 1].push({ ...k, t: 'idx', k: p.map(x => x.filter(y => y.t !== 'end')), e: z.e }); }
        else if (k.t === '{') { const [p, z] = until('}'); if (p.length > 1) fail(k); parts[parts.length - 1].push(body({ ...k, t: 'dfn', e: z.e }, p[0])); }
        else if (')]}'.includes(k.t)) fail(k, `${k.t} without its opening bracket`);
        else if (k.t === ';') { if (close !== ']') fail(k); parts.push([]); }
        else parts[parts.length - 1].push(k);
      }
      if (close) fail(from, `${from.t} is never closed`);
      return [parts];
    };
    return until(null)[0][0];
  }
  const statements = t => {
    const l = [[]];
    for (const k of t) if (k.t === 'end') l.push([]); else l[l.length - 1].push(k);
    return l.filter(x => x.length);
  };
  function body(tok, t) {
    const deep = k => k.g === '⍵⍵' ? 2 : k.g === '⍺⍺' || k.g === '∇∇' ? 1 : k.t === 'par' ? Math.max(0, ...k.k.map(deep)) : k.t === 'idx' ? Math.max(0, ...k.k.flat().map(deep)) : 0;
    tok.op = Math.max(0, ...t.map(deep));
    tok.lines = statements(t).map(l => {
      const at = l.findIndex(k => k.t === 'colon');
      return at < 0 ? { k: l } : { guard: l.slice(0, at), error: l[at].g === '::', k: l.slice(at + 1) };
    });
    tok.text = tok.src.slice(tok.p, tok.e);
    return tok;
  }

  // ---------- evaluation, right to left ----------
  const scope = up => ({ v: new Map(), up });
  const holder = (env, n) => { for (; env; env = env.up) if (env.v.has(n)) return env; };
  const SYS = {
    '⎕IO': () => un(IO), '⎕PP': () => un(PP), '⎕CT': () => un(1e-14), '⎕A': () => str('ABCDEFGHIJKLMNOPQRSTUVWXYZ'), '⎕D': () => str('0123456789'),
    '⎕TS': () => { const t = new Date(); return vec([t.getFullYear(), t.getMonth() + 1, t.getDate(), t.getHours(), t.getMinutes(), t.getSeconds(), t.getMilliseconds()]); },
    '⎕UCS': () => fn('⎕UCS', each1(x => typeof x === 'string' ? x.codePointAt(0) : int(x) >= 0 && x < 1114112 ? String.fromCodePoint(x) : domain())),
    '⎕C': () => fn('⎕C', each1(x => typeof x === 'string' ? x.toLowerCase() : x), (a, w) => each1(x => typeof x === 'string' ? int(one(a)) === 1 ? x.toUpperCase() : x.toLowerCase() : x)(w)),
  };
  const lookup = (n, env) => {
    if (n[0] === '⎕' && n.length > 1) return SYS[n] ? SYS[n]() : undefined;
    const h = holder(env, n);
    return h && h.v.get(n);
  };
  let calls = 0;
  function dfn(tok, env) {
    const make = (aa, ww) => {
      const run = (a, w) => {
        if (++calls > 4000) { calls = 0; err('WS FULL', 'Too many calls inside one another: is the stop condition missing?'); }
        const e = scope(env), v = e.v;
        v.set('⍵', w); v.set('⍺', a); v.set('∇', self);
        if (tok.op) { v.set('⍺⍺', aa); v.set('⍵⍵', ww); v.set('∇∇', op); }
        const guards = [];
        try {
          for (const l of tok.lines) {
            if (l.guard) {
              const g = need(expr(l.guard, e).v);
              if (l.error) { guards.unshift({ codes: ints(g), k: l.k }); continue; }
              if (!bool(one(g))) continue;
              return l.k.length ? expr(l.k, e).v : undefined;
            }
            if (l.k.length > 1 && l.k[0].g === '⍺' && l.k[1].t === 'asg') { if (v.get('⍺') === undefined) v.set('⍺', need(expr(l.k.slice(2), e).v)); continue; }
            const r = expr(l.k, e);
            if (!r.quiet) return r.v;
          }
        } catch (x) {
          const g = x instanceof AplError && guards.find(y => y.codes.includes(0) || y.codes.includes(CODES[x.apl]));
          if (!g) throw x;
          return g.k.length ? expr(g.k, e).v : undefined;
        } finally { calls = Math.max(0, calls - 1); }
      };
      const self = fn(tok.op ? '' : tok.text, w => run(undefined, w), run, { dfn: 1 });
      return self;
    };
    if (!tok.op) return make();
    const op = { O: tok.op, src: tok.text, f: (l, r) => { const h = make(l, r); h.src = name(l) + tok.text + (r === undefined ? '' : name(r)); return h; } };
    return op;
  }

  const words = (...l) => l.map(name).reduce((a, b) => a + (WORD.test(a.slice(-1)) && WORD.test(b[0]) ? ' ' : '') + b);
  const fork = (f, g, h) => ({ ...fn(words(f, g, h), w => { const y = need(h.m(w)); return g.d(isA(f) ? f : need(f.m(w)), y); }, (a, w) => { const y = need(h.d(a, w)); return g.d(isA(f) ? f : need(f.d(a, w)), y); }), train: 1 });
  const atop = (g, h) => ({ ...fn(words(g, h), w => g.m(need(h.m(w))), (a, w) => g.m(need(h.d(a, w)))), train: 1 });

  function expr(k, env) {
    const n = k.length, R = new Array(n), S = new Array(n);
    if (!n) return { v: undefined, quiet: true };
    const located = (i, f) => {
      try { return f(); } catch (e) {
        if (e instanceof AplError && !e.at && k[i]) e.at = { src: k[i].src, p: k[i].p };
        throw e;
      }
    };
    const get = i => R[i] !== undefined ? R[i] : R[i] = located(i, () => {
      const t = k[i];
      switch (t.t) {
        case 'val': return t.v;
        case 'par': return need(expr(t.k, env).v);
        case 'dfn': return dfn(t, env);
        case 'slash': return isOp(i) ? O1[t.g] : P[t.g];
        case 'sym': return P[t.g] || O1[t.g] || O2[t.g];
        case 'name': {
          if (t.g === '⎕' || t.g === '⍞') nonce('Keyboard input with ⎕ and ⍞ is not available');
          const v = lookup(t.g, env);
          return v === undefined ? err('VALUE ERROR', t.g === '⍺' ? 'The left argument is missing' : `${t.g} is not defined`) : v;
        }
        default: return err('SYNTAX ERROR');
      }
    });
    const isOp = i => S[i] !== undefined ? S[i] : S[i] = i > 0 && endsFn(i - 1);
    const kind = i => {
      if (i < 0) return '';
      const t = k[i];
      if (t.t === 'asg') return '←';
      if (t.t === 'idx') return 'X';
      if (t.t === 'slash') return isOp(i) ? 'M' : 'F';
      if (t.t === 'colon') return located(i, () => err('SYNTAX ERROR', 'The colon works only inside { }'));
      if (t.t === 'name' && (t.g === '⎕' || t.g === '⍞' || lookup(t.g, env) === undefined)) return 'A';
      const v = get(i);
      return isA(v) ? 'A' : v.F ? 'F' : v.O === 1 ? 'M' : 'D';
    };
    const isNoun = i => { while (i >= 0 && k[i].t === 'idx') i--; return kind(i) === 'A'; };
    const start = i => { // first token of the strand of values that ends at i
      let s = i + 1;
      for (let j = i; j >= 0;) { let b = j; while (b >= 0 && k[b].t === 'idx') b--; if (kind(b) !== 'A') break; s = b; j = b - 1; }
      return s;
    };
    const endsFn = i => { const q = kind(i); return q === 'F' || q === 'M' || (q === 'X' && !isNoun(i) && kind(i - 1) !== '←') || (isNoun(i) && kind(start(i) - 1) === 'D'); };
    const indices = i => { const l = []; for (let j = k[i].k.length - 1; j >= 0; j--) l.unshift(k[i].k[j].length ? need(expr(k[i].k[j], env).v) : null); return l; };
    const strand = (s, e) => {
      const l = [];
      for (let i = e; i >= s; i--) {
        const at = [];
        while (k[i].t === 'idx') { at.unshift([i, indices(i)]); i--; }
        let v = get(i);
        for (const [j, x] of at) v = located(j, () => index(v, x));
        if (k[i].list && !at.length) l.unshift(...k[i].list); else l.unshift(box(v));
      }
      return l.length === 1 ? un(l[0]) : vec(l);
    };
    const operand = i => {
      if (i < 0) err('SYNTAX ERROR', 'The operator has nothing to work on');
      if (isNoun(i)) { const s = start(i); if (kind(s - 1) !== 'D') return [strand(s, i), s - 1]; }
      return derived(i);
    };
    // Function that ends at token i, with its operators; returns it with the index of the token before it
    const derived = i => located(i, () => {
      const q = kind(i);
      if (q === 'X' && !isNoun(i)) {
        const [f, j] = derived(i - 1), x = indices(i);
        if (!f.ax || x.length !== 1 || !x[0]) nonce('This function takes no axis in square brackets');
        return [f.ax(x[0]), j];
      }
      if (q === 'M') { const op = get(i), [l, j] = operand(i - 1); return [op.f(l), j]; }
      if (q !== 'F' && !isNoun(i)) err('SYNTAX ERROR');
      const s = q === 'F' ? i : start(i);
      if (kind(s - 1) === 'D') {
        const op = get(s - 1), r = q === 'F' ? get(i) : strand(s, i);
        if (op === O2['.'] && s > 1 && k[s - 2].g === '∘') return [outer(r), s - 3];
        const [l, j] = operand(s - 2);
        return [op.f(l, r), j];
      }
      return q === 'F' ? [get(i), i - 1] : err('SYNTAX ERROR');
    });
    const text = from => k[from].src.slice(k[from].p, k[n - 1].e).trim();

    // Stores v in the target left of the arrow at i; returns the index of the token before the target
    const assign = (i, v) => located(i, () => {
      let j = i - 1, change;
      if (j < 0) err('SYNTAX ERROR', 'The name to the left of ← is missing');
      if (k[j].t === 'name' ? 'FM'.includes(kind(j)) && j > 0 && (k[j - 1].t === 'name' || k[j - 1].t === 'idx') : k[j].t !== 'par' && k[j].t !== 'idx' && endsFn(j)) [change, j] = derived(j);
      if (j < 0) err('SYNTAX ERROR');
      const t = k[j];
      if (t.t === 'idx') {
        const b = k[j - 1];
        if (!b || b.t !== 'name') err('SYNTAX ERROR');
        const h = holder(env, b.g), old = h && h.v.get(b.g);
        if (!isA(old)) err('VALUE ERROR', `${b.g} is not defined`);
        const [s, at] = offsets(old, indices(j)), d = [...old.d];
        if (change) v = need(change.d(arr(s, at.map(x => old.d[x]), old), v));
        if (!isA(v)) domain();
        if (v.d.length !== 1 && v.d.length !== at.length) length();
        at.forEach((x, y) => { d[x] = v.d[v.d.length === 1 ? 0 : y]; });
        h.v.set(b.g, arr(old.s, d, old));
        return j - 2;
      }
      if (t.t === 'par') {
        if (change || !t.k.length || !t.k.every(x => x.t === 'name')) nonce('Selective assignment is not available');
        if (!isA(v) || (v.d.length !== 1 && v.d.length !== t.k.length)) length();
        t.k.forEach((x, y) => env.v.set(x.g, un(v.d[v.d.length === 1 ? 0 : y])));
        return j - 1;
      }
      if (t.t !== 'name') err('SYNTAX ERROR', 'A name is needed to the left of ←');
      let m = j;
      while (!change && m > 0 && k[m - 1].t === 'name' && kind(m - 1) === 'A') m--;
      if (m < j) {
        if (!isA(v) || (v.d.length !== 1 && v.d.length !== j - m + 1)) length();
        for (let x = m; x <= j; x++) env.v.set(k[x].g, un(v.d[v.d.length === 1 ? 0 : x - m]));
        return m - 1;
      }
      if (t.g === '⎕' || t.g === '⍞') { emit(v); return j - 1; }
      if (t.g === '⎕IO') { const x = int(one(v)); if (x !== 0 && x !== 1) domain('⎕IO can only be 0 or 1'); IO = x; return j - 1; }
      if (t.g === '⎕PP') { const x = int(one(v)); if (x < 1 || x > 17) domain('⎕PP goes from 1 to 17'); PP = x; return j - 1; }
      if (/^[⎕⍵∇]|^⍺⍺/.test(t.g)) err('SYNTAX ERROR', `${t.g} cannot be assigned`);
      if (change) {
        const h = holder(env, t.g), old = h && h.v.get(t.g);
        if (old === undefined) err('VALUE ERROR', `${t.g} is not defined`);
        h.v.set(t.g, need(change.d(old, v)));
      } else env.v.set(t.g, isA(v) ? v : { ...v, code: text(i + 1) });
      return j - 1;
    });

    let i = n - 1, v, quiet = false;
    const lastKind = kind(i);
    if ((lastKind === 'M' || lastKind === 'D') && (n === 1 || k[n - 2].t === 'asg')) { v = get(i); i--; }
    else if (isNoun(i) && kind(start(i) - 1) !== 'D') { const s = start(i); v = strand(s, i); i = s - 1; }
    else {
      const t = [];
      while (i >= 0 && k[i].t !== 'asg') {
        if (isNoun(i) && kind(start(i) - 1) !== 'D') { const s = start(i); t.unshift(strand(s, i)); i = s - 1; }
        else { const [f, j] = derived(i); t.unshift(f); i = j; }
      }
      v = t.pop();
      while (t.length > 1) { const g = wantF(t.pop()); v = fork(t.pop(), g, v); }
      if (t.length) v = atop(wantF(t.pop()), v);
    }
    while (i >= 0) {
      if (k[i].t === 'asg') { need(v); i = assign(i, v); quiet = true; continue; }
      if (!isA(need(v))) located(i, () => err('SYNTAX ERROR'));
      const at = i, [f, j] = derived(i);
      quiet = false;
      if (j >= 0 && k[j].t !== 'asg' && isNoun(j)) {
        const s = start(j);
        if (kind(s - 1) !== 'D') { const a = strand(s, j), w = v; v = located(at, () => f.d(a, w)); i = s - 1; if (i >= 0) need(v); continue; }
      }
      const w = v;
      v = located(at, () => f.m(w));
      i = j;
      if (i >= 0) need(v);
    }
    return { v, quiet };
  }
  P['⍎'] = fn('⍎', w => {
    if (w.s.length > 1 || w.d.some(x => typeof x !== 'string')) domain('⍎ needs a text');
    let r;
    for (const l of statements(tree(tokens(w.d.join(''))))) r = expr(l, globals).v;
    return r;
  });

  // ---------- display ----------
  function number(x, exponent) {
    if (!exponent && Number.isInteger(x) && Math.abs(x) < Math.pow(10, PP)) return String(x).replace('-', '¯');
    let [m, e] = x.toExponential(PP - 1).split('e');
    e = Number(e);
    if (m.includes('.')) m = m.replace(/\.?0+$/, '');
    if (!exponent && e >= -6 && e < PP) return x.toPrecision(PP).includes('e') ? Number(x.toPrecision(PP)).toFixed(20).replace(/0+$/, '').replace('-', '¯') : (t => t.includes('.') ? t.replace(/\.?0+$/, '') : t)(x.toPrecision(PP)).replace('-', '¯');
    return (m + 'E' + e).replace(/-/g, '¯');
  }
  const item = x => typeof x === 'string' ? x : number(x);
  const rowsOf = w => { const n = w.s[w.s.length - 1], r = []; for (let i = 0; i < w.d.length; i += n || 1) r.push(w.d.slice(i, i + n)); return r; };
  // Blank lines between the planes of arrays with more than two axes
  const planes = (w, lines, per) => {
    if (w.s.length < 3) return lines;
    const o = [], n = w.s.slice(0, -1);
    for (let i = 0; i < prod(n); i++) {
      if (i) for (let k = n.length - 1, p = n[k]; k > 0 && i % p === 0; p *= n[--k]) o.push('');
      o.push(...per(i));
    }
    return o;
  };
  function display(w) {
    if (!simple(w)) return boxed(w);
    if (!w.s.length) return [item(w.d[0])];
    if (w.s.length === 1) {
      let t = '';
      w.d.forEach((x, i) => { t += (i && !(typeof x === 'string' && typeof w.d[i - 1] === 'string') ? ' ' : '') + item(x); });
      return [t];
    }
    if (!w.d.length) return [];
    const rows = rowsOf(w), n = rows[0].length, cols = [];
    for (let j = 0; j < n; j++) {
      const c = rows.map(r => r[j]), chars = c.every(x => typeof x === 'string');
      let text = c.map(item);
      if (!chars && text.some((t, i) => typeof c[i] === 'number' && t.includes('E'))) {
        text = c.map(x => typeof x === 'number' ? number(x, true) : x);
        const digits = t => t.includes('.') ? t.indexOf('E') - t.indexOf('.') : 0, most = Math.max(...text.map(digits));
        text = text.map(t => digits(t) < most && t.includes('E') ? t.replace('E', (t.includes('.') ? '' : '.') + '0'.repeat(most - (digits(t) || 1)) + 'E') : t);
        text = text.map(t => t.padEnd(Math.max(...text.map(x => x.length))));
      }
      if (!chars) {
        const cut = text.map((t, i) => typeof c[i] === 'string' ? [t, ''] : t.includes('E') ? [t, ''] : t.includes('.') ? [t.slice(0, t.indexOf('.')), t.slice(t.indexOf('.'))] : [t, '']);
        const l = Math.max(...cut.map(x => x[0].length)), r = Math.max(...cut.map(x => x[1].length));
        cols.push({ chars, text: cut.map(x => x[0].padStart(l) + x[1].padEnd(r)) });
      } else cols.push({ chars, text });
    }
    const lines = rows.map((_, i) => cols.map((c, j) => (j && !(c.chars && cols[j - 1].chars) ? ' ' : '') + c.text[i]).join('').trimEnd());
    return planes(w, lines, i => [lines[i]]);
  }
  function boxed(w) {
    const grid = w.s.length ? rowsOf(w) : [w.d], cell = grid.map(r => r.map(x => display(un(x))));
    if (!w.d.length) return [''];
    const wide = grid[0].map((_, j) => Math.max(...cell.map(r => Math.max(0, ...r[j].map(t => [...t].length)))));
    const line = (a, b, c) => a + wide.map(n => '─'.repeat(n)).join(b) + c;
    const row = r => {
      const h = Math.max(1, ...r.map(c => c.length)), o = [];
      for (let y = 0; y < h; y++) o.push('│' + r.map((c, j) => { const t = c[y] || ''; return t + ' '.repeat(wide[j] - [...t].length); }).join('│') + '│');
      return o;
    };
    const n = w.s.length > 1 ? w.s[w.s.length - 2] : 1, o = [];
    for (let i = 0; i < cell.length; i += n) {
      o.push(line('┌', '┬', '┐'));
      cell.slice(i, i + n).forEach((r, y) => { if (y) o.push(line('├', '┼', '┤')); o.push(...row(r)); });
      o.push(line('└', '┴', '┘'));
    }
    return o;
  }
  const source = f => f.code || f.src;

  // ---------- session ----------
  function emit(v) {
    if (v === undefined) return;
    if (!isA(v)) { out.push({ text: source(v) }); return; }
    let l = display(v);
    if (l.length > 1500) l = [...l.slice(0, 1500), `… ${l.length - 1500} more lines`];
    const text = l.join('\n');
    out.push({ text: text.length > 2e5 ? text.slice(0, 2e5) + ' …' : text, wrap: v.s.length === 1 && simple(v), value: v.d.length <= 20000 ? v : { s: v.s, big: true } });
  }
  const clear = () => { globals = scope(null); IO = 1; PP = 10; };
  clear();

  function command(line) {
    const c = line.trim().toLowerCase(), names = p => [...globals.v].filter(([, v]) => p(v)).map(([n]) => n).sort().join('  ');
    if (c === ')clear') { clear(); out.push({ text: 'clear ws' }); }
    else if (c === ')vars') out.push({ text: names(isA) });
    else if (c === ')fns') out.push({ text: names(v => v.F) });
    else if (c === ')ops') out.push({ text: names(v => v.O) });
    else out.push({ text: 'Available commands: )clear  )vars  )fns  )ops' });
  }
  function run(src) {
    out = []; calls = 0;
    src = src.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ');
    let error;
    try {
      if (/^\s*[)\]]/.test(src)) command(src);
      else for (const l of statements(tree(tokens(src)))) {
        if (l.length > 1 && l[0].g === '⍺') err('SYNTAX ERROR', '⍺ works only inside { }');
        const r = expr(l, globals);
        if (!r.quiet) emit(r.v);
      }
    } catch (e) {
      if (e instanceof AplError) {
        error = { name: e.apl, note: e.note };
        if (e.at) {
          const from = e.at.src.lastIndexOf('\n', e.at.p - 1) + 1, to = e.at.src.indexOf('\n', e.at.p);
          error.line = e.at.src.slice(from, to < 0 ? undefined : to);
          error.col = [...e.at.src.slice(from, e.at.p)].length;
        }
      } else if (e instanceof RangeError) error = { name: 'WS FULL', note: 'Too many calls inside one another: is the stop condition missing?' };
      else throw e;
    }
    return { out, error, names: workspace(), io: IO, pp: PP };
  }
  const workspace = () => [...globals.v].map(([n, v]) => isA(v)
    ? { name: n, shape: v.s, value: v.d.length <= 20000 ? v : null }
    : { name: n, code: source(v), op: v.O || 0 });
  // Puts back what a stopped worker had
  function restore(list, io, pp) {
    IO = io; PP = pp;
    for (const x of list) {
      if (x.value) globals.v.set(x.name, x.value);
      else if (x.code) try { expr(tree(tokens(`${x.name}←${x.code}`)), globals); } catch (e) { /* a function that needs a lost value */ }
    }
  }
  return { run, restore, display, clear };
}
if (typeof module !== 'undefined') module.exports = aplEngine;
