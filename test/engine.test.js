// Run: node test/engine.test.js
const E = require('../src/engine.js');
const assert = require('assert');
let pass = 0;
function t(name, fn) { fn(); pass++; console.log('ok', name); }
const mk = (seed) => E.newGame({ names: ['You', 'Fox', 'Owl', 'Panda'], target: 200, seed });
const C = (id) => ({ r: id.slice(0, -1), s: id.slice(-1), id });

t('deal: 7 each, 52 cards accounted for, no 8 to start', () => {
  for (let s = 1; s < 200; s++) {
    const st = mk(s);
    st.players.forEach(p => assert.strictEqual(p.hand.length, 7));
    assert.strictEqual(st.deck.length + st.discard.length + 28, 52);
    assert.notStrictEqual(E.top(st).r, '8');
  }
});

t('matching: suit, rank, 8 wild', () => {
  const st = mk(1); st.discard = [C('6C')]; st.suit = 'C';
  assert(E.canPlay(st, C('10C'))); assert(E.canPlay(st, C('6H'))); assert(E.canPlay(st, C('8D')));
  assert(!E.canPlay(st, C('7D')));
});

t('8 sets the suit; must choose one', () => {
  const st = mk(2); st.turn = 0; st.discard = [C('6C')]; st.suit = 'C';
  st.players[0].hand = [C('8D'), C('3S')];
  assert.throws(() => E.play(st, 0, '8D'));
  E.play(st, 0, '8D', 'S');
  assert.strictEqual(st.suit, 'S'); assert.strictEqual(st.turn, 1);
});

t('2 = draw two, stacks, then forced draw', () => {
  const st = mk(3); st.turn = 0; st.discard = [C('6C')]; st.suit = 'C';
  st.players[0].hand = [C('2C'), C('3S')]; st.players[1].hand = [C('2H'), C('4H')]; st.players[2].hand = [C('9S'), C('KD')];
  E.play(st, 0, '2C'); assert.strictEqual(st.pending, 2);
  assert.throws(() => E.play(st, 1, '4H')); // only a 2 while a draw is pending
  E.play(st, 1, '2H'); assert.strictEqual(st.pending, 4); assert.strictEqual(st.turn, 2);
  const before = st.players[2].hand.length; E.draw(st, 2);
  assert.strictEqual(st.players[2].hand.length, before + 4); assert.strictEqual(st.pending, 0); assert.strictEqual(st.turn, 3);
});

t('Q moves play to the player opposite', () => {
  const st = mk(4); st.turn = 0; st.discard = [C('6C')]; st.suit = 'C';
  st.players[0].hand = [C('QC'), C('3S')]; E.play(st, 0, 'QC'); assert.strictEqual(st.turn, 2);
});

t('stack same number, any suit; last card sets the suit', () => {
  const st = mk(8); st.turn = 0; st.discard = [C('7C')]; st.suit = 'C';
  st.players[0].hand = [C('7H'), C('7D'), C('3S')];
  E.play(st, 0, ['7H', '7D']); assert.strictEqual(st.suit, 'D'); assert.strictEqual(st.players[0].hand.length, 1);
  const st2 = mk(9); st2.turn = 0; st2.discard = [C('7C')]; st2.suit = 'C';
  st2.players[0].hand = [C('7H'), C('9H'), C('3S')];
  assert.throws(() => E.play(st2, 0, ['7H', '9H']));
  st2.players[0].hand = [C('5H'), C('5C'), C('3S')];
  assert.throws(() => E.play(st2, 0, ['5H', '5C'])); // the first card must match
  E.play(st2, 0, ['5C', '5H']); assert.strictEqual(st2.suit, 'H');
});

t('two 2s at once = draw 4', () => {
  const st = mk(10); st.turn = 0; st.discard = [C('6C')]; st.suit = 'C';
  st.players[0].hand = [C('2C'), C('2D'), C('3S')]; E.play(st, 0, ['2C', '2D']); assert.strictEqual(st.pending, 4);
});

t('A reverses direction', () => {
  const st = mk(5); st.turn = 0; st.discard = [C('6C')]; st.suit = 'C';
  st.players[0].hand = [C('AC'), C('3S')]; E.play(st, 0, 'AC'); assert.strictEqual(st.dir, -1); assert.strictEqual(st.turn, 3);
});

t('draw: a playable drawn card may be played or passed; nothing else', () => {
  const st = mk(6); st.turn = 0; st.discard = [C('6C')]; st.suit = 'C';
  st.players[0].hand = [C('3S')]; st.deck.push(C('9C'));
  const ev = E.draw(st, 0); assert(ev.playable); assert.strictEqual(st.turn, 0);
  assert.throws(() => E.draw(st, 0)); E.pass(st, 0); assert.strictEqual(st.turn, 1);
});

