# BG27 Eights

A minimal, modern Crazy Eights card game for the browser against computer players.

## Modes
| Mode | How it works | Players |
|---|---|---|
| Classic | One round: first to empty their hand wins | 4 |
| Duel | Head-to-head, rounds until someone reaches 200; lowest total wins (a Queen or a single Ace means you go again) | 2 |
| Quick Eights | Four cards each, rounds until someone reaches 200; lowest total wins | 4 |
| Championship | Rounds of penalty points until someone reaches 200 (100/300 in settings); lowest total wins | 4 |
| Knockout | After each round the player holding the most points is out; last one standing wins | 4 |
| Marathon | Two decks, three rounds, lowest total wins | 6 |
Works on phone and desktop, in light and dark mode, and can be added to the iPhone home screen.

## Rules
- Match the top card's **suit or number**. The first player to empty their hand wins the round.
- **8** is wild: play it any time and pick the next suit.
- **Stacking:** play several cards of the same number in one go, any suit. The first must match; the last sets the suit.
  Effects add up: two 2s = pick up 4; two Aces = direction unchanged; each Queen jumps one more seat.
- **2**: the next player picks up 2, unless they stack a 2 (penalties add up).
- **Q**: play moves to the player opposite (half-way round with 4 or 6 players; otherwise it skips one). **A**: reverses direction.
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
| `src/index.html` | Page shell |
| `src/styles.css` | Look and layout |
| `src/engine.js` | Rules and computer players (pure logic, works in Node too) |
| `src/app.js` | Table, controls, turn flow, saving |
| `build.py` | Builds `index.html` |
| `index.html` | **Generated: don't edit.** One self-contained page (CSS and JS inlined) |
| `styles.css`, `engine.js`, `app.js` (root) | **Generated** copies at the old addresses, for browsers still caching an older page |
| `test/engine.test.js` | Rules tests and 300 simulated games |

Edit `src/`, then run `python3 build.py` and `node test/engine.test.js`, and commit `index.html` with the change.
The build inlines everything, so a browser can never mix an old page with new scripts (GitHub Pages caches files
for 10 minutes), and rewrites CSS `light-dark()` colours so they also work on iOS before 17.5.
If a script error does happen, the page shows a message with a Reload button.

GitHub Pages serves `index.html` from `main`: https://brijeshgor-cpu.github.io/BG27-Eights/
The game in progress, settings and win record are saved in the browser (`localStorage`).

## Offline and card backs
- `sw.js` (built from `src/sw.js`, version-stamped) makes the game work offline after one visit: network first, saved copy with no signal.
- Settings → Card back: Midnight, Prism, Royal, Classic, Emerald, Sunset, Paper (`opts.back`, set on `<html data-back>`).

## Fair play
- Every shuffle and deal uses the device's secure random source (`crypto.getRandomValues`), so deals can't be predicted or replayed. Only the tests use a seeded generator.
- The AI decides from its own hand, the table and how many cards each player holds; it never sees anyone else's cards (tested).
