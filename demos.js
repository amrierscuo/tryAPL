// Each demo is a title, a short text and its lines: what the line does, then the line itself
const DEMOS = [
  ['Hello, world!', 'The first program of all, then backwards and for a list of names.', [
    ['A text between quotes is already a program: APL shows its value.', `'Hello, world!'`],
    ['⌽ reverses it.', `⌽'Hello, world!'`],
    ['A function that greets anyone: ⍵ is the name you give it.', `greet←{'Hello, ',⍵,'!'}`],
    ['Let’s try it.', `greet 'world'`],
    ['¨ applies it to every name in the list, ↑ stacks the greetings.', `↑greet¨'world' 'APL' 'GitHub'`],
  ]],
  ['Ten thousand dice', 'Rolls a die ten thousand times and draws how often each face comes up.', [
    ['Ten thousand random numbers from 1 to 6.', 'rolls←?10000⍴6'],
    ['How many times did 1 come up?', '+/1=rolls'],
    ['The same question for all six faces at once.', '⎕←counts←+/(⍳6)∘.=rolls'],
    ['One square for every hundred rolls: here is the chart.', `↑(⌊counts÷100)⍴¨'⎕'`],
  ]],
  ['Fibonacci', 'The function in fibonacci.apl, which calls itself.', [
    ['On several lines: the colon gives the answer when ⍵ is 0 or 1.', 'fibonacci←{\n  ⍵≤1:⍵\n  (fibonacci ⍵-1)+fibonacci ⍵-2\n}'],
    ['The tenth number.', 'fibonacci 10'],
    ['The first fifteen.', 'fibonacci¨⍳15'],
  ]],
  ['Prime numbers', 'Takes all the products out of a list: the primes are left.', [
    ['The numbers from 2 to 50.', 'n←1↓⍳50'],
    ['The table of products, only its beginning.', '5 8↑n∘.×n'],
    ['Keep the numbers that are not in the table.', '(~n∊n∘.×n)/n'],
  ]],
  ['Golden ratio', 'The same constant in three ways.', [
    ['With the formula.', '(1+5*÷2)÷2'],
    ['As a fraction inside a fraction, forty times.', '+∘÷/40⍴1'],
    ['Repeating a step until the result stops changing.', '{1+÷⍵}⍣≡1'],
  ]],
  ['Game of life', 'A glider on the move, with a whole generation in one line.', [
    ['The rules: a cell with 3 neighbours is born, one with 2 or 3 stays alive.', 'life←{⊃1 ⍵∨.∧3 4=+/,¯1 0 1∘.⊖¯1 0 1∘.⌽⊂⍵}'],
    ['A glider in the top left corner.', 'glider←8 12↑3 3⍴0 1 0 0 0 1 1 1 1'],
    ['1 becomes a square and 0 a dot.', `draw←{'.⎕'[1+⍵]}`],
    ['The start.', 'draw glider'],
    ['After four generations it has moved by one cell.', 'draw life⍣4⊢glider'],
    ['After sixteen.', 'draw life⍣16⊢glider'],
  ]],
  ['Sudoku', 'Fills the cells starting from the one with the fewest choices. After a mistake it goes back.', [
    ['The puzzle: 0 is an empty cell.', `⎕←puzzle←9 9⍴⍎¨'530641080064000200800000000000400000608050030905200804210000005000060000409507000'`],
    ['Two cells are neighbours when they share a row, a column or a box.', 'row←9/⍳9 ⋄ column←81⍴⍳9 ⋄ box←,3⌿3/3 3⍴⍳9'],
    ['', 'near←(row∘.=row)∨(column∘.=column)∨box∘.=box'],
    ['The solution, cell after cell.', 'solve←{\n  g←⍵\n  empty←⍸0=g\n  0=≢empty:g\n  choices←{(⍳9)~near[⍵;]/g}¨empty\n  k←⊃⍋≢¨choices\n  i←empty[k]\n  {\n    0=≢⍵:⍬\n    r←solve(⊃⍵)@i⊢g\n    0<≢r:r\n    ∇1↓⍵\n  }k⊃choices\n}'],
    ['Here it is.', '9 9⍴solve,puzzle'],
  ]],
];