t('going out scores the others and ends the round', () => {
  const st = mk(7); st.turn = 0; st.discard = [C('6C')]; st.suit = 'C';
  st.players[0].hand = [C('9C')]; st.players[1].hand = [C('8S'), C('KD')];
  E.play(st, 0, '9C');
  assert.strictEqual(st.phase, 'roundEnd'); assert.strictEqual(st.winner, 0);
  assert.strictEqual(st.players[1].roundPts, 60);
  st.players[1].hand = [C('QS'), C('AH'), C('2D'), C('5C')]; assert.strictEqual(E.handPts(st.players[1]), 65); assert.strictEqual(st.players[0].roundPts, 0);
});

t('full games between computer players always finish and keep 52 cards', () => {
  for (let s = 1; s <= 300; s++) {
    const st = mk(s * 7919); let guard = 0;
    while (st.phase !== 'gameEnd') {
      if (st.phase === 'roundEnd') { E.nextRound(st); continue; }
      const mv = E.aiMove(st, st.turn);
      if (mv.type === 'play') E.play(st, st.turn, mv.ids, mv.suit);
      else if (mv.type === 'draw') E.draw(st, st.turn); else E.pass(st, st.turn);
      const total = st.deck.length + st.discard.length + st.players.reduce((a, p) => a + p.hand.length, 0);
      if (st.phase === 'play') assert.strictEqual(total, 52);
      assert(++guard < 20000, 'game did not end');
    }
    assert(st.players.some(p => p.score >= 200));
  }
});

t('smart computer beats a random player', () => {
  let wins = 0, games = 400;
  for (let s = 1; s <= games; s++) {
    const st = E.newGame({ names: ['Smart', 'Random'], target: 200, seed: s * 31 });
    let r = s, guard2 = 0;
    while (st.phase === 'play') { if (guard2++ > 5000) break;
      let mv = E.aiMove(st, st.turn);
      if (st.turn === 1) {
        const o = E.playable(st, 1);
        r = (r * 1103515245 + 12345) & 0x7fffffff;
        if (o.length) { const c = o[r % o.length]; mv = { type: 'play', id: c.id, suit: 'S' }; }
      }
      if (mv.type === 'play') E.play(st, st.turn, mv.ids || mv.id, mv.suit);
      else if (mv.type === 'draw') E.draw(st, st.turn); else E.pass(st, st.turn);
    }
    if (st.winner === 0) wins++;
  }
  console.log('   smart win rate vs random:', (wins / games * 100).toFixed(0) + '%');
  assert(wins / games > 0.5);
});

const play = (st) => { const mv = E.aiMove(st, st.turn);
  if (mv.type === 'play') E.play(st, st.turn, mv.ids, mv.suit); else if (mv.type === 'draw') E.draw(st, st.turn); else E.pass(st, st.turn); };
const total = (st) => st.deck.length + st.discard.length + st.players.reduce((a, p) => a + p.hand.length, 0);

t('modes: duel, quick, classic end after one round', () => {
  for (const [names, hand] of [[['You', 'Fox'], 7], [['You', 'Fox', 'Owl', 'Panda'], 4], [['You', 'Fox', 'Owl', 'Panda'], 7]]) {
    for (let s = 1; s < 60; s++) {
      const st = E.newGame({ names, mode: 'single', hand, seed: s });
      st.players.forEach(p => assert.strictEqual(p.hand.length, hand));
      let g = 0; while (st.phase === 'play') { play(st); assert(++g < 5000); }
      assert.strictEqual(st.phase, 'gameEnd');
      assert.strictEqual(E.standings(st)[0].i, st.winner);
    }
  }
});

t('duel and quick: rounds until someone reaches 100, lowest total wins', () => {
  for (const [names, hand] of [[['You', 'Fox'], 7], [['You', 'Fox', 'Owl', 'Panda'], 4]]) {
    for (let s = 1; s < 30; s++) {
      const st = E.newGame({ names, mode: 'target', target: 100, hand, seed: s });
      let g = 0;
      while (st.phase !== 'gameEnd') { if (st.phase === 'roundEnd') E.nextRound(st); else play(st); assert(++g < 50000); }
      assert(st.players.some(p => p.score >= 100));
      const low = Math.min(...st.players.map(p => p.score));
      assert.strictEqual(st.players[E.standings(st)[0].i].score, low);
    }
  }
});
t('duel: a Queen or a single Ace means you go again', () => {
  const st = E.newGame({ names: ['You', 'Fox'], mode: 'single', seed: 3 });
  st.turn = 0; st.discard = [C('6C')]; st.suit = 'C';
  st.players[0].hand = [C('QC'), C('AC'), C('3S')];
  E.play(st, 0, 'QC'); assert.strictEqual(st.turn, 0);
  E.play(st, 0, 'AC'); assert.strictEqual(st.turn, 0);
});

