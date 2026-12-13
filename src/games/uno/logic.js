import { mod, shuffleArray } from '../../lib/utils.js';

/* ---------- UNO · Logik (rein funktional, ohne React) ----------
   gameState = {
     rules: { stack2 },            gewählte Regeln
     draw, discard,                Kartenstapel als Listen von Karten-IDs (oben = letztes Element)
     hands: { [spielerId]: [id] }, Handkarten
     color,                        aktuell gültige Farbe (nach Farbwahl die gewünschte)
     dir,                          1 oder -1: Richtung in der Sitzreihenfolge
     pending,                      aufgelaufene Strafkarten (nur mit Stapel-Regel)
     drawnId,                      in diesem Zug gezogene Karte, sonst null
     unoCalled,                    UNO! wurde in diesem Zug gedrückt
     winner, notes, moves          Gewinner-ID, Ereignisse des letzten Zugs, Zugzähler
   }
   Alle Funktionen liefern einen neuen Zustand und lassen den alten unverändert. */

const UNO_COLORS = ['red', 'yellow', 'green', 'blue'];

const UNO_META = {
  red:    { name: 'Rot',  bg: '#E63946', deep: '#B3121F', on: '#FFFFFF' },
  yellow: { name: 'Gelb', bg: '#FFC93C', deep: '#8F5A00', on: '#2B1D00' },
  green:  { name: 'Grün', bg: '#2FB44F', deep: '#18732F', on: '#FFFFFF' },
  blue:   { name: 'Blau', bg: '#2F7BEA', deep: '#1650B8', on: '#FFFFFF' },
  wild:   { name: 'Farbwahl', bg: '#171B33', deep: '#171B33', on: '#FFFFFF' },
};

/* 108 Karten: je Farbe 0 einmal, 1–9 doppelt, je 2x Aussetzen, Richtungswechsel, +2; dazu 4x Farbwahl, 4x +4. */
const UNO_DECK = (() => {
  const cards = [];
  const add = (color, value) => cards.push({ id: cards.length, color, value });
  UNO_COLORS.forEach((color) => {
    add(color, '0');
    for (let n = 1; n <= 9; n++) { add(color, String(n)); add(color, String(n)); }
    ['skip', 'reverse', 'draw2'].forEach((value) => { add(color, value); add(color, value); });
  });
  for (let i = 0; i < 4; i++) add('wild', 'wild');
  for (let i = 0; i < 4; i++) add('wild', 'wild4');
  return cards;
})();

const UNO_VALUE_ORDER = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2', 'wild', 'wild4'];

const UNO_VALUE_LABEL = { skip: 'Aussetzen', reverse: 'Richtungswechsel', draw2: '+2', wild: 'Farbwahl', wild4: '+4 Farbwahl' };

function unoCardName(card) {
  const label = UNO_VALUE_LABEL[card.value] || card.value;
  return card.color === 'wild' ? label : UNO_META[card.color].name + ' ' + label;
}

function unoCardPoints(card) {
  if (card.color === 'wild') return 50;
  if (card.value === 'skip' || card.value === 'reverse' || card.value === 'draw2') return 20;
  return Number(card.value);
}

function unoSortHand(ids) {
  const colorRank = (c) => (c === 'wild' ? 4 : UNO_COLORS.indexOf(c));
  return ids.slice().sort((a, b) => {
    const ca = UNO_DECK[a];
    const cb = UNO_DECK[b];
    return colorRank(ca.color) - colorRank(cb.color)
      || UNO_VALUE_ORDER.indexOf(ca.value) - UNO_VALUE_ORDER.indexOf(cb.value)
      || a - b;
  });
}

