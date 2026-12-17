import { describe, expect, it } from "vitest";

import {
  applyAction,
  handWinner,
  newGame,
  roundResult,
  viewFor,
  type Card,
  type GameState,
} from "@/lib/truco/engine";

const c = (rank: Card["rank"], suit: Card["suit"]): Card => ({ rank, suit });
const rand = () => 0.3;

function game(over: Partial<GameState> = {}): GameState {
  return {
    ...newGame(rand),
    dealer: 1,
    leader: 0,
    turn: 0,
    vira: c("7", "ouros"), // manilha = Q
    hands: [
      [c("3", "paus"), c("4", "copas"), c("Q", "ouros")],
      [c("2", "paus"), c("Q", "paus"), c("4", "ouros")],
    ],
    pending: null,
    ...over,
  };
}

describe("truco paulista", () => {
  it("manilha vem depois da vira e o naipe desempata: paus ganha de ouros", () => {
    const vira = c("7", "ouros");
    expect(roundResult(c("Q", "ouros"), c("3", "paus"), vira)).toBe(0);
    expect(roundResult(c("Q", "ouros"), c("Q", "paus"), vira)).toBe(1);
  });

  it("cartas comuns iguais empatam e o 3 ganha do 2", () => {
    const vira = c("7", "ouros");
    expect(roundResult(c("4", "copas"), c("4", "ouros"), vira)).toBe("tie");
    expect(roundResult(c("3", "paus"), c("2", "paus"), vira)).toBe(0);
  });

  it("empate na primeira vaza: quem ganha a segunda leva a mão", () => {
    expect(handWinner(["tie", 1])).toBe(1);
    expect(handWinner([0, "tie"])).toBe(0);
    expect(handWinner([0, 1])).toBeNull();
    expect(handWinner([0, 1, "tie"])).toBe(0);
    expect(handWinner(["tie", "tie", "tie"])).toBe("none");
  });

  it("mão normal vale 1 ponto", () => {
    let s = game();
    s = applyAction(s, 0, { type: "play", index: 0 }, rand); // 3 x 2
    s = applyAction(s, 1, { type: "play", index: 0 }, rand);
    s = applyAction(s, 0, { type: "play", index: 0 }, rand); // 4 x 4 empate
    s = applyAction(s, 1, { type: "play", index: 1 }, rand);
    expect(s.score).toEqual([1, 0]);
  });

  it("truco aceito vale 3, e correr do seis entrega 3", () => {
    let s = game();
    s = applyAction(s, 0, { type: "truco" }, rand);
    expect(() => applyAction(s, 0, { type: "play", index: 0 }, rand)).toThrow();
    s = applyAction(s, 1, { type: "raise" }, rand); // pede seis
    s = applyAction(s, 0, { type: "run" }, rand);
    expect(s.score).toEqual([0, 3]);
  });

  it("correr do truco entrega 1 ponto e quem pediu não pode pedir de novo", () => {
    let s = game();
    s = applyAction(s, 0, { type: "truco" }, rand);
    const accepted = applyAction(s, 1, { type: "accept" }, rand);
    expect(accepted.value).toBe(3);
    expect(() => applyAction(accepted, 0, { type: "truco" }, rand)).toThrow();
    s = applyAction(s, 1, { type: "run" }, rand);
    expect(s.score).toEqual([1, 0]);
  });

  it("a partida acaba em 12 pontos", () => {
    let s = game({ score: [10, 0], value: 3 });
    s = applyAction(s, 0, { type: "play", index: 0 }, rand);
    s = applyAction(s, 1, { type: "play", index: 0 }, rand);
    s = applyAction(s, 0, { type: "play", index: 1 }, rand); // Q ouros x Q paus: perde
    s = applyAction(s, 1, { type: "play", index: 0 }, rand);
    s = applyAction(s, 1, { type: "play", index: 0 }, rand); // 4 ouros
    s = applyAction(s, 0, { type: "play", index: 0 }, rand); // 4 copas: empate, leva quem fez a primeira
    expect(s.winner).toBe(0);
    expect(s.score[0]).toBe(12);
  });

  it("o jogador nunca recebe as cartas do adversário", () => {
    const v = viewFor(game(), 0);
    expect(v.myHand).toHaveLength(3);
    expect(v.oppCount).toBe(3);
    expect(JSON.stringify(v)).not.toContain('"2"');
  });
});
