// One line per symbol: symbol | with one argument | with two arguments | key after the prefix | pairs that Tab turns into it | example
// Keys and pairs are the ones of tryapl.org. An empty line starts a new group in the bar.
const GLYPHS = String.raw`
← ¦ names a value ¦ ¦ [ ¦ <- ¦ x←5 ⋄ x+1

+ ¦ leaves it as it is ¦ adds ¦ ¦ ¦ 2+3
- ¦ changes the sign ¦ subtracts ¦ ¦ ¦ 5-2
× ¦ sign ¦ multiplies ¦ - ¦ xx /\ ¦ 3×4
÷ ¦ reciprocal ¦ divides ¦ = ¦ :- ¦ 9÷2
* ¦ exponential ¦ power ¦ p ¦ ¦ 2*10
⍟ ¦ natural logarithm ¦ logarithm ¦ * ¦ *O ○* ¦ 10⍟1000
⌹ ¦ inverse matrix ¦ solves a system, by least squares too ¦ + ¦ [- -] ⎕÷ [÷ ]÷ ¦ 5 10⌹2 2⍴2 1 1 3
○ ¦ times pi ¦ sine, cosine and others ¦ o ¦ OO ¦ 1○0.5
! ¦ factorial ¦ combinations ¦ _ ¦ ¦ !5
? ¦ random number ¦ different random numbers ¦ q ¦ ¦ 6?49

| ¦ absolute value ¦ remainder ¦ m ¦ ¦ 3|10
⌈ ¦ rounds up ¦ maximum ¦ s ¦ 77 FF ¦ 3⌈7
⌊ ¦ rounds down ¦ minimum ¦ d ¦ ll LL ¦ ⌊2.7
⊥ ¦ ¦ reads digits in a base ¦ b ¦ |_ ¦ 2⊥1 0 1 1
⊤ ¦ ¦ writes digits in a base ¦ n ¦ TT ¦ 2 2 2 2⊤11
⊣ ¦ leaves it as it is ¦ keeps the left one ¦ | ¦ -| ¦ 1⊣2
⊢ ¦ leaves it as it is ¦ keeps the right one ¦ \ ¦ |- ¦ 1⊢2

= ¦ ¦ equal ¦ 5 ¦ ¦ 3=1 2 3
≠ ¦ marks first appearances ¦ not equal ¦ 8 ¦ =/ L- ¦ ≠'mississippi'
≤ ¦ ¦ less than or equal ¦ 4 ¦ <= <_ ¦ 2≤1 2 3
< ¦ ¦ less than ¦ 3 ¦ ¦ 2<1 2 3
> ¦ ¦ greater than ¦ 7 ¦ ¦ 2>1 2 3
≥ ¦ ¦ greater than or equal ¦ 6 ¦ >= >_ ¦ 2≥1 2 3
≡ ¦ depth ¦ identical ¦ : ¦ == =_ ¦ 1 2≡1 2
≢ ¦ how many items ¦ not identical ¦ " ¦ 7= Z- ≠_ ¦ ≢'hello'

∨ ¦ ¦ or, greatest common divisor ¦ 9 ¦ vv ¦ 12∨18
∧ ¦ ¦ and, least common multiple ¦ 0 ¦ ^^ ¦ 4∧6
⍲ ¦ ¦ not and ¦ ) ¦ ^~ ∧~ ¦ 0 1⍲1 1
⍱ ¦ ¦ not or ¦ ( ¦ v~ ∨~ ¦ 0 1⍱0 0

↑ ¦ joins into a matrix ¦ takes ¦ y ¦ ^| ¦ 3↑⍳10
↓ ¦ splits into rows ¦ drops ¦ u ¦ v| ¦ 3↓⍳10
⊂ ¦ puts in a box ¦ cuts where there is a 1 ¦ z ¦ (( cc ¦ 1 0 1 0⊂'abcd'
⊃ ¦ first item ¦ picks ¦ x ¦ )) ¦ 2⊃'one' 'two'
⊆ ¦ puts in a box if needed ¦ splits into parts ¦ Z ¦ (_ c_ ⊂_ ¦ 1 1 0 1⊆'ab d'
⌷ ¦ leaves it as it is ¦ index ¦ L ¦ [| |] ¦ 2 3⌷3 3⍴⍳9
⍋ ¦ ascending order ¦ ¦ $ ¦ A| ∆| ¦ ⍋30 10 20
⍒ ¦ descending order ¦ ¦ # ¦ V| ∇| ¦ ⍒30 10 20

⍳ ¦ numbers from 1 to n ¦ position ¦ i ¦ ii ¦ ⍳10
⍸ ¦ where there is a 1 ¦ in which interval ¦ I ¦ i_ ⍳_ ¦ ⍸0 1 0 1
∊ ¦ flattens ¦ belongs to ¦ e ¦ ee ¦ 2∊1 2 3
⍷ ¦ ¦ finds a sequence ¦ E ¦ e_ ∊_ ¦ 'an'⍷'banana'
∪ ¦ without duplicates ¦ union ¦ v ¦ uu UU ¦ ∪3 1 3 2
∩ ¦ ¦ in common ¦ c ¦ nn ¦ 1 2 3∩2 3 4
~ ¦ not ¦ without these ¦ t ¦ ¦ 1 2 3 4~2 4

/ ¦ ¦ repeats; after a function, reduces ¦ ¦ ¦ +/1 2 3 4
\ ¦ ¦ expands; after a function, accumulates ¦ ¦ ¦ +\1 2 3 4
⌿ ¦ ¦ like / down the columns ¦ / ¦ /- ¦ +⌿2 3⍴⍳6
⍀ ¦ ¦ like \ down the columns ¦ . ¦ \- ¦ +⍀2 3⍴⍳6

, ¦ puts in a list ¦ joins ¦ ¦ ¦ 1 2,3 4
⍪ ¦ makes a column ¦ joins vertically ¦ < ¦ ,- ¦ 1 2⍪3 4
⍴ ¦ shape ¦ gives a shape ¦ r ¦ rr pp ¦ 2 3⍴⍳6
⌽ ¦ reverses the rows ¦ rotates the rows ¦ % ¦ O| ○| ¦ ⌽⍳5
⊖ ¦ reverses the columns ¦ rotates the columns ¦ & ¦ O- ○- ¦ ⊖3 2⍴⍳6
⍉ ¦ swaps rows and columns ¦ reorders the axes ¦ ^ ¦ O\ ○\ ¦ ⍉2 3⍴⍳6

¨ ¦ for each item ¦ ¦ 1 ¦ :: "" ¦ ⌽¨'one' 'two'
⍨ ¦ swaps the arguments ¦ ¦ T ¦ ~: ~" ~¨ ¦ 2-⍨10
⍣ ¦ repeats n times ¦ ¦ P ¦ *: *" *¨ ¦ 2×⍣8⊢1
. ¦ matrix product, like +.× ¦ ¦ ¦ ¦ 1 2 3+.×4 5 6
∘ ¦ joins two functions; ∘. makes a table ¦ ¦ j ¦ oo ¦ ∘.×⍨⍳5
⍛ ¦ applies to the left one first ¦ ¦ F ¦ o_ ∘_ ¦ 3 -⍛+ 10
⍤ ¦ works on rows or matrices ¦ ¦ J ¦ o: o" ∘¨ ∘" o¨ ¦ ⌽⍤1⊢2 3⍴⍳6
⍥ ¦ applies to both ¦ ¦ O ¦ O: O" ○¨ ○" O¨ ¦ 3 -⍥| ¯5
@ ¦ changes only some places ¦ ¦ ¦ ¦ 0@2 4⊢⍳5

⎕ ¦ shows a value ¦ ¦ l ¦ [] ¦ ⎕←2+2
⌸ ¦ groups ¦ ¦ K ¦ [= =] ⎕= ¦ {⍺,≢⍵}⌸'mississippi'
⌺ ¦ sliding window ¦ ¦ ~ ¦ [< >] [⋄ ⋄] ⎕⋄ ¦ {+/,⍵}⌺3 3⊢4 4⍴1
⍎ ¦ runs a text ¦ ¦ ; ¦ *_ o⊥ ∘⊥ ⍛| ¦ ⍎'1+2'
⍕ ¦ turns into text ¦ with how many decimals ¦ ' ¦ oT o- o⊤ ∘⊤ ¦ 2⍕3.14159

⋄ ¦ separates two statements ¦ ¦ ${'`'} ¦ <> ^v ¦ a←2 ⋄ a×3
⍝ ¦ comment ¦ ¦ , ¦ on o∩ ∘n ¦ 2+2 ⍝ makes four
⍵ ¦ right argument ¦ ¦ w ¦ ww ¦ {⍵×2}5
⍺ ¦ left argument ¦ ¦ a ¦ aa ¦ 3{⍺+⍵}4
∇ ¦ the function calls itself ¦ ¦ g ¦ VV v- ¦ {⍵=0:1 ⋄ ⍵×∇⍵-1}5

