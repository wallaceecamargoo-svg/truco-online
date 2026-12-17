import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import { STAKES } from "./stakes";

import { applyAction, newGame, other, viewFor, type Action, type GameState, type GameView, type Seat } from "./engine";

export { STAKES };
const START_CHIPS = 1000;

export type Result<T> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });

export interface RoomView {
  code: string;
  status: "waiting" | "playing" | "finished" | "cancelled";
  stake: number;
  seat: Seat | null;
  names: [string, string | null];
  myChips: number;
  winnerSeat: Seat | null;
  game: GameView | null;
}

const rand = () => (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) / 2 ** 32;

async function hashToken(token: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function getPlayer(token: string) {
  const token_hash = await hashToken(token);
  const find = () =>
    supabaseAdmin.from("players").select("id, name, chips").eq("token_hash", token_hash).maybeSingle();
  let { data } = await find();
  if (!data) {
    await supabaseAdmin
      .from("players")
      .upsert({ token_hash }, { onConflict: "token_hash", ignoreDuplicates: true });
    ({ data } = await find());
  }
  if (!data) throw new Error("Não foi possível carregar o jogador.");
  return data;
}

async function adjustChips(playerId: string, delta: number): Promise<boolean> {
  if (delta === 0) return true;
  const { data, error } = await supabaseAdmin.rpc("adjust_chips", {
    p_player: playerId,
    p_delta: delta,
  });
  if (error) throw new Error("Não foi possível atualizar as fichas.");
  return data !== null;
}

async function loadRoom(code: string) {
  const { data } = await supabaseAdmin
    .from("rooms")
    .select("*")
    .eq("code", code.toUpperCase())
    .maybeSingle();
  return data;
}

export async function enterLobby(token: string) {
  const p = await getPlayer(token);
  return { name: p.name, chips: p.chips };
}

export async function renamePlayer(token: string, name: string) {
  const p = await getPlayer(token);
  await supabaseAdmin.from("players").update({ name }).eq("id", p.id);
  return { name, chips: p.chips };
}

/** Fichas de brincadeira: quem ficou sem o mínimo para apostar volta ao saldo inicial. */
export async function refillChips(token: string): Promise<Result<{ chips: number }>> {
  const p = await getPlayer(token);
  if (p.chips >= STAKES[0]) return fail("Você ainda tem fichas para apostar.");
  await supabaseAdmin.from("players").update({ chips: START_CHIPS }).eq("id", p.id).lt("chips", STAKES[0]);
  return { ok: true, chips: START_CHIPS };
}

export async function createRoom(token: string, stake: number): Promise<Result<{ code: string }>> {
  const p = await getPlayer(token);
  if (!(await adjustChips(p.id, -stake))) return fail("Fichas insuficientes para essa aposta.");
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 5; attempt++) {
    let code = "";
    for (let i = 0; i < 5; i++) code += alphabet[Math.floor(rand() * alphabet.length)] ?? "A";
    const { error } = await supabaseAdmin.from("rooms").insert({ code, stake, host_id: p.id });
    if (!error) return { ok: true, code };
  }
  await adjustChips(p.id, stake);
  return fail("Não foi possível criar a mesa. Tente de novo.");
}

export async function joinRoom(token: string, code: string): Promise<Result<{ code: string }>> {
  const p = await getPlayer(token);
  const room = await loadRoom(code);
  if (!room) return fail("Mesa não encontrada.");
  if (room.host_id === p.id || room.guest_id === p.id) return { ok: true, code: room.code };
  if (room.status !== "waiting") return fail("Essa mesa já está cheia ou foi encerrada.");
  if (!(await adjustChips(p.id, -room.stake))) return fail("Fichas insuficientes para essa aposta.");
  const state = newGame(rand);
  const { data } = await supabaseAdmin
    .from("rooms")
    .update({
      guest_id: p.id,
      status: "playing",
      state: state as unknown as Json,
      version: room.version + 1,
      updated_at: new Date().toISOString(),
    })
    .eq("id", room.id)
    .eq("status", "waiting")
    .is("guest_id", null)
    .select("id");
  if (!data?.length) {
    await adjustChips(p.id, room.stake);
    return fail("Outra pessoa entrou antes de você.");
  }
  return { ok: true, code: room.code };
}

export async function getRoom(token: string, code: string): Promise<RoomView | null> {
  const p = await getPlayer(token);
  const room = await loadRoom(code);
  if (!room) return null;
  const ids = [room.host_id, room.guest_id].filter((x): x is string => !!x);
  const { data: players } = await supabaseAdmin.from("players").select("id, name").in("id", ids);
  const nameOf = (id: string | null) => players?.find((x) => x.id === id)?.name ?? null;
  const seat: Seat | null = room.host_id === p.id ? 0 : room.guest_id === p.id ? 1 : null;
  const state = room.state as unknown as GameState | null;
  return {
    code: room.code,
    status: room.status as RoomView["status"],
    stake: room.stake,
    seat,
    names: [nameOf(room.host_id) ?? "Jogador", nameOf(room.guest_id)],
    myChips: p.chips,
    winnerSeat: room.winner_id === null ? null : room.winner_id === room.host_id ? 0 : 1,
    game: state && seat !== null ? viewFor(state, seat) : null,
  };
}

export type RoomAction = Action | { type: "forfeit" } | { type: "cancel" };

export async function actInRoom(token: string, code: string, action: RoomAction): Promise<Result<object>> {
  const p = await getPlayer(token);
  const room = await loadRoom(code);
  if (!room) return fail("Mesa não encontrada.");
  const seat: Seat | null = room.host_id === p.id ? 0 : room.guest_id === p.id ? 1 : null;
  if (seat === null) return fail("Você não está nessa mesa.");

  if (action.type === "cancel") {
    if (seat !== 0 || room.status !== "waiting") return fail("Não dá para cancelar agora.");
    const { data } = await supabaseAdmin
      .from("rooms")
      .update({ status: "cancelled", version: room.version + 1 })
      .eq("id", room.id)
      .eq("version", room.version)
      .select("id");
    if (!data?.length) return fail("A mesa mudou. Tente de novo.");
    await adjustChips(p.id, room.stake);
    return { ok: true };
  }

  if (room.status !== "playing" || !room.state || !room.guest_id) return fail("A partida não está em andamento.");
  let state = room.state as unknown as GameState;
  if (action.type === "forfeit") {
    state = { ...state, winner: other(seat), pending: null };
  } else {
    try {
      state = applyAction(state, seat, action, rand);
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Jogada inválida.");
    }
  }
  const winnerId = state.winner === null ? null : state.winner === 0 ? room.host_id : room.guest_id;
  const { data } = await supabaseAdmin
    .from("rooms")
    .update({
      state: state as unknown as Json,
      version: room.version + 1,
      status: winnerId ? "finished" : "playing",
      winner_id: winnerId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", room.id)
    .eq("version", room.version)
    .select("id");
  if (!data?.length) return fail("A mesa mudou. Tente de novo.");
  // O vencedor leva o pote: a aposta dos dois.
  if (winnerId) await adjustChips(winnerId, room.stake * 2);
  return { ok: true };
}
