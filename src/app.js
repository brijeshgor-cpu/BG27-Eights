/* BG27 Eights: table, controls and turn flow. */
{
  const E = window.Eights;
  const $ = (s) => document.querySelector(s);
  const SYM = E.SYM, NAME = E.NAME;
  const KEYS = ['me', 'fox', 'owl', 'panda'];
  const SEAT = [['0px', '260px'], ['-170px', '0px'], ['0px', '-200px'], ['170px', '0px']];
  const TURN_SECS = 30;
  const TAG = { '2': '+2', Q: 'JUMP', A: 'REV', '8': 'WILD' };

  const store = {
    get(k, d) { try { const v = localStorage.getItem('bg27e:' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('bg27e:' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  };
  let opts = Object.assign({ target: 200, timer: true, speed: 1 }, store.get('set', {}));
  let stats = Object.assign({ games: 0, wins: 0, rounds: 0, roundWins: 0 }, store.get('stats', {}));
  let st = store.get('game', null);
  if (!st || st.v !== E.VERSION || !st.players || st.phase === 'gameEnd') st = fresh();

  let sel = [], hideTop = 0, hideIds = [], busy = false, ptrA = 180, aiT = null, tmT = null, tmKey = null, toastT = null, sheetKind = null;

  function fresh() {
    return E.newGame({ names: ['You', 'Fox', 'Owl', 'Panda'], target: opts.target, seed: (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0 });
  }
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
    $('#round').innerHTML = `Round <b>${st.round}</b> · ends at ${st.target}`;
    $('#myScore').textContent = me.score;
    const app = $('#app');
    app.classList.toggle('t-me', myTurn);
    app.classList.toggle('t-opp', st.phase === 'play' && st.turn !== 0);
    const ptr = $('#ptr');
    ptr.hidden = st.phase !== 'play';
    if (st.phase === 'play') { // shortest swing to the player whose turn it is
      const want = [180, 270, 0, 90][st.turn];
      let d = ((want - ptrA) % 360 + 540) % 360 - 180;
      ptrA += d; ptr.style.rotate = ptrA + 'deg';
    }

    const nxt = st.phase === 'play' ? E.nextIdx(st, 1) : -1;
    [1, 2, 3].forEach((i) => {
      const p = st.players[i], act = st.phase === 'play' && st.turn === i, el = $('#seat' + i);
      el.className = `seat ${['', 'left', 'top', 'right'][i]} ${KEYS[i]} ${act ? 'act' : ''}`;
      el.dataset.seat = i;
      const minis = '<div class="minis">' + '<i></i>'.repeat(Math.min(p.hand.length, 7)) + '</div>';
      const who = `<span class="nm">${p.name}</span>${act ? '<small class="on">Playing…</small>' : `<small>${p.last || p.score + ' pts'}</small>`}`;
      el.innerHTML = (i === nxt && !act ? '<span class="nx">NEXT</span>' : '') +
        `<div class="av">${p.name[0]}<span class="n ${p.hand.length <= 2 ? 'low' : ''}">${p.hand.length}</span></div>` +
        (i === 2 ? `<div class="who">${who}</div>${minis}` : who + minis);
    });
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
    if (st.phase !== 'play') { T = st.winner === 0 ? 'You went out' : `${st.players[st.winner].name} went out`; S = 'Round over'; }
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
    if (st.phase !== 'play') { setTimeout(showEnd, 700); return; }
    if (st.turn !== 0) aiT = setTimeout(() => {
      if (busy) return schedule();
      if (st.phase === 'play' && st.turn !== 0) act(st.turn, E.aiMove(st, st.turn));
    }, st.drawn ? delay() * 0.5 : delay());
  }
  function timer() {
    const on = opts.timer && st.phase === 'play' && st.turn === 0;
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

  function rowsHTML(showRound) {
    const s = E.standings(st);
    return '<div class="rows">' + s.map((r, k) =>
      `<div class="row ${r.i === 0 ? 'me' : ''} ${k === 0 ? 'win' : ''}"><span class="pl">${k + 1}</span><span class="nm">${r.name}</span>` +
      (showRound ? `<span class="pt">${r.round ? '+' + r.round : 'out'}</span>` : '') + `<span class="tot">${r.score}</span></div>`).join('') + '</div>';
  }
  function showEnd() {
    if (st.phase === 'play') return;
    if (!st.counted) {
      stats.rounds++; if (st.winner === 0) stats.roundWins++;
      if (st.phase === 'gameEnd') { stats.games++; if (E.standings(st)[0].i === 0) stats.wins++; }
      st.counted = true; store.set('stats', stats); save();
    }
    const won = st.winner === 0;
    if (st.phase === 'roundEnd') {
      openSheet('end', `<h3>${won ? 'You went out' : st.players[st.winner].name + ' went out'}</h3>
        <p class="lead">Round ${st.round}. Cards left count against you: 8 = 50, A, 2 and Q = 20, K and J = 10, others face value. The game ends when someone reaches ${st.target}; lowest total wins.</p>
        ${rowsHTML(true)}<button class="big-btn" data-act="next">Next round</button>`);
    } else {
      const s = E.standings(st), champ = s[0];
      openSheet('end', `<h3>${champ.i === 0 ? 'You win BG27 Eights' : champ.name + ' wins'}</h3>
        <p class="lead">${E.standings(st).slice(-1)[0].name} reached ${st.target} after ${st.round} rounds. Lowest total wins.</p>
        ${rowsHTML(true)}<button class="big-btn" data-act="new">Play again</button>`);
    }
  }

  function menu() {
    const seg = (key, vals, labels) => `<div class="seg">${vals.map((v, i) =>
      `<button class="${opts[key] === v ? 'on' : ''}" data-act="opt" data-k="${key}" data-v="${v}">${labels[i]}</button>`).join('')}</div>`;
    const pct = stats.games ? Math.round(stats.wins / stats.games * 100) + '%' : '–';
    openSheet('menu', `<h3>BG27 Eights</h3>
      <div class="stats"><div><b>${stats.games}</b><small>Games</small></div><div><b>${stats.wins}</b><small>Wins</small></div><div><b>${pct}</b><small>Win rate</small></div></div>
      <div class="set"><span>Game ends at</span>${seg('target', [100, 200, 300], ['100', '200', '300'])}</div>
      <div class="set"><span>Turn timer (30 s)</span>${seg('timer', [true, false], ['On', 'Off'])}</div>
      <div class="set"><span>Opponent speed</span>${seg('speed', [0, 1, 2], ['Calm', 'Normal', 'Fast'])}</div>
      <h3 style="font-size:18px;margin-top:22px">How to play</h3>
      <ul class="rules">
        <li><span class="mini">6♣</span>Play a card that matches the top card's suit or number. First to empty their hand wins the round.</li>
        <li><span class="mini">8</span>8s are wild: play one any time and pick the next suit.</li>
        <li><span class="mini">7 7</span>Stack cards of the same number in one go, any suit. The first must match; the last one sets the suit.</li>
        <li><span class="mini">+2</span>A 2 makes the next player pick up 2, unless they stack a 2 of their own (it adds up).</li>
        <li><span class="mini">Q</span>A Queen moves play to the player opposite.</li>
        <li><span class="mini">A</span>An Ace reverses the direction of play.</li>
        <li><span class="mini">↓</span>Can't go? Draw one. If it matches you may play it, or pass.</li>
        <li><span class="mini">Σ</span>Cards left in hand count against you: 8 = 50, A, 2 and Q = 20, K and J = 10, others face value. The game ends when someone reaches the target (200); lowest total wins.</li>
      </ul>
      <button class="big-btn" data-act="new">New game</button><button class="ghost" data-act="close">Back to game</button>
      <p class="lead" style="margin-top:14px">The end score applies from the next new game.</p>`);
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
      case 'next': closeSheet(); E.nextRound(st); save(); render(); schedule(); break;
      case 'new': closeSheet(); st = fresh(); sel = []; save(); render(); schedule(); break;
      case 'menu': menu(); break;
      case 'opt': {
        let v = b.dataset.v; v = v === 'true' ? true : v === 'false' ? false : +v;
        opts[b.dataset.k] = v; store.set('set', opts); menu(); tmKey = null; render(); break;
      }
      case 'close': case 'scrim':
        if (sheetKind === 'end') break; // the round result needs a button
        closeSheet(); break;
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sheetKind && sheetKind !== 'end') closeSheet();
    if (!sheetKind && st.turn === 0 && st.phase === 'play') {
      if (e.key === 'd') act(0, st.drawn ? { type: 'pass' } : { type: 'draw' });
      if (e.key === 'Enter' && sel.length) choose();
    }
  });
  let rz = null;
  window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(render, 80); });

  render();
  if (st.phase !== 'play') showEnd(); else schedule();
  if (location.search.includes('debug')) window.BG27 = { get st() { return st; }, E, act, render };
}
