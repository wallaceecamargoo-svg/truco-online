// Truco paulista, 1 contra 1. Pure rules: no I/O, randomness comes in as `rand`.
export const RANKS = ["4", "5", "6", "7", "Q", "J", "K", "A", "2", "3"] as const;
export const SUITS = ["ouros", "espadas", "copas", "paus"] as const;
export type Rank = (typeof RANKS)[number];
export type Suit = (typeof SUITS)[number];
export interface Card {
  rank: Rank;
  suit: Suit;
}
export type Seat = 0 | 1;
export type RoundResult = Seat | "tie";
export type Pending = { kind: "truco"; by: Seat; value: number } | { kind: "onze"; seat: Seat };

export interface GameState {
  score: [number, number];
  dealer: Seat;
  hands: [Card[], Card[]];
  vira: Card;
  table: [Card | null, Card | null];
  rounds: RoundResult[];
  leader: Seat;
  turn: Seat;
  value: number;
  raiser: Seat | null;
  pending: Pending | null;
  lastRound: { cards: [Card, Card]; result: RoundResult } | null;
  lastHand: { winner: Seat | "none"; points: number } | null;
  winner: Seat | null;
}

export type Action =
  | { type: "play"; index: number }
  | { type: "truco" }
  | { type: "accept" }
  | { type: "run" }
  | { type: "raise" }
  | { type: "onze_play" }
  | { type: "onze_run" };

export const WIN_SCORE = 12;
export const other = (s: Seat): Seat => (s === 0 ? 1 : 0);

export function manilhaRank(vira: Card): Rank {
  return RANKS[(RANKS.indexOf(vira.rank) + 1) % RANKS.length] ?? "4";
}

export function strength(card: Card, vira: Card): number {
  if (card.rank === manilhaRank(vira)) return 100 + SUITS.indexOf(card.suit);
  return RANKS.indexOf(card.rank);
}

/** Who wins a vaza: seat 0's card against seat 1's. */
export function roundResult(c0: Card, c1: Card, vira: Card): RoundResult {
  const a = strength(c0, vira);
  const b = strength(c1, vira);
  return a === b ? "tie" : a > b ? 0 : 1;
}

/** null while the hand is still undecided; "none" when all three vazas tie. */
export function handWinner(rounds: RoundResult[]): Seat | "none" | null {
  const [r1, r2, r3] = rounds;
  if (r1 === undefined || r2 === undefined) return null;
  if (r1 === "tie") {
    if (r2 !== "tie") return r2;
    if (r3 === undefined) return null;
    return r3 === "tie" ? "none" : r3;
  }
  if (r2 === r1 || r2 === "tie") return r1;
  if (r3 === undefined) return null;
  return r3 === "tie" ? r1 : r3;
}

export function nextValue(v: number): number | null {
  if (v === 1) return 3;
  if (v >= 12) return null;
  return v + 3;
}

function deal(s: GameState, rand: () => number): void {
  const deck: Card[] = [];
  for (const suit of SUITS) for (const rank of RANKS) deck.push({ rank, suit });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const a = deck[i];
    const b = deck[j];
    if (a && b) {
      deck[i] = b;
      deck[j] = a;
    }
  }
  s.hands = [deck.slice(0, 3), deck.slice(3, 6)];
  s.vira = deck[6] ?? { rank: "4", suit: "ouros" };
  s.table = [null, null];
  s.rounds = [];
  s.leader = other(s.dealer);
  s.turn = s.leader;
  s.value = 1;
  s.raiser = null;
  s.pending = null;
  const at11: [boolean, boolean] = [s.score[0] === 11, s.score[1] === 11];
  // Mão de onze: quem tem 11 decide se joga (vale 3) ou corre (adversário leva 1).
  if (at11[0] !== at11[1]) s.pending = { kind: "onze", seat: at11[0] ? 0 : 1 };
}

export function newGame(rand: () => number): GameState {
  const s: GameState = {
    score: [0, 0],
    dealer: rand() < 0.5 ? 0 : 1,
    hands: [[], []],
    vira: { rank: "4", suit: "ouros" },
    table: [null, null],
    rounds: [],
    leader: 0,
    turn: 0,
    value: 1,
    raiser: null,
    pending: null,
    lastRound: null,
    lastHand: null,
    winner: null,
  };
  deal(s, rand);
  return s;
}

