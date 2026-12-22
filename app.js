'use strict';
const $ = id => document.getElementById(id);
const make = (tag, className, text) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
};
const button = (className, text, click) => {
  const b = make('button', className, text);
  b.type = 'button';
  b.onclick = click;
  return b;
};

const line = $('line'), session = $('session');
const all = GLYPHS.flat(), byKey = {}, byPair = {}, byGlyph = {};
for (const x of all) {
  byGlyph[x.g] = x;
  if (x.key) byKey[x.key] = x;
  for (const p of x.pairs) byPair[p] = x.g;
}

// Settings stay in this browser. A page opened from disk may not be allowed to keep them.
const kept = (name, value) => {
  try {
    if (value === undefined) return localStorage.getItem('tryapl-' + name);
    localStorage.setItem('tryapl-' + name, value);
  } catch { /* works without them */ }
  return null;
};

// Texts are written in English and looked up in italian.js. {} stands for a part that changes.
let language = kept('language') === 'it' ? 'it' : 'en';
const patterns = Object.keys(ITALIAN).filter(k => k.includes('{}')).sort((a, b) => b.length - a.length)
  .map(k => [new RegExp('^' + k.split('{}').map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.*)') + '$', 's'), ITALIAN[k]]);
function t(text) {
  if (language === 'en' || !text) return text;
  if (ITALIAN[text]) return ITALIAN[text];
  for (const [from, to] of patterns) {
    const m = from.exec(text);
    if (m) { let i = 0; return to.replace(/\{\}/g, () => m[++i]); }
  }
  return text;
}
// The texts and labels of index.html, kept in English to translate them again
const fixed = [];
{
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode, text = n.data.trim();
    if (text && !n.parentElement.closest('.prefix, #language, #pause, #toggle, #about')) fixed.push([n.data.split(text), text, v => { n.data = v; }]);
  }
  for (const e of document.querySelectorAll('[aria-label]')) if (!e.closest('#language')) fixed.push([['', ''], e.getAttribute('aria-label'), v => e.setAttribute('aria-label', v)]);
  for (const e of document.querySelectorAll('[title]')) fixed.push([['', ''], e.title, v => { e.title = v; }]);
}

// ---------- running ----------
let worker, local, running = false, slow, last = { names: [], io: 1, pp: 10 }, waiting = [];
function start() {
  const code = `const e = (${aplEngine})(); onmessage = m => {
    if (m.data.names) return e.restore(m.data.names, m.data.io, m.data.pp);
    try { postMessage(e.run(m.data)); } catch (x) { postMessage({ failed: String(x) }); }
  };`;
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  try {
    worker = new Worker(url);
    worker.onmessage = m => finish(m.data);
    worker.onerror = alone;
    if (last.names.length || last.io !== 1 || last.pp !== 10) worker.postMessage({ names: last.names, io: last.io, pp: last.pp });
  } catch { alone(); }
}
// Browsers without workers for local files run in the page, where nothing can be stopped
function alone() {
  worker = null;
  local = aplEngine();
  local.restore(last.names, last.io, last.pp);
  if (running) finish(local.run(running));
}

// The page opened by dyalog/start.cmd gets a key for the Dyalog APL of this computer
let engine = 'page', other = null, asked = 0, cleared;
const key = (/^#([\dA-F]{32})$/.exec(location.hash) || [])[1] || memory();
function memory(value) {
  try { return value ? sessionStorage.setItem('tryapl-key', value) : sessionStorage.getItem('tryapl-key'); } catch { return null; }
}
async function ask(what, about) {
  const r = await fetch('/' + what, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tryapl': key }, body: JSON.stringify(about) });
  if (!r.ok) throw new Error(r.status);
  const answer = await r.json();
  const open = v => { if (v.c !== undefined) { v.d = [...v.c]; v.f = ' '; } else if (v.d) for (const x of v.d) if (nested(x)) open(x); };
  for (const o of [...answer.out || [], ...answer.names || []]) if (o.value) open(o.value);
  return answer;
}
async function send(source) {
  const turn = ++asked;
  let r;
  await cleared;
  try { r = await ask('Run', source); } catch { r = { lost: true }; }
  if (turn !== asked) return;
  if (!r.lost) return finish(r);
  idle();
  waiting = [];
  note('Dyalog does not answer. Open dyalog/start.cmd again, or choose Page at the top.');
}
// Dyalog cannot stop some calculations, like a function that calls itself for ever
function halt() {
  return Promise.race([ask('Stop', 0), new Promise((_, no) => setTimeout(no, 3000))]);
}
function leave(text) {
  asked++;
  idle();
  waiting = [];
  if (text) note(text);
}
function use(name) {
  if (name === engine) return;
  if (running && engine === 'dyalog') { halt().catch(() => {}); leave(); } else if (running) stop();
  engine = name;
  [last, other] = [other || { names: [], io: 1, pp: 10 }, last];
  engines();
  names();
  note(name === 'page' ? 'Now the page runs the code. Each engine has its own names.' : 'Now Dyalog APL runs the code. Each engine has its own names.');
  line.focus();
}
function engines() {
  for (const b of $('engine').children) b.setAttribute('aria-pressed', b.value === engine);
  $('about').textContent = t(!key ? 'The page runs the code by itself. To use the Dyalog APL of this computer, open dyalog/start.cmd.'
    : engine === 'page' ? 'The page runs the code by itself. Choose Dyalog at the top for the real one.' : `Dyalog APL ${last.version || ''} of this computer runs the code. It can also read and write its files.`);
}
async function connect() {
  if (!key) return;
  memory(key);
  if (location.hash) history.replaceState(null, '', location.pathname);
  $('engine').hidden = false;
  $('engine').onclick = e => { if (e.target.value) use(e.target.value); };
  try {
    other = await ask('Version', 0);
    use('dyalog');
  } catch { note('Dyalog does not answer. Open dyalog/start.cmd again, or choose Page at the top.'); }
}

function run(source) {
  if (!source.trim()) return;
  if (running) { waiting.push(source); return; }
  // What people type in other consoles, unless it is a name of theirs
  if (/^\s*(cls|clear)\s*$/i.test(source) && !last.names.some(n => n.name === source.trim())) { session.replaceChildren(); return next(); }
  const input = button('in', source.replace(/^/gm, '      '), () => put(source));
  input.title = t('Bring this line back below');
  session.append(input);
  running = source;
  if (local && engine === 'page') finish(local.run(source));
  else {
    if (engine === 'page') worker.postMessage(source); else send(source);
    slow = setTimeout(() => { $('stop').hidden = false; $('go').hidden = true; }, 300);
  }
  session.scrollTop = session.scrollHeight;
}
function idle() {
  running = false;
  clearTimeout(slow);
  $('stop').hidden = true;
  $('go').hidden = false;
}
function finish(r) {
  const source = running;
  idle();
  if (r.failed) { note('Program error: ' + r.failed); return next(); }
  last = r;
  let shown;
  for (const o of r.out) {
    const p = make('pre', o.wrap ? 'out wrap' : 'out', o.text || ' ');
    if (o.value) {
      shown = [o.value, p];
      p.classList.add('pick');
      p.title = t('Show in the view');
      p.onclick = () => { if (!String(getSelection())) { show(o.value, p); front(true); } };
    }
    session.append(p);
  }
  if (r.error) {
    const { name, note: why, line: at, col } = r.error;
    session.append(make('pre', 'err', name + (at === undefined ? '' : `\n${at}\n${' '.repeat(col)}∧`)));
    if (why) note(why);
  }
  const named = !shown && !r.error && /(?:^|[⋄\n])\s*([\p{L}_∆⍙][\p{L}\d_∆⍙]*)[^⋄\n]*←[^⋄\n]*$/u.exec(source);
  const x = named && r.names.find(n => n.name === named[1]);
  if (shown) show(...shown);
  else if (x && x.value) show(x.value, null, x.name);
  names();
  session.scrollTop = session.scrollHeight;
  next();
}
const next = () => { if (waiting.length) run(waiting.shift()); };
function note(text) {
  const p = make('p', 'note', t(text));
  p.english = text;
  session.append(p);
  session.scrollTop = session.scrollHeight;
}
function stop() {
  if (!running) return;
  if (engine === 'dyalog') {
    waiting = [];
    const turn = asked;
    halt().catch(() => { if (running && turn === asked) leave('Dyalog cannot stop this calculation. Close its window and open dyalog/start.cmd again.'); });
    return;
  }
  if (!worker) return;
  worker.terminate();
  waiting = [];
  idle();
  start();
  note('Stopped. The names defined before are still there.');
  line.focus();
}

// ---------- line being typed ----------
const past = [];
let place = 0;
function grow() {
  line.style.height = 'auto';
  line.style.height = Math.min(190, line.scrollHeight + 2) + 'px';
}
function put(text) {
  line.value = text;
  line.setSelectionRange(text.length, text.length);
  grow();
  line.focus();
}
function insert(text) {
  line.setRangeText(text, line.selectionStart, line.selectionEnd, 'end');
  grow();
  line.focus();
}
function erase() {
  const a = line.selectionStart, b = line.selectionEnd;
  if (a === b && a) {
    const before = [...line.value.slice(0, a)].pop();
    line.setRangeText('', a - before.length, a, 'end');
  } else line.setRangeText('', a, b, 'end');
  grow();
  line.focus();
}
function move(n) {
  const at = Math.max(0, Math.min(line.value.length, line.selectionStart + n));
  line.setSelectionRange(at, at);
  line.focus();
}
// Lines are complete when every bracket outside texts and comments is closed
const open = text => {
  let n = 0;
  for (const c of text.replace(/'[^'\n]*'/g, '').replace(/⍝.*/g, '')) n += '([{'.includes(c) ? 1 : ')]}'.includes(c) ? -1 : 0;
  // Dyalog also takes functions written between two ∇
  return n > 0 || engine === 'dyalog' && (text.match(/^ *∇|\n *∇/g) || []).length % 2 > 0;
};
function submit() {
  const text = line.value.trimEnd();
  if (!text.trim()) return;
  if (open(text)) { insert('\n'); return; }
  if (past[past.length - 1] !== text) past.push(text);
  place = past.length;
  line.value = '';
  grow();
  run(text);
}
function recall(step) {
  const to = place + step;
  if (to < 0 || to > past.length) return;
  place = to;
  put(past[to] || '');
}
function combine() {
  const a = line.selectionStart, g = a === line.selectionEnd && byPair[line.value.slice(Math.max(0, a - 2), a)];
  if (g) line.setRangeText(g, a - 2, a, 'end');
  return !!g;
}
$('entry').onsubmit = e => { e.preventDefault(); submit(); line.focus(); };
$('stop').onclick = stop;
line.oninput = grow;

// ---------- physical keyboard ----------
const US = [['Backquote', '`~'], ...[...'1234567890'].map((c, i) => ['Digit' + c, c + '!@#$%^&*()'[i]]), ['Minus', '-_'], ['Equal', '=+'],
  ...[...'QWERTYUIOP'].map(c => ['Key' + c, c.toLowerCase() + c]), ['BracketLeft', '[{'], ['BracketRight', ']}'], ['Backslash', '\\|'],
  ...[...'ASDFGHJKL'].map(c => ['Key' + c, c.toLowerCase() + c]), ['Semicolon', ';:'], ['Quote', '\'"'],
  ...[...'ZXCVBNM'].map(c => ['Key' + c, c.toLowerCase() + c]), ['Comma', ',<'], ['Period', '.>'], ['Slash', '/?']];
const codes = Object.fromEntries(US);
// What an Italian keyboard has printed in the same places
const IT = { '`': '\\', '-': '\'', '=': 'ì', '[': 'è', ']': '+', '\\': 'ù', ';': 'ò', '\'': 'à', '/': '-' };
let prefix, layout, armed = false, held = false, abc = false;
const label = c => layout === 'it' && IT[c] || c;

line.onkeydown = e => {
  if (demo) { quit(e.key !== 'Escape'); if (e.key === 'Escape') { e.preventDefault(); return; } }
  if (e.isComposing || /^(Shift|Control|Alt|AltGraph|Meta|CapsLock)$/.test(e.key)) return;
  const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
  if (armed) {
    arm(false);
    if (e.key === ' ') { e.preventDefault(); insert(prefix); return; }
    const pair = codes[e.code], x = byKey[pair ? pair[+e.shiftKey] : e.key];
    if (x) { e.preventDefault(); insert(x.g); flash(e.code); return; }
    if (e.key === 'Escape') return;
  }
  if (e.key === prefix && !e.ctrlKey && !e.metaKey) { e.preventDefault(); arm(true); return; }
  if (!plain) return;
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
  else if (e.key === 'Tab' && !e.shiftKey) { if (combine()) { e.preventDefault(); grow(); } }
  else if (e.key === 'ArrowUp' && !line.value.slice(0, line.selectionStart).includes('\n')) { e.preventDefault(); recall(-1); }
  else if (e.key === 'ArrowDown' && !line.value.slice(line.selectionEnd).includes('\n')) { e.preventDefault(); recall(1); }
  else if (e.key === 'Escape') stop();
};
line.onblur = () => arm(false);
function arm(on) {
  armed = on;
  $('keys').classList.toggle('armed', on);
  tell(on ? 'next' : null);
}

// ---------- symbols on screen ----------
const where = x => {
  if (!x.key) return '';
  const pair = US.find(([, p]) => p.includes(x.key))[1];
  return `${prefix} ${pair[1] === x.key ? '⇧ ' : ''}${label(pair[0])}`;
};
const meanings = x => [x.one && (x.two ? t('one argument') + ': ' : '') + t(x.one), x.two && (x.one ? t('two arguments') + ': ' : '') + t(x.two)].filter(Boolean);
const says = x => meanings(x).join(' · ');
function tell(x) {
  const h = $('hint');
  if (x === 'next') { h.textContent = t('Press the key of a symbol. Space types ' + prefix); return; }
  if (!x) { h.textContent = t('Point at a symbol to see what it does. Shift+Enter starts a new line, ↑ and ↓ bring back earlier lines.'); return; }
  h.replaceChildren(make('b', '', x.g), `  ${says(x)}`, where(x) && '    ' + t(`keys: ${where(x)}`), x.pairs.length ? '    ' + t(`or ${x.pairs[0]} and Tab`) : '');
}
// Pressing a key must not take the cursor away from the line
const quiet = b => {
  b.onpointerdown = e => e.preventDefault();
  b.onmousedown = e => e.preventDefault();
  return b;
};
const explain = (b, get) => {
  b.onpointerenter = b.onfocus = () => tell(get());
  b.onpointerleave = b.onblur = () => tell(armed ? 'next' : null);
  return b;
};
const barKeys = [];
for (const group of GLYPHS) {
  const s = make('span');
  for (const x of group) {
    const b = quiet(explain(button('', x.g, () => insert(x.g)), () => x));
    barKeys.push([b, x]);
    s.append(b);
  }
  $('bar').append(s);
}

// A mouse wheel moves the symbols when they stay on one line
$('bar').addEventListener('wheel', e => {
  if ($('bar').scrollWidth <= $('bar').clientWidth || e.deltaX) return;
  $('bar').scrollLeft += e.deltaY;
  e.preventDefault();
}, { passive: false });

const caps = {};
const shifts = [];
function cap(size, code) {
  const pair = codes[code], b = make('button', 'key');
  b.type = 'button';
  b.style.gridColumn = 'span ' + size;
  const base = make('i', 'base'), plain = make('i', 'plain', byKey[pair[0]] ? byKey[pair[0]].g : ''), top = make('i', 'top', byKey[pair[1]] ? byKey[pair[1]].g : '');
  b.append(base, plain, top);
  b.onclick = () => {
    const c = pair[+held], x = byKey[c];
    if (abc) insert(c); else if (x) insert(x.g);
    hold(false);
  };
  caps[code] = { b, base, pair };
  return quiet(explain(b, () => abc ? null : byKey[pair[+held]]));
}
const keyOf = {}, padOf = {}, words = [];
function word(size, text, click, name) {
  const b = keyOf[text] = quiet(button('key word', text, click));
  b.style.gridColumn = 'span ' + size;
  words.push([b, text, name]);
  return b;
}
function hold(on) {
  held = on;
  $('keys').classList.toggle('shift', on);
  for (const b of shifts) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
  letters();
}
function letters() {
  $('keys').classList.toggle('abc', abc);
  for (const { b, base, pair } of Object.values(caps)) {
    base.textContent = abc ? pair[+held] : label(pair[0]).toUpperCase();
    const x = byKey[pair[+held]];
    b.setAttribute('aria-label', abc ? pair[+held] : x ? `${x.g} ${says(x)}` : t('empty'));
  }
}
{
  const row = (from, to, size = 4) => US.slice(from, to).map(([c]) => cap(size, c));
  const shift = size => { const b = word(size, '⇧', () => hold(!held), 'Shift'); shifts.push(b); return b; };
  const layer = word(7, 'abc', () => { abc = !abc; layer.textContent = abc ? 'APL' : 'abc'; letters(); }, 'Letters or symbols');
  $('keys').append(
    ...row(0, 13), word(8, '⌫', erase, 'Delete'),
    word(6, 'Tab', () => { combine(); line.focus(); }), ...row(13, 25), ...row(25, 26, 6),
    layer, ...row(26, 37), word(9, 'Enter', submit),
    shift(9), ...row(37, 47), shift(11),
    word(5, '↑', () => recall(-1), 'Previous line'), word(5, '↓', () => recall(1), 'Next line'),
    word(32, 'Space', () => insert(' ')),
    word(5, '◂', () => move(-1), 'Cursor left'), word(5, '▸', () => move(1), 'Cursor right'), word(8, 'New line', () => insert('\n')));
  [...'789()456[]123{}0.\':;+-/,=\\*'].forEach((c, i) => {
    const b = quiet(button(i < 25 ? 'key' : 'key extra', c, () => insert(c)));
    // On phones the same keys fill three rows of nine
    padOf[c] = b;
    b.style.setProperty('--phone', '1234567890.\'()[]{}:;+-/,=\\*'.indexOf(c));
    $('pad').append(b);
  });
}
function flash(code) {
  if (!caps[code]) return;
  const { b } = caps[code];
  b.classList.add('down');
  setTimeout(() => b.classList.remove('down'), 160);
}
const coarse = matchMedia('(pointer: coarse)');
function keyboard(on) {
  $('keyboard').hidden = !on;
  $('toggle').setAttribute('aria-expanded', on);
  $('toggle').textContent = t(on ? 'Hide keys' : 'Keyboard');
  // On phones only one keyboard at a time
  if (on && coarse.matches) line.inputMode = 'none'; else line.removeAttribute('inputmode');
}
$('toggle').onclick = () => {
  const on = $('keyboard').hidden;
  keyboard(on);
  kept('keyboard', on ? 'on' : 'off');
  line.blur();
  line.focus();
};

// ---------- demos that type themselves ----------
let demo = null;
const wait = ms => new Promise(done => setTimeout(done, ms));
// The keys to press for a character: the numbers on the right, a symbol, or a letter on the other layer
function presses(c) {
  if (c === ' ') return [keyOf.Space];
  if (c === '\n') return [keyOf['New line']];
  if (padOf[c] && !padOf[c].classList.contains('extra')) return [padOf[c]];
  const symbol = byGlyph[c] && byGlyph[c].key, k = symbol || c;
  const cap = Object.values(caps).find(x => x.pair.includes(k));
  if (!cap) return [];
  return [abc === !!symbol && keyOf.abc, held !== (cap.pair[1] === k) && shifts[0], cap.b].filter(Boolean);
}
async function press(b, me) {
  const ms = +$('pace').value;
  while (me.paused && demo === me) await wait(60);
  if (demo !== me) return;
  b.classList.add('hit');
  b.click();
  await wait(ms);
  // The colour stays a little longer than the press, or fast typing would not be seen
  clearTimeout(b.fade);
  b.fade = setTimeout(() => b.classList.remove('hit'), 90);
}
async function rest(ms, me) {
  for (let t = 0; t < ms && demo === me; t += 50) {
    await wait(50);
    if (me.paused) t -= 50;
  }
}
async function play(title, lines) {
  quit();
  const me = demo = { paused: false, draft: line.value, keys: !$('keyboard').hidden };
  keyboard(true);
  $('hint').hidden = true;
  $('player').hidden = false;
  $('pause').textContent = t('Pause');
  front(false);
  put('');
  for (const [i, [text, code]] of lines.entries()) {
    $('now').textContent = `${t(title)} · ${t(`${i + 1} of ${lines.length}`)}`;
    if (text) { note(text); await rest(+$('pace').value * 12, me); }
    for (const c of code) {
      if (demo !== me) return;
      line.setSelectionRange(line.value.length, line.value.length);
      const keys = presses(c);
      for (const b of keys) await press(b, me);
      if (!keys.length && demo === me) insert(c);
    }
    await rest(250, me);
    await press(keyOf.Enter, me);
    while (demo === me && (running || waiting.length)) await wait(50);
    await rest(500 + +$('pace').value * 10, me);
    if (demo !== me) return;
  }
  quit();
}
// Who takes over goes on from what the demo was writing, unless a line of theirs was waiting
function quit(over) {
  if (!demo) return;
  const { draft, keys } = demo;
  demo = null;
  if (abc) keyOf.abc.click();
  hold(false);
  $('player').hidden = true;
  $('hint').hidden = false;
  if (!keys) keyboard(false);
  put(over && !draft ? line.value : draft);
}
$('pause').onclick = () => {
  demo.paused = !demo.paused;
  $('pause').textContent = t(demo.paused ? 'Resume' : 'Pause');
};
$('quit').onclick = () => quit();
// The keys pressed by a demo are not trusted events: only a person's hand stops it
for (const id of ['bar', 'entry', 'keys', 'pad']) $(id).addEventListener('pointerdown', e => { if (e.isTrusted) quit(true); }, true);

// ---------- view of an array ----------
const nested = v => typeof v === 'object';
// Complex numbers and objects of Dyalog come as texts of more than one character
const letter = x => typeof x === 'string' && [...x].length === 1;
const number = x => typeof x === 'number' || !letter(x) && /^¯?\d/.test(x);
const depth = v => !nested(v) || (!v.s.length && !nested(v.d[0])) ? 0 : 1 + Math.max(0, ...v.d.map(depth));
function describe(v) {
  const n = v.s.reduce((a, b) => a * b, 1), r = v.s.length;
  const kind = v.big ? '' : !v.d.length ? 'with no items' : v.d.some(nested) ? 'with nested items' : v.d.every(letter) ? 'of characters' : v.d.every(number) ? 'of numbers' : 'of mixed items';
  if (!r) return t(nested(v.d[0]) ? 'A box' : letter(v.d[0]) ? 'A character' : number(v.d[0]) ? 'A number' : 'An object');
  const type = r === 1 ? 'List' : r === 2 ? 'Matrix' : `${r}-dimensional array`;
  return [`${t(type)} ${t(kind)}`.trim(), t(`shape ${v.s.join(' ')}`), t(`${n.toLocaleString(language)} ${n === 1 ? 'item' : 'items'}`), !v.big && depth(v) > 1 && t(`depth ${depth(v)}`)].filter(Boolean).join(' · ');
}
let current, pen, picked;
function cell(x, room) {
  const td = make('td');
  if (nested(x)) {
    td.className = 'box';
    draw(x, td, room);
  } else if (typeof x === 'string') {
    td.className = 'char';
    td.textContent = x;
  } else {
    td.textContent = pen.display({ s: [], d: [x] })[0];
    if (!x) td.className = 'zero';
    if (room.shade && room.shade[1] > room.shade[0]) {
      const t = (x - room.shade[0]) / (room.shade[1] - room.shade[0]) * .75, mix = (c, w) => Math.round(w + (c - w) * t);
      td.className = 'shaded';
      td.style.background = `rgb(${mix(165, 255)}, ${mix(76, 255)}, ${mix(206, 255)})`;
    }
  }
  return td;
}
function draw(v, into, room) {
  const text = v.s.length === 1 && v.d.length && v.d.every(letter);
  if (text && (v.d.length > 40 || room.inner)) { into.append(make('pre', '', v.d.join(''))); return; }
  if (!v.d.length) { into.append(make('p', '', t(v.f === ' ' ? 'Empty text' : 'Empty'))); return; }
  const cols = v.s.length ? v.s[v.s.length - 1] : 1, rows = v.s.length > 1 ? v.s[v.s.length - 2] : 1, size = rows * cols;
  const wide = Math.min(cols, room.inner ? 12 : 60), tall = Math.min(rows, room.inner ? 12 : 100), outer = v.s.slice(0, -2);
  const next = { inner: true, shade: room.shade }, io = last.io;
  let cut = wide < cols || tall < rows;
  for (let p = 0; p * size < v.d.length; p++) {
    if (p === 12) { cut = true; break; }
    if (outer.length) {
      let k = p;
      const at = outer.map((_, i) => { const n = outer.slice(i + 1).reduce((a, b) => a * b, 1), q = Math.floor(k / n); k %= n; return q + io; });
      into.append(make('h3', '', `[${at.join(';')};;]`));
    }
    const table = make('table'), body = make('tbody');
    if (v.s.length && !room.inner) {
      const head = make('thead'), tr = make('tr');
      if (v.s.length > 1) tr.append(make('th'));
      for (let j = 0; j < wide; j++) tr.append(make('th', '', j + io));
      head.append(tr);
      table.append(head);
    }
    for (let i = 0; i < tall; i++) {
      const tr = make('tr');
      if (v.s.length > 1 && !room.inner) tr.append(make('th', '', i + io));
      for (let j = 0; j < wide; j++) tr.append(cell(v.d[p * size + i * cols + j], next));
      body.append(tr);
    }
    table.append(body);
    into.append(table);
  }
  if (cut) into.append(make('p', '', t('Only the first part is shown.')));
}
function show(v, from, name) {
  if (picked) picked.classList.remove('on');
  picked = from;
  if (from) from.classList.add('on');
  current = [v, from, name];
  $('shape').textContent = (name ? name + ': ' : '') + describe(v);
  const into = $('picture');
  into.replaceChildren();
  if (v.big) { into.append(make('p', '', t('Too large for the view.'))); return; }
  const flat = v => v.d.flatMap(x => nested(x) ? flat(x) : typeof x === 'number' ? [x] : []);
  const values = $('shade').checked ? flat(v) : [];
  const range = values.length ? values.reduce(([a, b], x) => [Math.min(a, x), Math.max(b, x)], [Infinity, -Infinity]) : null;
  pen = pen || aplEngine();
  draw(v, into, { shade: range });
  into.scrollTop = into.scrollLeft = 0;
}
function empty() {
  current = picked = null;
  $('shape').textContent = t('The structure of the last result appears here.');
  $('picture').replaceChildren();
}
$('shade').onchange = () => { if (current) show(...current); };
const front = on => $('view').classList.toggle('front', on);
$('front').onclick = () => front(true);
$('back').onclick = () => front(false);

// ---------- side pane ----------
const tabs = [...document.querySelectorAll('#side [role="tab"]')];
function choose(tab) {
  for (const t of tabs) {
    t.setAttribute('aria-selected', t === tab);
    t.tabIndex = t === tab ? 0 : -1;
    $(t.getAttribute('aria-controls')).hidden = t !== tab;
  }
}
tabs.forEach((t, i) => {
  t.onclick = () => choose(t);
  t.onkeydown = e => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    const to = tabs[(i + step + tabs.length) % tabs.length];
    choose(to);
    to.focus();
  };
});
const row = (...cells) => {
  const tr = make('tr');
  for (const c of cells) { const td = make('td'); td.append(c); tr.append(td); }
  return tr;
};
const example = text => { const b = button('code', text, () => run(text)); b.title = t('Run'); return b; };
function lists() {
  $('examples').replaceChildren(...INTRO.map(([code, text]) => row(example(code), t(text))));
  $('learn').replaceChildren(...LESSONS.flatMap(([title, text, steps]) => {
    const list = make('ol', 'steps');
    for (const s of steps) { const li = make('li'); li.append(example(s)); list.append(li); }
    return [make('h2', '', t(title)), make('p', '', t(text)), list];
  }));
  $('demos').replaceChildren(...DEMOS.map(([title, text, lines]) => {
    const li = make('li');
    li.append(button('', '▶ ' + t(title), () => play(title, lines)), t(text));
    return li;
  }));
}
$('type').onclick = () => {
  const blocks = read($('mine').value || $('mine').placeholder).flatMap(b => complete(b.split('\n'))).map(b => b.trimEnd()).filter(Boolean);
  if (blocks.length) play('Your code', blocks.map(b => ['', b]));
};
function symbols() {
  const table = make('table'), head = make('tr');
  for (const x of ['', 'What it does', 'Keys']) head.append(make('th', '', t(x)));
  table.append(head);
  for (const x of all) {
    const tr = make('tr'), what = make('td'), keys = make('td');
    for (const m of meanings(x)) what.append(make('div', '', m[0].toUpperCase() + m.slice(1)));
    what.append(example(x.example));
    if (where(x)) keys.append(make('div', '', where(x)));
    if (x.pairs.length) keys.append(make('div', '', `${x.pairs[0]} Tab`));
    tr.append(make('td', 'glyph', x.g), what, keys);
    table.append(tr);
  }
  $('symbols').replaceChildren(table);
}
function names() {
  const list = $('names');
  list.replaceChildren();
  for (const n of last.names) {
    const b = button('code', n.name, () => {
      if (n.value) { show(n.value, null, n.name); front(true); }
      else if (n.code) put(`${n.name}←${n.code}`);
      else if (n.source) put(n.source);
    });
    list.append(row(b, t(n.code || n.source ? (n.op ? 'operator' : 'function') : n.shape.length ? `shape ${n.shape.join(' ')}` : 'single value')));
  }
  if (!last.names.length) list.append(row(t('None yet')));
}

// ---------- files ----------
// A saved session has input lines after six spaces and answers at the margin, like in Dyalog APL
function read(text) {
  const lines = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split('\n');
  if (!lines.some(l => /^ {6}\s*\S/.test(l))) return [lines.join('\n')];
  return complete(lines, l => /^ {6}\s*\S/.test(l)).map(b => b.replace(/^ {6}/gm, ''));
}
// Joins the lines of a function left open, and skips what cannot start an input
function complete(lines, starts = () => true) {
  const blocks = [];
  let now = '';
  for (const l of lines) {
    if (!now && !starts(l)) continue;
    now += (now && '\n') + l;
    if (!open(now)) { blocks.push(now); now = ''; }
  }
  if (now) blocks.push(now);
  return blocks;
}
$('open').onclick = () => $('picker').click();
$('picker').onchange = async () => {
  const f = $('picker').files[0];
  $('picker').value = '';
  if (!f) return;
  if (f.size > 1e6) { note('File too large: sessions up to 1 MB can be opened here.'); return; }
  const blocks = read(await f.text());
  note(`Opened ${f.name}`);
  for (const b of blocks) { past.push(b); run(b); }
  place = past.length;
};
$('save').onclick = () => {
  const text = [...session.children].filter(e => !e.classList.contains('note')).map(e => e.classList.contains('in')
    // An answer that starts with six spaces would look like input: its first space becomes a no-break space
    ? e.textContent : e.textContent.replace(/^ (?= {5})/gm, '\u00a0')).join('\r\n').replace(/\r?\n/g, '\r\n');
  const a = make('a');
  a.href = URL.createObjectURL(new Blob([text + '\r\n'], { type: 'text/plain;charset=utf-8' }));
  a.download = 'session.apl';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('wipe').onclick = () => {
  session.replaceChildren();
  line.focus();
};
$('clear').onclick = () => {
  quit();
  waiting = [];
  last = { names: [], io: 1, pp: 10, version: last.version };
  if (engine === 'dyalog') {
    const quiet = running ? halt().catch(() => {}) : 0;
    asked++;
    cleared = Promise.resolve(quiet).then(() => Promise.race([ask('Run', ')clear'), new Promise(r => setTimeout(r, 3000))])).catch(() => {});
  } else if (local) local.clear();
  else { worker.terminate(); start(); }
  idle();
  session.replaceChildren();
  names();
  empty();
  line.focus();
};

// ---------- settings ----------
function translate(to) {
  language = to;
  document.documentElement.lang = to;
  for (const b of $('language').children) b.setAttribute('aria-pressed', b.lang === to);
  for (const [around, text, set] of fixed) set(around[0] + t(text) + (around[1] || ''));
  for (const [b, x] of barKeys) b.setAttribute('aria-label', `${x.g} ${says(x)}`);
  for (const [b, text, name] of words) {
    if (text !== 'abc') b.textContent = t(text);
    b.setAttribute('aria-label', t(name || text));
  }
  $('toggle').textContent = t($('keyboard').hidden ? 'Keyboard' : 'Hide keys');
  $('pause').textContent = t(demo && demo.paused ? 'Resume' : 'Pause');
  for (const e of session.children) {
    if (e.english) e.textContent = t(e.english);
    else if (e.title) e.title = t(e.classList.contains('in') ? 'Bring this line back below' : 'Show in the view');
  }
  lists();
  keys();
  names();
  engines();
  if (current) show(...current); else empty();
}
$('language').onclick = e => {
  if (!e.target.lang) return;
  translate(e.target.lang);
  kept('language', language);
};
function keys() {
  $('prefix').value = prefix;
  $('layout').value = layout;
  for (const k of document.querySelectorAll('kbd.prefix')) k.textContent = prefix;
  letters();
  symbols();
  tell();
}
layout = kept('layout') || (/^it/i.test(navigator.language) ? 'it' : 'us');
prefix = kept('prefix') || (layout === 'it' ? 'ù' : '`');
$('prefix').onchange = () => { prefix = $('prefix').value; kept('prefix', prefix); keys(); };
$('layout').onchange = () => {
  layout = $('layout').value;
  prefix = layout === 'it' ? 'ù' : '`';
  kept('layout', layout);
  kept('prefix', prefix);
  keys();
};
const dark = on => { document.documentElement.toggleAttribute('data-dark', on); $('dark').checked = on; };
$('dark').onchange = () => { dark($('dark').checked); kept('dark', $('dark').checked ? 'on' : 'off'); };
dark(kept('dark') === 'on');

for (const g of document.querySelectorAll('.gutter')) {
  const set = px => document.documentElement.style.setProperty(g.dataset.size, Math.max(180, Math.min(innerWidth * .42, px)) + 'px');
  const width = () => (g.dataset.sign > 0 ? $('side') : $('view')).getBoundingClientRect().width;
  g.onpointerdown = e => {
    const x = e.clientX, w = width();
    g.setPointerCapture(e.pointerId);
    g.onpointermove = m => set(w + (m.clientX - x) * g.dataset.sign);
    g.onpointerup = g.onpointercancel = () => { g.onpointermove = null; };
  };
  g.onkeydown = e => {
    const step = { ArrowLeft: -20, ArrowRight: 20 }[e.key];
    if (step) { e.preventDefault(); set(width() + step * g.dataset.sign); }
  };
}

choose(tabs[0]);
const short = matchMedia('(max-height: 520px)');
const fit = () => keyboard(!short.matches && kept('keyboard') !== 'off');
short.onchange = coarse.onchange = fit;
fit();
translate(language);
start();
grow();
connect();