function unoCreateState(players, rules) {
  const deck = shuffleArray(UNO_DECK.map((c) => c.id));
  const hands = {};
  players.forEach((p) => { hands[p.id] = []; });
  for (let i = 0; i < 7; i++) players.forEach((p) => hands[p.id].push(deck.pop()));
  /* Die Startkarte ist immer eine Zahlenkarte, alles andere wandert unter den Stapel. */
  let start = deck.pop();
  while (UNO_DECK[start].color === 'wild' || !/^[0-9]$/.test(UNO_DECK[start].value)) {
    deck.unshift(start);
    start = deck.pop();
  }
  return {
    rules: { stack2: !!(rules && rules.stack2) },
    draw: deck,
    discard: [start],
    hands,
    color: UNO_DECK[start].color,
    dir: 1,
    pending: 0,
    drawnId: null,
    unoCalled: false,
    winner: null,
    notes: [],
    moves: 0,
  };
}

/* Zieht bis zu count Karten. Ist der Nachziehstapel leer, wird der Ablagestapel
   (bis auf die oberste Karte) neu gemischt. */
function unoDrawCards(state, count) {
  let draw = state.draw.slice();
  let discard = state.discard.slice();
  const drawn = [];
  for (let i = 0; i < count; i++) {
    if (draw.length === 0) {
      if (discard.length <= 1) break;
      const top = discard[discard.length - 1];
      draw = shuffleArray(discard.slice(0, -1));
      discard = [top];
    }
    drawn.push(draw.pop());
  }
  return { draw, discard, drawn };
}

function unoGive(state, playerId, count) {
  const { draw, discard, drawn } = unoDrawCards(state, count);
  return {
    state: { ...state, draw, discard, hands: { ...state.hands, [playerId]: state.hands[playerId].concat(drawn) } },
    count: drawn.length,
  };
}

const unoTopId = (state) => state.discard[state.discard.length - 1];

/* Passt die Karte regelkonform auf die Ablage (ohne die Einschränkung nach dem Ziehen)? */
function unoMatches(state, id) {
  const card = UNO_DECK[id];
  if (state.pending > 0) return card.value === 'draw2';
  if (card.color === 'wild') return true;
  if (card.color === state.color) return true;
  return card.value === UNO_DECK[unoTopId(state)].value;
}

function unoPlayable(state, id) {
  if (state.winner) return false;
  if (state.drawnId !== null && id !== state.drawnId) return false;
  return unoMatches(state, id);
}

function unoWhyNot(state, id) {
  if (state.drawnId !== null && id !== state.drawnId) return 'Nach dem Ziehen darfst du nur die gezogene Karte legen.';
  if (state.pending > 0) return 'Hier hilft nur eine +2. Sonst ziehst du ' + state.pending + ' Karten.';
  const top = UNO_DECK[unoTopId(state)];
  return unoCardName(UNO_DECK[id]) + ' passt nicht auf ' + UNO_META[state.color].name + (top.color === 'wild' ? '' : ' ' + (UNO_VALUE_LABEL[top.value] || top.value)) + '.';
}

/* Legt eine Karte. Liefert { state, nextIndex, endTurn } oder null, wenn der Zug nicht erlaubt ist. */
function unoPlay(state, players, idx, cardId, chosenColor) {
  const n = players.length;
  const me = players[idx];
  const hand = state.hands[me.id];
  if (state.winner || !hand.includes(cardId) || !unoPlayable(state, cardId)) return null;
  const card = UNO_DECK[cardId];
  if (card.color === 'wild' && UNO_COLORS.indexOf(chosenColor) < 0) return null;

  const notes = [me.name + ' legt ' + unoCardName(card) + (card.color === 'wild' ? ' und wählt ' + UNO_META[chosenColor].name : '') + '.'];
  let next = {
    ...state,
    hands: { ...state.hands, [me.id]: hand.filter((id) => id !== cardId) },
    discard: state.discard.concat(cardId),
    color: card.color === 'wild' ? chosenColor : card.color,
    drawnId: null,
    unoCalled: false,
    moves: state.moves + 1,
  };

  if (next.hands[me.id].length === 0) {
    return { state: { ...next, winner: me.id, pending: 0, notes }, nextIndex: idx, endTurn: false };
  }

  /* UNO! vergessen: vorletzte Karte gelegt, ohne den Button gedrückt zu haben. */
  if (hand.length === 2 && !state.unoCalled) {
    const g = unoGive(next, me.id, 2);
    next = g.state;
    notes.push(me.name + ' hat UNO vergessen und zieht ' + g.count + ' Strafkarten.');
  }

  const dir = state.dir;
  const victim = players[mod(idx + dir, n)];
  let nextDir = dir;
  let step = 1;
  let pending = state.pending;

  if (card.value === 'skip') {
    step = 2;
    notes.push(victim.name + ' setzt aus.');
  } else if (card.value === 'reverse') {
    nextDir = -dir;
    if (n === 2) {
      step = 2;
      notes.push('Richtungswechsel wirkt wie Aussetzen: ' + victim.name + ' setzt aus.');
    } else {
      notes.push('Richtungswechsel.');
    }
  } else if (card.value === 'draw2') {
    if (state.rules.stack2) {
      pending += 2;
      notes.push(victim.name + ' muss ' + pending + ' Karten ziehen oder mit +2 kontern.');
    } else {
      const g = unoGive(next, victim.id, 2);
      next = g.state;
      step = 2;
      notes.push(victim.name + ' zieht ' + g.count + ' Karten und setzt aus.');
    }
  } else if (card.value === 'wild4') {
    const g = unoGive(next, victim.id, 4);
    next = g.state;
    step = 2;
    notes.push(victim.name + ' zieht ' + g.count + ' Karten und setzt aus.');
  }

  return { state: { ...next, dir: nextDir, pending, notes }, nextIndex: mod(idx + nextDir * step, n), endTurn: true };
}