function endHand(s: GameState, winner: Seat | "none", points: number, rand: () => number): void {
  s.lastHand = { winner, points };
  if (winner !== "none") {
    s.score[winner] = Math.min(WIN_SCORE, s.score[winner] + points);
    if (s.score[winner] >= WIN_SCORE) {
      s.winner = winner;
      s.pending = null;
      s.table = [null, null];
      return;
    }
  }
  s.dealer = other(s.dealer);
  deal(s, rand);
}

export function canCallTruco(s: GameState, seat: Seat): boolean {
  return (
    s.winner === null &&
    s.pending === null &&
    s.turn === seat &&
    s.raiser !== seat &&
    nextValue(s.value) !== null &&
    s.score[0] !== 11 &&
    s.score[1] !== 11
  );
}

/** Returns the next state; throws Error with a player-facing message on an invalid move. */
export function applyAction(
  state: GameState,
  seat: Seat,
  action: Action,
  rand: () => number,
): GameState {
  const s = structuredClone(state);
  if (s.winner !== null) throw new Error("A partida já acabou.");
  const p = s.pending;

  switch (action.type) {
    case "play": {
      if (p) throw new Error("Responda ao pedido antes de jogar.");
      if (s.turn !== seat) throw new Error("Não é a sua vez.");
      const card = s.hands[seat][action.index];
      if (!card) throw new Error("Carta inválida.");
      s.hands[seat].splice(action.index, 1);
      s.table[seat] = card;
      const c0 = s.table[0];
      const c1 = s.table[1];
      if (!c0 || !c1) {
        s.turn = other(seat);
        return s;
      }
      const result = roundResult(c0, c1, s.vira);
      s.rounds.push(result);
      s.lastRound = { cards: [c0, c1], result };
      s.table = [null, null];
      const hw = handWinner(s.rounds);
      if (hw !== null) {
        endHand(s, hw, s.value, rand);
      } else {
        if (result !== "tie") s.leader = result;
        s.turn = s.leader;
      }
      return s;
    }
    case "truco": {
      if (!canCallTruco(s, seat)) throw new Error("Você não pode pedir agora.");
      s.pending = { kind: "truco", by: seat, value: nextValue(s.value) ?? 12 };
      return s;
    }
    case "accept": {
      if (p?.kind !== "truco" || p.by === seat) throw new Error("Nada para aceitar.");
      s.value = p.value;
      s.raiser = p.by;
      s.pending = null;
      return s;
    }
    case "run": {
      if (p?.kind !== "truco" || p.by === seat) throw new Error("Nada para correr.");
      s.lastRound = null;
      endHand(s, p.by, s.value, rand);
      return s;
    }
    case "raise": {
      if (p?.kind !== "truco" || p.by === seat) throw new Error("Nada para aumentar.");
      const next = nextValue(p.value);
      if (next === null) throw new Error("Já está valendo doze.");
      s.value = p.value;
      s.pending = { kind: "truco", by: seat, value: next };
      return s;
    }
    case "onze_play": {
      if (p?.kind !== "onze" || p.seat !== seat) throw new Error("Jogada inválida.");
      s.value = 3;
      s.pending = null;
      return s;
    }
    case "onze_run": {
      if (p?.kind !== "onze" || p.seat !== seat) throw new Error("Jogada inválida.");
      s.lastRound = null;
      endHand(s, other(seat), 1, rand);
      return s;
    }
  }
}

export interface GameView {
  score: [number, number];
  myHand: Card[];
  oppCount: number;
  vira: Card;
  manilha: Rank;
  table: [Card | null, Card | null];
  rounds: RoundResult[];
  turn: Seat;
  value: number;
  pending: Pending | null;
  lastRound: GameState["lastRound"];
  lastHand: GameState["lastHand"];
  winner: Seat | null;
  canTruco: boolean;
  nextValue: number | null;
}

/** What one seat may see: never the opponent's cards. */
export function viewFor(s: GameState, seat: Seat): GameView {
  return {
    score: s.score,
    myHand: s.hands[seat],
    oppCount: s.hands[other(seat)].length,
    vira: s.vira,
    manilha: manilhaRank(s.vira),
    table: s.table,
    rounds: s.rounds,
    turn: s.turn,
    value: s.value,
    pending: s.pending,
    lastRound: s.lastRound,
    lastHand: s.lastHand,
    winner: s.winner,
    canTruco: canCallTruco(s, seat),
    nextValue: nextValue(s.pending?.kind === "truco" ? s.pending.value : s.value),
  };
}
