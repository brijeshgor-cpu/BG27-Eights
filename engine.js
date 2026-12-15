/* BG27 Eights: rules engine and computer players. Pure logic, no DOM.
   The state is plain JSON, so it can be saved and resumed. */
(function (root) {
  'use strict';
  var VERSION = 3;
  var SUITS = ['S', 'H', 'C', 'D'];
  var RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  var SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
  var NAME = { S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs' };
  var RULES = { wild: '8', draw2: '2', skip: 'Q', reverse: 'A', hand: 7 };

  function value(c) {
    if (c.r === '8') return 50;
    if (c.r === '2' || c.r === 'Q' || c.r === 'A') return 20;
    if (c.r === 'J' || c.r === 'K') return 10;
    return +c.r;
  }
  function label(c) { return c.r + SYM[c.s]; }

  // Randomness. The game uses the device's secure random source (crypto.getRandomValues) for every
  // shuffle and deal, so no deal can be predicted or replayed. A game created with seeded: true uses a
  // seeded generator (mulberry32) instead: only the tests do that, so their results repeat.
  function cryptoRand() {
    var c = typeof globalThis !== 'undefined' && globalThis.crypto;
    if (c && c.getRandomValues) { var u = new Uint32Array(1); c.getRandomValues(u); return u[0] / 4294967296; }
    return Math.random();
  }
  function rand(st) {
    if (!st.seeded) return cryptoRand();
    st.seed = (st.seed + 0x6D2B79F5) | 0;
    var t = Math.imul(st.seed ^ (st.seed >>> 15), 1 | st.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(st, a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand(st) * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x;
    }
    return a;
  }
  function newDeck(decks) {
    var d = [];
    for (var k = 0; k < (decks || 1); k++) {
      SUITS.forEach(function (s) { RANKS.forEach(function (r) { d.push({ r: r, s: s, id: r + s + (k ? '_' + k : '') }); }); });
    }
    return d;
  }

  function newGame(o) {
    var st = {
      v: VERSION, seed: o.seed | 0, seeded: o.seed != null && o.seeded !== false, round: 0,
      mode: o.mode || 'target',          // single | target | rounds | knockout
      target: o.target || 200, rounds: o.rounds || 3, handSize: o.hand || RULES.hand, decks: o.decks || 1,
      koOrder: [], ko: null,
      players: o.names.map(function (n, i) { return { name: n, ai: i > 0, hand: [], score: 0, last: '', out: false }; })
    };
    startRound(st);
    return st;
  }

  function startRound(st) {
    var n = st.players.length;
    st.round++;
    st.deck = shuffle(st, newDeck(st.decks));
    st.players.forEach(function (p) { p.hand = []; p.last = p.out ? 'out' : ''; p.roundPts = 0; });
    for (var k = 0; k < st.handSize; k++) st.players.forEach(function (p) { if (!p.out) p.hand.push(st.deck.pop()); });
    var start = st.deck.pop();
    while (start.r === RULES.wild) { // an 8 never starts the pile
      st.deck.splice(Math.floor(rand(st) * st.deck.length), 0, start);
      start = st.deck.pop();
    }
    st.discard = [start];
    st.suit = start.s;
    st.dir = 1;
    st.pending = 0;
    st.drawn = null;
    st.stuck = 0;
    st.moves = 0;
    st.ev = null;
    st.winner = null;
    st.counted = false;
    st.phase = 'play';
    st.ko = null;
    st.turn = (st.round - 1) % n; // the first player moves round by round
    while (st.players[st.turn].out) st.turn = (st.turn + 1) % n;
  }

  function top(st) { return st.discard[st.discard.length - 1]; }
  function nextIdx(st, steps) { // steps over players still in the game
    var n = st.players.length, i = st.turn;
    for (var k = 0; k < (steps == null ? 1 : steps); k++) {
      do { i = ((i + st.dir) % n + n) % n; } while (st.players[i].out);
    }
    return i;
  }
  function activeN(st) { return st.players.filter(function (p) { return !p.out; }).length; }
  // A Queen moves play to the player opposite: half-way round with 4 or 6 players; otherwise it skips one
  // (so in a duel, the Queen's player goes again).
  function qJump(st) { var na = activeN(st); return na >= 4 && na % 2 === 0 ? na / 2 : 2; }
  function canPlay(st, c) {
    if (st.pending > 0) return c.r === RULES.draw2;
    return c.r === RULES.wild || c.s === st.suit || c.r === top(st).r;
  }
  function playable(st, pi) {
    return st.players[pi].hand.filter(function (c) {
      return canPlay(st, c) && (!st.drawn || c.id === st.drawn);
    });
  }
  function check(st, pi) {
    if (st.phase !== 'play') throw new Error('Round is over');
    if (pi !== st.turn) throw new Error('Not your turn');
  }
  function advance(st, steps) { st.turn = nextIdx(st, steps); st.moves++; }

  function refill(st) {
    if (st.deck.length || st.discard.length < 2) return;
    var t = st.discard.pop();
    st.deck = shuffle(st, st.discard);
    st.discard = [t];
  }
  function drawCards(st, pi, n) {
    var got = [];
    for (var i = 0; i < n; i++) {
      refill(st);
      if (!st.deck.length) break;
      var c = st.deck.pop();
      st.players[pi].hand.push(c);
      got.push(c);
    }
    return got;
  }

  // ids: one card id, or several of the same number (played in that order; the last one sets the suit).
  function play(st, pi, ids, suit) {
    check(st, pi);
    var p = st.players[pi];
    if (!Array.isArray(ids)) ids = [ids];
    if (!ids.length || new Set(ids).size !== ids.length) throw new Error('Pick a card');
    var cards = ids.map(function (id) {
      var c = p.hand.find(function (x) { return x.id === id; });
      if (!c) throw new Error('Card not in hand');
      return c;
    });
    var c = cards[0], last = cards[cards.length - 1], k = cards.length;
    if (cards.some(function (x) { return x.r !== c.r; })) throw new Error('Only cards of the same number can be stacked');
    if (st.drawn && c.id !== st.drawn) throw new Error('Play the card you drew, or pass');
    if (!canPlay(st, c)) throw new Error('That card does not match');
    if (c.r === RULES.wild && !SYM[suit]) throw new Error('Choose a suit');
    p.hand = p.hand.filter(function (x) { return ids.indexOf(x.id) < 0; });
    cards.forEach(function (x) { st.discard.push(x); });
    st.suit = c.r === RULES.wild ? suit : last.s;
    st.drawn = null;
    st.stuck = 0;
    var n = activeN(st), ev = { pi: pi, kind: 'play', card: last, cards: cards, k: k, suit: st.suit };
    p.last = 'played ' + cards.map(label).join(' ') + (c.r === RULES.wild ? ', ' + SYM[suit] : '');
    st.ev = ev;
    if (!p.hand.length) { endRound(st, pi); return ev; }
    if (c.r === RULES.draw2) {
      st.pending += 2 * k; ev.effect = 'draw2'; ev.target = nextIdx(st, 1); ev.n = st.pending; advance(st, 1);
    } else if (c.r === RULES.skip) { // each extra Queen jumps one more seat
      var jump = qJump(st) + (k - 1);
      ev.effect = 'skip'; ev.target = nextIdx(st, 1);
      ev.skipped = [];
      for (var j = 1; j < jump; j++) { var sk = nextIdx(st, j); if (sk !== pi && ev.skipped.indexOf(sk) < 0) { st.players[sk].last = 'skipped'; ev.skipped.push(sk); } }
      advance(st, jump);
    } else if (c.r === RULES.reverse) { // each Ace flips direction
      if (k % 2) st.dir = -st.dir;
      ev.effect = 'reverse';
      if (n === 2) advance(st, k % 2 ? 2 : 1); else advance(st, 1);
    } else {
      if (c.r === RULES.wild) ev.effect = 'wild';
      advance(st, 1);
    }
    return ev;
  }

  function draw(st, pi) {
    check(st, pi);
    if (st.drawn) throw new Error('Already drew: play it or pass');
    var p = st.players[pi], ev;
    if (st.pending > 0) {
      var got = drawCards(st, pi, st.pending);
      ev = { pi: pi, kind: 'forced', n: got.length, cards: got };
      p.last = 'drew ' + got.length;
      st.pending = 0;
      st.ev = ev;
      advance(st, 1);
      return ev;
    }
    var g = drawCards(st, pi, 1);
    ev = { pi: pi, kind: 'draw', n: g.length, cards: g };
    st.ev = ev;
    if (!g.length) { // no cards left anywhere
      p.last = 'passed'; ev.kind = 'pass';
      if (++st.stuck >= activeN(st) * 2) return stalemate(st), ev;
      advance(st, 1);
      return ev;
    }
    st.stuck = 0;
    if (canPlay(st, g[0])) { st.drawn = g[0].id; ev.playable = true; p.last = 'drew 1'; st.moves++; }
    else { p.last = 'drew 1'; advance(st, 1); }
    return ev;
  }

  function pass(st, pi) {
    check(st, pi);
    if (!st.drawn) throw new Error('Draw first');
    st.drawn = null;
    st.players[pi].last = 'drew 1, passed';
    st.ev = { pi: pi, kind: 'pass' };
    advance(st, 1);
    return st.ev;
  }

  function handPts(p) { return p.hand.reduce(function (a, c) { return a + value(c); }, 0); }
  function endRound(st, wi) {
    st.players.forEach(function (p) { if (!p.out) { p.roundPts = handPts(p); p.score += p.roundPts; } });
    st.winner = wi;
    if (st.mode === 'single') st.phase = 'gameEnd';
    else if (st.mode === 'rounds') st.phase = st.round >= st.rounds ? 'gameEnd' : 'roundEnd';
    else if (st.mode === 'knockout') {
      // the player holding the most points is out (ties: more cards, then the later seat)
      var ko = -1;
      st.players.forEach(function (p, i) {
        if (p.out || i === wi) return;
        var q = st.players[ko];
        if (ko < 0 || p.roundPts > q.roundPts || (p.roundPts === q.roundPts && p.hand.length >= q.hand.length)) ko = i;
      });
      st.players[ko].out = true; st.players[ko].last = 'out';
      st.koOrder.push(ko); st.ko = ko;
      st.phase = activeN(st) <= 1 ? 'gameEnd' : 'roundEnd';
    } else st.phase = st.players.some(function (p) { return p.score >= st.target; }) ? 'gameEnd' : 'roundEnd';
  }
  function stalemate(st) { // lowest hand wins the round
    var best = -1;
    st.players.forEach(function (p, i) { if (!p.out && (best < 0 || handPts(p) < handPts(st.players[best]))) best = i; });
    endRound(st, best);
  }
  // Final order, best first.
  function standings(st) {
    var rows = st.players.map(function (p, i) { return { i: i, name: p.name, score: p.score, round: p.roundPts || 0, cards: p.hand.length, out: p.out }; });
    if (st.mode === 'knockout') {
      var live = rows.filter(function (r) { return !r.out; }).sort(function (a, b) { return (a.i === st.winner ? -1 : 0) - (b.i === st.winner ? -1 : 0) || a.round - b.round; });
      return live.concat(st.koOrder.slice().reverse().map(function (i) { return rows[i]; }));
    }
    if (st.mode === 'single') return rows.sort(function (a, b) { return (b.i === st.winner) - (a.i === st.winner) || a.round - b.round || a.i - b.i; });
    return rows.sort(function (a, b) { return a.score - b.score || a.i - b.i; });
  }
  // Play the rest of the game with computer players (used when you are knocked out).
  function finishAuto(st) {
    for (var g = 0; g < 200000 && st.phase !== 'gameEnd'; g++) {
      if (st.phase === 'roundEnd') { startRound(st); continue; }
      var mv = aiMove(st, st.turn);
      if (mv.type === 'play') play(st, st.turn, mv.ids, mv.suit);
      else if (mv.type === 'draw') draw(st, st.turn); else pass(st, st.turn);
    }
  }
  function nextRound(st) { if (st.phase === 'roundEnd') startRound(st); }

  // ---- Computer player ----
  function bestSuit(hand) {
    var best = null, bc = -1, bv = -1;
    SUITS.forEach(function (s) {
      var cs = hand.filter(function (c) { return c.s === s && c.r !== RULES.wild; });
      var v = cs.reduce(function (a, c) { return a + value(c); }, 0);
      if (cs.length > bc || (cs.length === bc && v > bv)) { best = s; bc = cs.length; bv = v; }
    });
    return best;
  }
  function aiMove(st, pi) {
    var p = st.players[pi], opts = playable(st, pi);
    if (!opts.length) return st.drawn ? { type: 'pass' } : { type: 'draw' };
    var nextP = st.players[nextIdx(st, 1)], threat = nextP.hand.length <= 2, na = activeN(st);
    var best = null, bs = -1e9;
    opts.forEach(function (c) {
      var group = [c];
      if (c.r !== RULES.wild) { // stack every other card of this number; end on the suit we hold most of
        var more = p.hand.filter(function (x) { return x.r === c.r && x.id !== c.id; });
        var left = p.hand.filter(function (x) { return x.r !== c.r; });
        more.sort(function (a, b) {
          var ca = left.filter(function (x) { return x.s === a.s; }).length, cb = left.filter(function (x) { return x.s === b.s; }).length;
          return ca - cb;
        });
        group = group.concat(more);
      }
      var ids = group.map(function (x) { return x.id; });
      var rest = p.hand.filter(function (x) { return ids.indexOf(x.id) < 0; });
      var lastS = group[group.length - 1].s, s = 0;
      if (c.r === RULES.wild) { s -= 30; if (rest.length <= 1) s += 60; } // save 8s
      else s += 3 * rest.filter(function (x) { return x.s === lastS; }).length; // keep control of a suit
      s += group.reduce(function (a, x) { return a + value(x); }, 0) / 5 + 6 * (group.length - 1); // shed cards and points
      if (!rest.length) s += 100;
      if (c.r === RULES.draw2) s += threat ? 25 : 4;
      if (c.r === RULES.skip) s += threat ? 22 : 3;
      if (c.r === RULES.reverse) s += threat ? (na === 2 ? 22 : 6) : 1;
      if (s > bs) { bs = s; best = { c: c, ids: ids }; }
    });
    var mv = { type: 'play', id: best.ids[0], ids: best.ids };
    if (best.c.r === RULES.wild) mv.suit = bestSuit(p.hand.filter(function (x) { return x.id !== best.c.id; })) || best.c.s;
    return mv;
  }

  var api = {
    VERSION: VERSION, SUITS: SUITS, RANKS: RANKS, SYM: SYM, NAME: NAME, RULES: RULES,
    value: value, label: label, newGame: newGame, startRound: startRound, nextRound: nextRound,
    top: top, canPlay: canPlay, playable: playable, nextIdx: nextIdx, activeN: activeN, finishAuto: finishAuto,
    play: play, draw: draw, pass: pass, standings: standings, handPts: handPts,
    bestSuit: bestSuit, aiMove: aiMove
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Eights = api;
})(this);
