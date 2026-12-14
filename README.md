# BG27 Eights

A minimal, modern Crazy Eights card game for the browser: you against three computer players (Fox, Owl and Panda).
Works on phone and desktop, in light and dark mode, and can be added to the iPhone home screen.

## Rules
- Match the top card's **suit or number**. The first player to empty their hand wins the round.
- **8** is wild: play it any time and pick the next suit.
- **Stacking:** play several cards of the same number in one go, any suit. The first must match; the last sets the suit.
  Effects add up: two 2s = pick up 4; two Aces = direction unchanged; each Queen jumps one more seat.
- **2**: the next player picks up 2, unless they stack a 2 (penalties add up).
- **Q**: play moves to the player opposite. **A**: reverses direction.
- Can't play? Draw one. If it matches you may play it, or pass.
- The starting card has no effect, and an 8 never starts the pile.
- Scoring: cards left in hand are penalty points (8 = 50; A, 2, Q = 20; K, J = 10; others face value).
  The game ends when someone reaches 200 (100 or 300 in the menu); lowest total wins.
- While a +2 is pending, only a 2 can be played (an 8 doesn't block it).

## Controls
Tap a card to select it, tap again (or **Play**) to play it. To stack, tap the other cards of that number too (a number shows the order). The bulb suggests a move. A 30-second turn timer
(on by default, can be turned off in the menu) plays the suggested move for you when it runs out.
Keyboard: `d` draw/pass, `Enter` play the selected card, `Esc` close a panel.

## Files
| File | What it is |
|---|---|
| `index.html` | Page shell |
| `styles.css` | Look and layout |
| `engine.js` | Rules and computer players (pure logic, works in Node too) |
| `app.js` | Table, controls, turn flow, saving |
| `test/engine.test.js` | Rules tests and 300 simulated games: `node test/engine.test.js` |

No build step. Open `index.html`, or serve the folder with any static host (Cloudflare Pages, GitHub Pages).
The game in progress, settings and win record are saved in the browser (`localStorage`).
