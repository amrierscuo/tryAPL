// Run with: node test.js
// tests.json holds expressions with the answers that Dyalog APL gave on tryapl.org on December 22, 2026
const fs = require('fs');
const path = require('path');
const engine = require('./apl.js');

const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8').replace(/\r/g, '');
const tidy = text => text.split('\n').map(line => line.trimEnd()).join('\n').replace(/\n+$/, '');
const answer = src => {
  const r = engine().run(src);
  return tidy([...r.out.map(o => o.text), ...(r.error ? [r.error.name] : [])].join('\n'));
};

// fibonacci.apl is a saved session: its last line is the answer
const session = read('fibonacci.apl').trimEnd();
const cut = session.lastIndexOf('\n');
const cases = [...JSON.parse(read('tests.json')), [session.slice(0, cut), session.slice(cut + 1)]];

const wrong = cases.filter(([src, want]) => answer(src) !== want);
for (const [src, want] of wrong) console.log(`      ${src}\nexpected\n${want}\ngot\n${answer(src)}\n`);
console.log(`${cases.length - wrong.length} of ${cases.length} passed`);
process.exit(wrong.length ? 1 : 0);
