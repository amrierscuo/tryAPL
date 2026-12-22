# tryAPL

![Seven demos typing themselves by pressing the keys on screen: Hello, world!, dice, Fibonacci, primes, the golden ratio, the game of life and a Sudoku](demos.png)

An APL session that runs in the browser, even offline, inspired by [TryAPL](https://tryapl.org/).

## Start

Download the folder and double-click `index.html`. There is nothing to install.

The page is in English. The EN / IT switch at the top changes it to Italian.

## What is inside

- **Session**: Enter runs a line, Shift+Enter starts a new one, ↑ and ↓ bring back earlier lines. If a calculation never ends, a Stop button appears.
- **Keyboard**: the original symbols, to click or to type. On a US keyboard `` ` `` and then `i` gives `⍳`; on an Italian one the first key is `ù`. `<-` followed by Tab also becomes `←`.
- **Demo**: seven programs that type themselves by pressing the keys on screen, from Hello, world! to a Sudoku solver. It can type your own code too.
- **View**: shape, type, indices and boxes of every result.
- **Learn and Symbols**: short lessons and a ready example for every symbol.
- **File**: opens and saves `.apl` sessions, like [`fibonacci.apl`](fibonacci.apl).

## The engine

`apl.js` interprets a large part of APL: functions, operators, nested arrays, dfns and trains. Complex numbers, tradfns, namespaces, files and most system functions are missing. For everything else there is [Dyalog APL](https://www.dyalog.com/).

`tests.json` holds 403 expressions with the answers Dyalog gave on tryapl.org on December 22, 2026. With Node.js they can be checked again:

```
node test.js
```

## Credits

Colours and layout follow Dyalog's TryAPL. The font is [APL387](https://github.com/Dyalog/APL387), in the public domain ([licence](fonts/APL387-LICENSE.txt)). This project is not made by Dyalog.