t('marathon: six players, two decks, unique ids, three rounds', () => {
  for (let s = 1; s < 40; s++) {
    const st = E.newGame({ names: ['You', 'A', 'B', 'C', 'D', 'E'], mode: 'rounds', rounds: 3, decks: 2, seed: s * 13 });
    assert.strictEqual(new Set(st.deck.concat(st.discard, ...st.players.map(p => p.hand)).map(c => c.id)).size, 104);
    let g = 0;
    while (st.phase !== 'gameEnd') { if (st.phase === 'roundEnd') { E.nextRound(st); continue; } play(st); if (st.phase === 'play') assert.strictEqual(total(st), 104); assert(++g < 50000); }
    assert.strictEqual(st.round, 3);
  }
});

t('six players: a Queen moves play to the player opposite', () => {
  const st = E.newGame({ names: ['You', 'A', 'B', 'C', 'D', 'E'], mode: 'rounds', decks: 2, seed: 5 });
  st.turn = 0; st.discard = [C('6C')]; st.suit = 'C'; st.players[0].hand = [C('QC'), C('3S')];
  E.play(st, 0, 'QC'); assert.strictEqual(st.turn, 3);
});

t('knockout: one player out per round, last one standing wins', () => {
  for (let s = 1; s < 80; s++) {
    const st = E.newGame({ names: ['You', 'Fox', 'Owl', 'Panda'], mode: 'knockout', seed: s * 17 });
    let g = 0, rounds = 0;
    while (st.phase !== 'gameEnd') {
      if (st.phase === 'roundEnd') { assert(st.ko !== null && st.ko !== st.winner); E.nextRound(st); continue; }
      const before = st.round; play(st); if (st.phase !== 'play' && st.round === before) rounds++;
      assert(++g < 50000);
    }
    assert.strictEqual(st.koOrder.length, 3); assert.strictEqual(E.activeN(st), 1);
    const order = E.standings(st).map(r => r.i);
    assert.strictEqual(new Set(order).size, 4); assert(!st.players[order[0]].out);
  }
});

t('knockout: if you are out, the rest plays out automatically', () => {
  const st = E.newGame({ names: ['You', 'Fox', 'Owl', 'Panda'], mode: 'knockout', seed: 99 });
  st.players[0].out = true; st.koOrder.push(0); st.phase = 'roundEnd';
  E.finishAuto(st); assert.strictEqual(st.phase, 'gameEnd'); assert.strictEqual(st.koOrder.length, 3);
});

t('real games: deals are random, never repeated, and not tied to a seed', () => {
  const deals = new Set();
  for (let i = 0; i < 200; i++) {
    const st = E.newGame({ names: ['You', 'Fox', 'Owl', 'Panda'] });
    assert(!st.seeded);
    deals.add(st.players.map(p => p.hand.map(c => c.id).join(',')).join('|') + '/' + E.top(st).id);
  }
  assert.strictEqual(deals.size, 200);
  // every card turns up in your starting hand across many deals (no card is favoured or excluded)
  const seen = new Set();
  for (let i = 0; i < 400; i++) E.newGame({ names: ['You', 'Fox'] }).players[0].hand.forEach(c => seen.add(c.id));
  assert.strictEqual(seen.size, 52);
});

t('AI never looks at other players\' cards: only their counts', () => {
  for (let s = 1; s < 200; s++) {
    const st = E.newGame({ names: ['You', 'Fox', 'Owl', 'Panda'], seed: s });
    const pi = st.turn;
    const before = JSON.stringify(E.aiMove(st, pi));
    // swap every other player's hidden cards for random cards from the deck, keeping the counts
    const pool = st.players.filter((p, i) => i !== pi).flatMap(p => p.hand).concat(st.deck);
    for (let k = pool.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [pool[k], pool[j]] = [pool[j], pool[k]]; }
    st.players.forEach((p, i) => { if (i !== pi) p.hand = pool.splice(0, p.hand.length); });
    st.deck = pool;
    assert.strictEqual(JSON.stringify(E.aiMove(st, pi)), before);
  }
});

console.log(pass + ' tests passed');