/* Ziehen. Mit offener Strafe zieht man alles und setzt aus, sonst eine Karte, die man legen oder passen darf. */
function unoDraw(state, players, idx) {
  if (state.winner || state.drawnId !== null) return null;
  const n = players.length;
  const me = players[idx];
  const nextSeat = mod(idx + state.dir, n);

  if (state.pending > 0) {
    const g = unoGive(state, me.id, state.pending);
    return {
      state: { ...g.state, pending: 0, unoCalled: false, moves: state.moves + 1, notes: [me.name + ' zieht ' + g.count + ' Strafkarten und setzt aus.'] },
      nextIndex: nextSeat,
      endTurn: true,
    };
  }

  const { draw, discard, drawn } = unoDrawCards(state, 1);
  if (drawn.length === 0) {
    return {
      state: { ...state, unoCalled: false, moves: state.moves + 1, notes: [me.name + ' findet keine Karte zum Ziehen und passt.'] },
      nextIndex: nextSeat,
      endTurn: true,
    };
  }
  return {
    state: { ...state, draw, discard, hands: { ...state.hands, [me.id]: state.hands[me.id].concat(drawn[0]) }, drawnId: drawn[0], unoCalled: false },
    endTurn: false,
  };
}

function unoPass(state, players, idx) {
  if (state.winner || state.drawnId === null) return null;
  return {
    state: { ...state, drawnId: null, unoCalled: false, moves: state.moves + 1, notes: [players[idx].name + ' zieht eine Karte und passt.'] },
    nextIndex: mod(idx + state.dir, players.length),
    endTurn: true,
  };
}

/* UNO! gilt nur, wenn nach dem Legen genau eine Karte übrig bleibt, also bei zwei Handkarten. */
function unoCallUno(state, player) {
  return state.hands[player.id].length === 2 && !state.winner ? { ...state, unoCalled: true } : null;
}

function unoHandPoints(state, playerId) {
  return state.hands[playerId].reduce((sum, id) => sum + unoCardPoints(UNO_DECK[id]), 0);
}

function unoRoundPoints(state) {
  return Object.keys(state.hands).reduce((sum, pid) => (pid === state.winner ? sum : sum + unoHandPoints(state, pid)), 0);
}

export { UNO_COLORS, UNO_META, UNO_DECK, UNO_VALUE_ORDER, UNO_VALUE_LABEL, unoCardName, unoCardPoints, unoSortHand, unoCreateState, unoDrawCards, unoGive, unoTopId, unoMatches, unoPlayable, unoWhyNot, unoPlay, unoDraw, unoPass, unoCallUno, unoHandPoints, unoRoundPoints };