¯ ¦ negative number ¦ ¦ 2 ¦ -- ¦ ¯3+5
⍬ ¦ empty list ¦ ¦ } ¦ 0~ ¦ ≢⍬
∆ ¦ letter for names ¦ ¦ h ¦ AA ^- ¦ ∆x←3 ⋄ ∆x
⍙ ¦ letter for names ¦ ¦ > ¦ A_ ∆_ ^= ¦ ⍙x←3 ⋄ ⍙x
`.trim().split('\n\n').map(group => group.split('\n').map(line => {
  const [g, one, two, key, pairs, example] = line.split('¦').map(x => x.trim());
  return { g, one, two, key, pairs: pairs ? pairs.split(' ') : [], example };
}));

const INTRO = [
  ['2 + 2', 'A sum'],
  ['4 2 3 + 8 5 7', 'Functions work on whole lists'],
  ['+/⍳100', 'Sum of the numbers from 1 to 100'],
  ['∘.×⍨⍳9', 'Multiplication table'],
  ['average←{(+/⍵)÷≢⍵} ⋄ average 6 7 9', 'A function of your own'],
  ["{⍺,≢⍵}⌸'mississippi'", 'How often each letter appears'],
  ["('one' 'two')(2 3⍴⍳6)", 'Boxes inside boxes'],
];

const LESSONS = [
  ['From right to left', 'There is no precedence: every function takes everything to its right.', ['2×3+4', '(2×3)+4']],
  ['Lists and shape', '⍳ makes a list of numbers, ⍴ gives it a shape, ≢ counts the items.', ['⍳12', '3 4⍴⍳12', '⍴3 4⍴⍳12', '≢⍳12']],
  ['One or two arguments', 'The same symbol does two things: with a value only on the right, or with one on each side.', ['÷4', '1÷4', '⌽⍳5', '2⌽⍳5']],
  ['Reduce', '/ puts a function between all the items. With \\ you see the steps too.', ['+/3 1 4 1 5', '⌈/3 1 4 1 5', '+\\3 1 4 1 5']],
  ['Tables', '∘. applies a function to every pair.', ['∘.+⍨⍳5', '∘.=⍨⍳5', '∘.≥⍨⍳8']],
  ['Choosing', 'A comparison gives 0 and 1, and / keeps only the items marked with 1.', ['n←⍳20', '0=3|n', '(0=3|n)/n']],
  ['Your own functions', 'Inside braces, ⍵ is the right argument and ⍺ the left one. A colon gives a result only when its condition is 1.', ['double←{2×⍵}', 'double 1 2 3', 'fibonacci←{⍵≤1:⍵ ⋄ (∇⍵-1)+∇⍵-2}', 'fibonacci¨⍳15']],
  ['Systems of equations', '⌹ solves A×x=b. With more equations than unknowns it uses least squares.', ['A←2 2⍴2 1 1 3', '5 10⌹A', 'A+.×5 10⌹A']],
  ['The game of life', 'A whole generation in a single line.', ['life←{⊃1 ⍵∨.∧3 4=+/,¯1 0 1∘.⊖¯1 0 1∘.⌽⊂⍵}', 'g←7 7⍴0 ⋄ g[(2 3)(3 4)(4 2)(4 3)(4 4)]←1 ⋄ g', 'life g', 'life⍣4⊢g']],
];
