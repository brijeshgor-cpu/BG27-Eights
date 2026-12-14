/* BG27 Eights: table, controls and turn flow. */
{
  const E = window.Eights;
  const $ = (s) => document.querySelector(s);
  const SYM = E.SYM, NAME = E.NAME;
  const ICON = {
    trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M10 17h4"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4 14h6l-1 8 9-12h-6z"/></svg>',
    duel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 4l9 9M20 4l-9 9M7 14l-3 3 3 3 3-3M17 14l3 3-3 3-3-3"/></svg>',
    ko: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/></svg>',
    six: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="6" cy="8" r="2.4"/><circle cx="12" cy="6" r="2.4"/><circle cx="18" cy="8" r="2.4"/><circle cx="6" cy="16" r="2.4"/><circle cx="12" cy="18" r="2.4"/><circle cx="18" cy="16" r="2.4"/></svg>',
    eight: '<b>8</b>'
  };
  const MODES = {
    classic: { name: 'Classic', icon: 'eight', col: '#2F74E8', dur: '5–10 min', who: '4 players', desc: 'Match ranks or suits, use wild eights and be the first to empty your hand.', cfg: { n: 4, mode: 'single' } },
    duel: { name: 'Duel', icon: 'duel', col: '#E0394A', dur: '3–5 min', who: '1 v 1', desc: 'A tactical head-to-head against one opponent. A Queen or a single Ace means you go again.', cfg: { n: 2, mode: 'single' } },
    quick: { name: 'Quick Eights', icon: 'bolt', col: '#25A05E', dur: '2–3 min', who: '4 players', desc: 'Start with four cards for a shorter, faster match.', cfg: { n: 4, mode: 'single', hand: 4 } },
    champ: { name: 'Championship', icon: 'trophy', col: '#7A4CD9', dur: '15–20 min', who: '4 players', desc: 'Several rounds of penalty points. The game ends when someone reaches the target; lowest score wins.', cfg: { n: 4, mode: 'target' } },
    ko: { name: 'Knockout', icon: 'ko', col: '#E2862A', dur: '10–15 min', who: '4 players', desc: 'After each round, the player holding the most points is knocked out. Last one standing wins.', cfg: { n: 4, mode: 'knockout' } },
    marathon: { name: 'Marathon', icon: 'six', col: '#139A9A', dur: '10–20 min', who: '6 players · 2 decks', desc: 'Six players and two decks over three rounds. Lowest total wins.', cfg: { n: 6, mode: 'rounds', rounds: 3, decks: 2 } }
  };
  const ORDER = ['classic', 'duel', 'quick', 'champ', 'ko', 'marathon'];
  const BOTS = { 2: ['Fox'], 4: ['Fox', 'Owl', 'Panda'], 6: ['Fox', 'Owl', 'Bear', 'Panda', 'Koala'] };
  // seats: [left column, top row, right column], in clockwise order from you
  const LAYOUT = { 2: [[], [1], []], 4: [[1], [2], [3]], 6: [[1], [2, 3, 4], [5]] };
  const TURN_SECS = 30;
  const TAG = { '2': '+2', Q: 'JUMP', A: 'REV', '8': 'WILD' };

  const store = {
    get(k, d) { try { const v = localStorage.getItem('bg27e:' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('bg27e:' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  };
  let opts = Object.assign({ target: 200, timer: true, speed: 1 }, store.get('set', {}));
  let stats = Object.assign({ games: 0, wins: 0, rounds: 0, roundWins: 0, m: {} }, store.get('stats', {}));
  if (!stats.m) stats.m = {};
  let st = store.get('game', null);
  if (!st || st.v !== E.VERSION || !st.players || !MODES[st.key]) st = null;
  let homeOn = true;

  let sel = [], hideTop = 0, hideIds = [], busy = false, ptrA = 180, aiT = null, tmT = null, tmKey = null, toastT = null, sheetKind = null;

  function fresh(key) {
    const c = MODES[key].cfg;
    const g = E.newGame({ names: ['You'].concat(BOTS[c.n]), mode: c.mode, hand: c.hand, decks: c.decks, rounds: c.rounds,
      target: opts.target, seed: (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0 });
    g.key = key;
    return g;
  }
  function live() { return st && st.phase !== 'gameEnd'; }
  function save() { store.set('game', st); }
  function delay() { return [2100, 1400, 800][opts.speed] || 1400; }
  const RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const EASE = 'cubic-bezier(.2,.85,.25,1)';
  function hashRot(id) { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0; return ((Math.abs(h) % 13) - 6) + 'deg'; }
  function order(a, b) {
    const rk = (c) => c.r === '8' ? 99 : E.RANKS.indexOf(c.r);
    const sk = (c) => c.r === '8' ? 9 : E.SUITS.indexOf(c.s);
    return sk(a) - sk(b) || rk(a) - rk(b);
  }

  const FX = { // big centre marks for action cards
    '2': '<b class="fxt">+2</b>',
    Q: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="17" fill="none" stroke="currentColor" stroke-width="6"/><path d="M12 36 36 12" stroke="currentColor" stroke-width="6" stroke-linecap="round"/></svg>',
    A: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 17h30M30 9l8 8-8 8"/><path d="M40 31H10M18 23l-8 8 8 8"/></svg>'
  };
  function cardHTML(c, cls, style, num) {
    const t = TAG[c.r], fx = FX[c.r];
    const rank = c.r === '2' ? '+2' : c.r;
    return `<div class="card k-${c.s} ${c.r === '8' ? 'w8' : ''} ${fx ? 'act-' + (c.r === '2' ? 'd2' : c.r) : ''} ${cls || ''}" data-id="${c.id}" style="${style || ''}">` +
      `<span class="r">${rank}</span><span class="s">${SYM[c.s]}</span>${t && !fx ? `<span class="tag">${t}</span>` : ''}` +
      (fx ? `<span class="fx">${fx}</span>` : '') +
      `${c.r === '8' || fx ? '' : `<span class="big">${SYM[c.s]}</span>`}${num ? `<span class="ord">${num}</span>` : ''}</div>`;
  }


  // ---------- drawing ----------
  function render() {
    const me = st.players[0], myTurn = st.phase === 'play' && st.turn === 0;
    const M = MODES[st.key];
    $('#modeName').textContent = M.name;
    $('#round').innerHTML = st.mode === 'single' ? `${st.players.length} players · ${st.handSize} cards`
      : st.mode === 'target' ? `Round <b>${st.round}</b> · ends at ${st.target}`
      : st.mode === 'rounds' ? `Round <b>${st.round}</b> of ${st.rounds}`
      : `Round <b>${st.round}</b> · ${E.activeN(st)} left`;
    const sc = st.mode === 'single' || st.mode === 'knockout';
    $('#myScore').textContent = sc ? me.hand.length : me.score;
    $('#myScoreL').textContent = sc ? 'cards' : 'pts';
    const app = $('#app');
    app.classList.toggle('t-me', myTurn);
    app.classList.toggle('t-opp', st.phase === 'play' && st.turn !== 0);
    const ptr = $('#ptr');
    ptr.hidden = st.phase !== 'play';

    const nxt = st.phase === 'play' ? E.nextIdx(st, 1) : -1;
    const L = LAYOUT[st.players.length], many = L[1].length > 1;
    const seat = (i, where) => {
      const p = st.players[i], act = st.phase === 'play' && st.turn === i;
      const minis = '<div class="minis">' + '<i></i>'.repeat(Math.min(p.hand.length, 7)) + '</div>';
      const note = p.out ? '<small class="ko">Out</small>' : act ? '<small class="on">Playing…</small>' : `<small>${p.last || (st.mode === 'single' || st.mode === 'knockout' ? '' : p.score + ' pts') || '\u00a0'}</small>`;
      const who = `<span class="nm">${p.name}</span>${note}`;
      const wide = where === 'top' && !many;
      return `<div id="seat${i}" class="seat ${wide ? 'wide' : 'col'} ${p.name.toLowerCase()} ${act ? 'act' : ''} ${p.out ? 'out' : ''}" data-seat="${i}">` +
        (i === nxt && !act ? '<span class="nx">NEXT</span>' : '') +
        `<div class="av">${p.name[0]}<span class="n ${p.hand.length <= 2 && !p.out ? 'low' : ''}">${p.out ? '✕' : p.hand.length}</span></div>` +
        (wide ? `<div class="who">${who}</div>${minis}` : who + (many && where === 'top' ? '' : minis)) + '</div>';
    };
    $('#leftCol').innerHTML = L[0].map((i) => seat(i, 'side')).join('');
    $('#topRow').innerHTML = L[1].map((i) => seat(i, 'top')).join('');
    $('#rightCol').innerHTML = L[2].map((i) => seat(i, 'side')).join('');
    $('#topRow').classList.toggle('many', many);
    if (st.phase === 'play') { // swing the pointer to whoever is playing (shortest way round)
      let want = 180;
      const av = st.turn !== 0 && document.querySelector(`#seat${st.turn} .av`), ring = $('#ptr');
      if (av) {
        const a = av.getBoundingClientRect(), r = ring.getBoundingClientRect();
        want = Math.atan2((a.left + a.width / 2) - (r.left + r.width / 2), -((a.top + a.height / 2) - (r.top + r.height / 2))) * 180 / Math.PI;
      }
      const d = ((want - ptrA) % 360 + 540) % 360 - 180;
      ptrA += d; ptr.style.rotate = ptrA + 'deg';
    }
    $('#ring').classList.toggle('ccw', st.dir === -1);

    const deck = $('#deck');
    const canDraw = myTurn && !st.drawn;
    deck.disabled = !canDraw;
    deck.classList.toggle('go', canDraw && (st.pending > 0 || !E.playable(st, 0).length));
    deck.classList.toggle('empty', !st.deck.length);
    $('#deckN').textContent = st.deck.length + ' left';

    const d = st.discard, n = d.length;
    let html = n > 1 ? cardHTML(d[n - 2], hideTop > 1 ? 'under hid' : 'under', `--rot:${hashRot(d[n - 2].id)}`) : '';
    const t = d[n - 1];
    let st2 = `--rot:${hashRot(t.id)}`;
    let topH = cardHTML(t, hideTop ? 'top hid' : 'top', st2);
    if (t.r === '8') topH = topH.slice(0, -6) + `<span class="pick" style="--pc:var(--f${st.suit})">${SYM[st.suit]}</span></div>`;
    html += topH;
    $('#discard').innerHTML = html;

    const chips = [`<span class="chip suit k-${st.suit}"><span class="d"></span>${NAME[st.suit]}</span>`,
      `<span class="chip">${st.dir === 1 ? '↻ Clockwise' : '↺ Anticlockwise'}</span>`];
    if (st.pending) chips.push(`<span class="chip hot">+${st.pending} to draw</span>`);
    $('#chips').innerHTML = chips.join('');

    // turn text
    let T, S;
    if (st.phase !== 'play') { T = st.winner === 0 ? 'You went out' : `${st.players[st.winner].name} went out`; S = st.phase === 'gameEnd' ? 'Game over' : 'Round over'; }
    else if (me.out) { T = 'You\'re out'; S = 'Watching the rest'; }
    else if (myTurn) {
      T = 'Your turn';
      const ok = E.playable(st, 0);
      if (st.pending) S = ok.length ? `Stack a 2, or draw ${st.pending}` : `No 2 to stack: draw ${st.pending}`;
      else if (st.drawn) S = ok.length ? `You drew ${E.label(ok[0])}: play it or pass` : 'Pass';
      else if (!ok.length) S = 'No match: draw a card';
      else if (sel.length && me.hand.some((c) => c.r === selRank() && !sel.includes(c.id)))
        S = `Tap your other ${selRank()}s to stack them`;
      else if (sel.length > 1) S = `The last card you tapped sets the suit`;
      else S = `Match ${t.r === '8' ? '' : t.r + ' or '}${SYM[st.suit]}, or play an 8`;
    } else { T = `${st.players[st.turn].name}'s turn`; S = st.pending ? `Must stack a 2 or draw ${st.pending}` : (nxt === 0 ? 'You\'re next' : `Then ${st.players[nxt].name}`); }
    $('#turnT').textContent = T;
    $('#turnS').textContent = S;

    // hand
    const hand = me.hand.slice().sort(order);
    const ok = new Set(myTurn ? E.playable(st, 0).map((c) => c.id) : []);
    if (sel.length && !ok.has(sel[0])) sel = [];
    const rank = selRank();
    const box = $('#hand'), W = box.clientWidth, cw = parseFloat(getComputedStyle(deck).width) || 84;
    const step = hand.length > 1 ? Math.min(cw * 0.62, (W - cw) / (hand.length - 1)) : 0;
    const left0 = (W - (cw + step * (hand.length - 1))) / 2;
    box.innerHTML = hand.map((c, i) => {
      const can = ok.has(c.id) || (rank && c.r === rank);
      const si = sel.indexOf(c.id);
      const cls = [myTurn ? (can ? 'ok' : 'dim') : '', si >= 0 ? 'sel' : '', hideIds.includes(c.id) ? 'hid' : ''].join(' ');
      return cardHTML(c, cls, `left:${left0 + i * step}px;z-index:${i + 1}`, sel.length > 1 && si >= 0 ? si + 1 : 0);
    }).join('');

    // buttons
    const selC = sel.map((id) => me.hand.find((c) => c.id === id)).filter(Boolean);
    const draw = st.drawn ? `<button class="btn" data-act="pass" ${myTurn ? '' : 'disabled'}>Pass</button>`
      : `<button class="btn" data-act="draw" ${canDraw ? '' : 'disabled'}>${st.pending && myTurn ? 'Draw ' + st.pending : 'Draw'}</button>`;
    $('#bar').innerHTML = draw +
      `<button class="btn sq" data-act="hint" aria-label="Hint" ${myTurn && ok.size ? '' : 'disabled'}><span class="bulb"></span></button>` +
      `<button class="btn pri" data-act="play" ${selC.length ? '' : 'disabled'}>${selC.length ? 'Play ' + selC.map(E.label).join(' ') : 'Play'}</button>`;

    timer();
  }

  // ---------- turn flow ----------
  async function act(pi, mv) {
    if (busy) return;
    // where the cards start, measured before the table changes
    const from = mv.type === 'play' ? srcRects(pi, mv.ids || [mv.id]) : null;
    let ev;
    try {
      if (mv.type === 'play') ev = E.play(st, pi, mv.ids || mv.id, mv.suit);
      else if (mv.type === 'draw') ev = E.draw(st, pi);
      else ev = E.pass(st, pi);
    } catch (e) { toast(e.message); return; }
    sel = [];
    save();
    busy = true;
    const prev = handRects();
    if (!RM && ev.kind === 'play') hideTop = Math.min(ev.cards.length, 2);
    if (!RM && pi === 0 && ev.cards && ev.kind !== 'play') hideIds = ev.cards.map((c) => c.id);
    render();
    flipHand(prev);
    try {
      if (!RM && ev.kind === 'play') await flyPlay(from, ev);
      else if (!RM && ev.cards && ev.cards.length) await flyDraw(pi, ev.cards);
    } catch (e) { /* animation is decoration only */ }
    hideTop = 0; hideIds = [];
    document.querySelectorAll('.hid').forEach((el) => el.classList.remove('hid'));
    busy = false;
    if (pi !== 0 && ev && (ev.kind === 'draw' || ev.kind === 'forced')) bump(pi);
    render();
    announce(ev);
    schedule();
  }

  // ---------- motion ----------
  function rectOf(el) { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }
  function srcRects(pi, ids) {
    if (pi === 0) return ids.map((id) => { const el = document.querySelector(`#hand .card[data-id="${id}"]`); return el ? rectOf(el) : null; });
    const av = document.querySelector(`#seat${pi} .av`);
    return ids.map(() => av ? rectOf(av) : null);
  }
  function handRects() {
    const m = {};
    document.querySelectorAll('#hand .card').forEach((el) => { m[el.dataset.id] = el.getBoundingClientRect(); });
    return m;
  }
  function flipHand(prev) { // slide cards from where they were to where they are now
    if (RM) return;
    document.querySelectorAll('#hand .card').forEach((el) => {
      const p = prev[el.dataset.id];
      if (!p) return;
      const r = el.getBoundingClientRect(), dx = p.left - r.left, dy = p.top - r.top;
      if (Math.abs(dx) + Math.abs(dy) < 1) return;
      el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 300, easing: EASE });
    });
  }
  function ghost(html, to, extra) {
    const w = document.createElement('div');
    w.className = 'fly';
    w.style.cssText = `left:${to.x}px;top:${to.y}px;width:${to.w}px;height:${to.h}px;--cw:${to.w}px`;
    w.innerHTML = html;
    if (extra) w.firstElementChild.classList.add(...extra);
    document.body.appendChild(w);
    return w;
  }
  function fly(el, from, to, o) {
    const dx = (from.x + from.w / 2) - (to.x + to.w / 2), dy = (from.y + from.h / 2) - (to.y + to.h / 2);
    const s0 = o.s0 != null ? o.s0 : from.w / to.w, s1 = o.s1 != null ? o.s1 : 1;
    const a = el.animate([
      { transform: `translate(${dx}px,${dy}px) scale(${s0}) rotate(${o.r0 || 0}deg)`, opacity: o.o0 != null ? o.o0 : 1 },
      { transform: `translate(0,0) scale(${s1}) rotate(${o.r1 || 0}deg)`, opacity: o.o1 != null ? o.o1 : 1 }
    ], { duration: o.ms || 560, delay: o.delay || 0, easing: EASE, fill: 'both' });
    return a.finished.then(() => el.remove());
  }
  function flyPlay(from, ev) {
    const top = document.querySelector('#discard .top');
    if (!top) return Promise.resolve();
    const to = rectOf(top), rot = parseFloat(top.style.getPropertyValue('--rot')) || 0;
    const opp = ev.pi !== 0;
    return Promise.all(ev.cards.map((c, k) => {
      const f = from && from[k];
      if (!f) return null;
      let h = cardHTML(c, '', '');
      if (c.r === '8') h = h.slice(0, -6) + `<span class="pick" style="--pc:var(--f${ev.suit})">${SYM[ev.suit]}</span></div>`;
      const g = ghost(h, to);
      return fly(g, f, to, { s0: opp ? 0.45 : f.w / to.w, r0: opp ? -25 : -6, r1: rot, o0: opp ? 0.3 : 1, delay: k * 140, ms: opp ? 620 : 520 });
    }));
  }
  function flyDraw(pi, cards) {
    const deck = document.getElementById('deck');
    if (!deck) return Promise.resolve();
    const from = rectOf(deck);
    return Promise.all(cards.map((c, k) => {
      let to;
      if (pi === 0) { const el = document.querySelector(`#hand .card[data-id="${c.id}"]`); if (!el) return null; to = rectOf(el); }
      else { const av = document.querySelector(`#seat${pi} .av`); if (!av) return null; const r = rectOf(av); to = { x: r.x + r.w / 2 - from.w / 2, y: r.y + r.h / 2 - from.h / 2, w: from.w, h: from.h }; }
      const g = ghost('<div class="card back"><b>8</b></div>', to);
      return fly(g, from, to, pi === 0
        ? { s0: from.w / to.w, r0: 8, r1: 0, delay: k * 130, ms: 520 }
        : { s0: 1, s1: 0.35, r0: 0, r1: -12, o1: 0.2, delay: k * 130, ms: 560 });
    }));
  }

  function announce(ev) {
    if (!ev) return;
    const who = (i) => i === 0 ? 'You' : st.players[i].name;
    if (ev.effect === 'skip' && ev.skipped && ev.skipped.includes(0)) toast(`${who(ev.pi)} played a Queen: play jumps past you`);
    else if (ev.effect === 'draw2' && ev.target === 0) toast(`+${ev.n} on you: stack a 2 or draw ${ev.n}`);
    else if (ev.k > 1 && ev.pi !== 0) toast(`${who(ev.pi)} stacked ${ev.cards.map(E.label).join(' ')}`);
    else if (ev.effect === 'wild' && ev.pi !== 0) toast(`${who(ev.pi)} played an 8: ${NAME[ev.suit]}`);
    else if (ev.effect === 'reverse' && ev.pi !== 0) toast('Direction reversed');
    else if (ev.kind === 'draw' && ev.pi === 0 && !ev.playable && ev.n) toast(`Drew ${E.label(ev.cards[0])}: no match`);
  }
  function bump(i) {
    const el = document.querySelector(`.seat[data-seat="${i}"]`);
    if (el) { el.classList.add('bump'); setTimeout(() => el.classList.remove('bump'), 450); }
  }
  function schedule() {
    clearTimeout(aiT);
    if (!st || homeOn) return;
    if (st.phase !== 'play') { setTimeout(showEnd, 700); return; }
    if (st.turn !== 0) aiT = setTimeout(() => {
      if (busy) return schedule();
      if (st.phase === 'play' && st.turn !== 0) act(st.turn, E.aiMove(st, st.turn));
    }, st.drawn ? delay() * 0.5 : delay());
  }
  function timer() {
    const on = opts.timer && !homeOn && st.phase === 'play' && st.turn === 0;
    const el = $('#tm'), bar = el.firstElementChild;
    el.hidden = !on;
    if (!on) { clearTimeout(tmT); tmKey = null; return; }
    const key = st.round + '-' + st.moves;
    if (key === tmKey) return;
    tmKey = key;
    clearTimeout(tmT);
    el.classList.remove('late');
    bar.style.transition = 'none'; bar.style.width = '100%'; void bar.offsetWidth;
    bar.style.transition = `width ${TURN_SECS}s linear`; bar.style.width = '0%';
    tmT = setTimeout(() => el.classList.add('late'), (TURN_SECS - 8) * 1000);
    clearTimeout(timer.out);
    timer.out = setTimeout(() => {
      if (st.phase === 'play' && st.turn === 0 && (st.round + '-' + st.moves) === key) {
        closeSheet(); toast('Time up: played for you'); act(0, E.aiMove(st, 0));
      }
    }, TURN_SECS * 1000);
  }

  function selRank() {
    const c = sel.length && st.players[0].hand.find((x) => x.id === sel[0]);
    return c ? c.r : null;
  }
  function renderFlip() { const p = handRects(); render(); flipHand(p); }
  function choose() {
    const ids = sel.filter((id) => st.players[0].hand.some((x) => x.id === id));
    if (!ids.length) return;
    if (selRank() === '8') return suitSheet(ids);
    act(0, { type: 'play', ids });
  }

  // ---------- sheets ----------
  function openSheet(kind, html) {
    sheetKind = kind;
    $('#sheet').classList.toggle('pick4', kind === 'suit');
    $('#sheet').innerHTML = '<div class="grab"></div>' + html;
    $('#sheet').hidden = false; $('#scrim').hidden = false;
  }
  function closeSheet() { $('#sheet').hidden = true; $('#scrim').hidden = true; sheetKind = null; }

  function suitSheet(ids) {
    const rest = st.players[0].hand.filter((x) => !ids.includes(x.id));
    const best = E.bestSuit(rest) || 'S';
    const cnt = (s) => rest.filter((x) => x.s === s && x.r !== '8').length;
    openSheet('suit', `<h3>Pick a suit</h3><p class="lead">The next player must follow it. Ringed: the suit you hold most of.</p>
      <div class="orbs">${['S', 'D', 'C', 'H'].map((s) => `<button class="orb k-${s} ${s === best ? 'best' : ''}" data-act="suit" data-s="${s}" data-ids="${ids.join(',')}" aria-label="${NAME[s]}">
      <span class="o">${SYM[s]}</span><small>${cnt(s)} in hand</small></button>`).join('')}</div>
      <button class="ghost" data-act="close">Cancel</button>`);
  }

  const PTS = 'Cards left count against you: 8 = 50; A, 2 and Q = 20; K and J = 10; others face value.';
  function rowsHTML() {
    const rows = E.standings(st), single = st.mode === 'single', ko = st.mode === 'knockout';
    return '<div class="rows">' + rows.map((r, k) => {
      const p = st.players[r.i];
      const right = single ? (r.i === st.winner ? '<span class="tot">Out first</span>' : `<span class="pt">${r.cards} card${r.cards === 1 ? '' : 's'}</span><span class="tot">${r.round}</span>`)
        : ko ? (p.out && r.i !== st.ko ? '<span class="pt">knocked out</span>' : `<span class="pt">${r.i === st.winner ? 'went out' : r.cards + (r.cards === 1 ? ' card' : ' cards')}</span><span class="tot">${r.round}</span>`)
        : `<span class="pt">${r.round ? '+' + r.round : 'went out'}</span><span class="tot">${r.score}</span>`;
      return `<div class="row ${r.i === 0 ? 'me' : ''} ${k === 0 ? 'win' : ''} ${ko && r.i === st.ko ? 'ko' : ''}"><span class="pl">${k + 1}</span><span class="nm">${p.name}</span>${right}</div>`;
    }).join('') + '</div>';
  }
  function place(k) { return ['1st', '2nd', '3rd', '4th', '5th', '6th'][k]; }
  function showEnd() {
    if (!st || st.phase === 'play' || homeOn) return;
    // knocked out: the computer players finish the knockout so there is a winner
    if (st.mode === 'knockout' && st.players[0].out && st.phase !== 'gameEnd') { st.koYou = E.standings(st).findIndex((r) => r.i === 0); E.finishAuto(st); save(); render(); }
    const rows = E.standings(st), myPlace = rows.findIndex((r) => r.i === 0);
    if (!st.counted) {
      stats.rounds++; if (st.winner === 0) stats.roundWins++;
      if (st.phase === 'gameEnd') {
        const m = stats.m[st.key] || (stats.m[st.key] = { g: 0, w: 0 });
        stats.games++; m.g++;
        if (rows[0].i === 0) { stats.wins++; m.w++; }
      }
      st.counted = true; store.set('stats', stats); save();
    }
    const won = st.winner === 0, M = MODES[st.key], who = won ? 'You' : st.players[st.winner].name;
    if (st.phase === 'roundEnd') {
      const head = st.mode === 'knockout'
        ? (st.ko === 0 ? 'You\'re knocked out' : `${st.players[st.ko].name} is knocked out`)
        : `${who} went out`;
      const lead = st.mode === 'knockout'
        ? `${who} went out first. ${st.ko === 0 ? 'You' : st.players[st.ko].name} held the most points (${st.players[st.ko].roundPts}). ${E.activeN(st)} players left.`
        : st.mode === 'rounds' ? `Round ${st.round} of ${st.rounds}. ${PTS}` : `Round ${st.round}. ${PTS} The game ends when someone reaches ${st.target}.`;
      openSheet('end', `<div class="badge" style="--mc:${M.col}">${M.name}</div><h3>${head}</h3><p class="lead">${lead}</p>
        ${rowsHTML()}<button class="big-btn" data-act="next">${st.mode === 'knockout' && st.ko === 0 ? 'See who wins' : 'Next round'}</button>
        <button class="ghost" data-act="home">Main menu</button>`);
    } else {
      const champ = rows[0], me1 = champ.i === 0;
      const lead = st.mode === 'single' ? `${who} emptied their hand first. ${PTS}`
        : st.mode === 'knockout' ? (st.koYou != null ? `You were knocked out and finished ${place(st.koYou)}. ${champ.name} was the last one standing.` : `Last one standing after ${st.round} rounds.`)
        : st.mode === 'rounds' ? `After ${st.rounds} rounds, lowest total wins.`
        : `${rows[rows.length - 1].name} reached ${st.target} after ${st.round} rounds. Lowest total wins.`;
      openSheet('end', `<div class="badge" style="--mc:${M.col}">${M.name}</div>
        <div class="trophy ${me1 ? 'won' : ''}">${me1 ? ICON.trophy : `<b>${place(myPlace)}</b>`}</div>
        <h3 class="center">${me1 ? 'You win!' : champ.name + ' wins'}</h3><p class="lead center">${lead}</p>
        ${rowsHTML()}<button class="big-btn" data-act="start" data-m="${st.key}">Play again</button>
        <button class="ghost" data-act="home">Main menu</button>`);
    }
  }

  // ---------- menus ----------
  const seg = (key, vals, labels) => `<div class="seg">${vals.map((v, i) =>
    `<button class="${opts[key] === v ? 'on' : ''}" data-act="opt" data-k="${key}" data-v="${v}">${labels[i]}</button>`).join('')}</div>`;
  function settingsHTML() {
    return `<div class="set"><span>Turn timer (30 s)</span>${seg('timer', [true, false], ['On', 'Off'])}</div>
      <div class="set"><span>Opponent speed</span>${seg('speed', [0, 1, 2], ['Calm', 'Normal', 'Fast'])}</div>
      <div class="set"><span>Championship ends at</span>${seg('target', [100, 200, 300], ['100', '200', '300'])}</div>`;
  }
  function rulesHTML() {
    return `<ul class="rules">
        <li><span class="mini">6♣</span>Play a card that matches the top card's suit or number. First to empty their hand wins the round.</li>
        <li><span class="mini">8</span>8s are wild: play one any time and pick the next suit.</li>
        <li><span class="mini">7 7</span>Stack cards of the same number in one go, any suit. The first must match; the last one sets the suit.</li>
        <li><span class="mini">+2</span>A 2 makes the next player pick up 2, unless they stack a 2 of their own (it adds up: 2, 4, 6…).</li>
        <li><span class="mini">Q</span>A Queen moves play to the player opposite (in a duel, you go again).</li>
        <li><span class="mini">A</span>An Ace reverses the direction of play. Two together cancel out.</li>
        <li><span class="mini">↓</span>Can't go? Draw one. If it matches you may play it, or pass.</li>
        <li><span class="mini">Σ</span>${PTS}</li>
      </ul>`;
  }
  function menu() { // in-game menu
    const M = MODES[st.key];
    openSheet('menu', `<div class="badge" style="--mc:${M.col}">${M.name}</div><h3>Paused</h3>
      <p class="lead">${M.desc}</p>
      <button class="big-btn" data-act="close">Resume</button>
      <button class="ghost" data-act="restart">Restart ${M.name}</button>
      <button class="ghost" data-act="home">Main menu</button>
      <h3 class="sub">Settings</h3>${settingsHTML()}
      <h3 class="sub">How to play</h3>${rulesHTML()}`);
  }
  function settingsSheet() { openSheet('settings', `<h3>Settings</h3>${settingsHTML()}<button class="big-btn" data-act="close" style="margin-top:20px">Done</button>`); }
  function rulesSheet() { openSheet('rules', `<h3>How to play</h3>${rulesHTML()}<button class="big-btn" data-act="close">Got it</button>`); }

  // ---------- home ----------
  function homeHTML() {
    const fan = [{ r: '8', s: 'S', id: 'h8' }, { r: '2', s: 'D', id: 'h2' }, { r: 'Q', s: 'C', id: 'hq' }, { r: 'A', s: 'H', id: 'ha' }]
      .map((c, k) => cardHTML(c, 'hf', `--i:${k}`)).join('');
    const tot = stats.games, pct = tot ? Math.round(stats.wins / tot * 100) + '%' : '–';
    let cont = '';
    if (live()) {
      const M = MODES[st.key], me = st.players[0];
      const info = st.mode === 'single' ? `${me.hand.length} cards in hand` : st.mode === 'knockout' ? `Round ${st.round} · ${E.activeN(st)} left`
        : `Round ${st.round} · you ${me.score} pts`;
      cont = `<button class="cont" data-act="continue" style="--mc:${M.col}"><span class="ci">${ICON[M.icon]}</span>
        <span class="ct"><b>Continue</b><small>${M.name} · ${info}</small></span><span class="go">▶</span></button>`;
    }
    const modes = ORDER.map((k) => {
      const M = MODES[k], m = stats.m[k];
      return `<button class="mode" data-act="start" data-m="${k}" style="--mc:${M.col}">
        <span class="mi">${ICON[M.icon]}</span>
        <span class="mt"><b>${M.name}</b><small>${M.desc}</small><span class="mm"><i>${M.dur}</i><i>${M.who}</i>${m && m.g ? `<i>${m.w}/${m.g} won</i>` : ''}</span></span>
        <span class="chev">›</span></button>`;
    }).join('');
    return `<div class="hwrap">
      <header class="htop"><span class="logo">${ICON.eight}</span><b>BG27 Eights</b>
        <button class="ib" data-act="settings" aria-label="Settings"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></svg></button></header>
      <section class="hero"><div class="hfan">${fan}</div><h1>Crazy Eights,<br>your house rules.</h1></section>
      ${cont}
      <h2>Choose a game</h2>
      <div class="modes">${modes}</div>
      <div class="stats"><div><b>${tot}</b><small>Games</small></div><div><b>${stats.wins}</b><small>Wins</small></div><div><b>${pct}</b><small>Win rate</small></div></div>
      <button class="ghost" data-act="rules">How to play</button>
    </div>`;
  }
  function showHome() {
    homeOn = true; clearTimeout(aiT); closeSheet();
    const h = $('#home'); h.innerHTML = homeHTML(); h.hidden = false; h.scrollTop = 0;
    $('#app').hidden = true; timer();
  }
  function startGame(key) { st = key ? fresh(key) : st; sel = []; save(); enterGame(); }
  function enterGame() {
    homeOn = false; closeSheet();
    $('#home').hidden = true; $('#app').hidden = false; tmKey = null;
    render();
    if (st.phase !== 'play') showEnd(); else schedule();
  }

  let toastHide = null;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg; el.hidden = false;
    clearTimeout(toastHide); toastHide = setTimeout(() => { el.hidden = true; }, 1800);
  }

  // ---------- input ----------
  document.addEventListener('click', (e) => {
    const cardEl = e.target.closest('#hand .card');
    if (cardEl) {
      const id = cardEl.dataset.id;
      if (busy || !(st.phase === 'play' && st.turn === 0)) return;
      const c = st.players[0].hand.find((x) => x.id === id);
      const i = sel.indexOf(id);
      if (i >= 0) { if (sel.length === 1) choose(); else { sel.splice(i, 1); renderFlip(); } return; }
      if (sel.length && c && c.r === selRank()) { sel.push(id); renderFlip(); return; }
      if (!E.playable(st, 0).some((x) => x.id === id)) {
        cardEl.classList.remove('no'); void cardEl.offsetWidth; cardEl.classList.add('no'); return;
      }
      sel = [id]; renderFlip();
      return;
    }
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    if (busy && ['draw', 'pass', 'play', 'hint', 'suit'].includes(b.dataset.act)) return;
    switch (b.dataset.act) {
      case 'draw': if (st.turn === 0) act(0, { type: 'draw' }); break;
      case 'pass': act(0, { type: 'pass' }); break;
      case 'play': if (sel.length) choose(); break;
      case 'hint': {
        const mv = E.aiMove(st, 0);
        if (mv.type === 'play') { sel = mv.ids.slice(); renderFlip(); toast('Suggested: ' + sel.map((id) => E.label(st.players[0].hand.find((c) => c.id === id))).join(' ')); }
        break;
      }
      case 'suit': closeSheet(); act(0, { type: 'play', ids: b.dataset.ids.split(','), suit: b.dataset.s }); break;
      case 'next':
        closeSheet();
        if (st.mode === 'knockout' && st.players[0].out) { showEnd(); break; }
        E.nextRound(st); save(); render(); schedule(); break;
      case 'start': startGame(b.dataset.m); break;
      case 'continue': enterGame(); break;
      case 'restart': startGame(st.key); break;
      case 'home': showHome(); break;
      case 'menu': menu(); break;
      case 'settings': settingsSheet(); break;
      case 'rules': rulesSheet(); break;
      case 'opt': {
        let v = b.dataset.v; v = v === 'true' ? true : v === 'false' ? false : +v;
        opts[b.dataset.k] = v; store.set('set', opts);
        b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
        if (!homeOn && st) { tmKey = null; render(); }
        break;
      }
      case 'close': case 'scrim':
        if (sheetKind === 'end') break; // the round result needs a button
        closeSheet(); break;
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sheetKind && sheetKind !== 'end') closeSheet();
    if (!sheetKind && !homeOn && st && st.turn === 0 && st.phase === 'play') {
      if (e.key === 'd') act(0, st.drawn ? { type: 'pass' } : { type: 'draw' });
      if (e.key === 'Enter' && sel.length) choose();
    }
  });
  let rz = null;
  window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (st && !homeOn) render(); }, 80); });

  showHome();
  if (location.search.includes('debug')) window.BG27 = { get st() { return st; }, E, act, render, startGame, showHome };
}
