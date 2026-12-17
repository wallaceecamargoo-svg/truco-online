import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  actInRoom,
  createRoom,
  enterLobby,
  getRoom,
  joinRoom,
  refillChips,
  renamePlayer,
  STAKES,
} from "./truco/rooms.server";

// Sem contas por enquanto: cada navegador guarda um código secreto que identifica o jogador.
const token = z.string().min(32).max(200);
const code = z.string().trim().min(4).max(8);

const action = z.discriminatedUnion("type", [
  z.object({ type: z.literal("play"), index: z.number().int().min(0).max(2) }),
  z.object({ type: z.literal("truco") }),
  z.object({ type: z.literal("accept") }),
  z.object({ type: z.literal("run") }),
  z.object({ type: z.literal("raise") }),
  z.object({ type: z.literal("onze_play") }),
  z.object({ type: z.literal("onze_run") }),
  z.object({ type: z.literal("forfeit") }),
  z.object({ type: z.literal("cancel") }),
]);

export const enterLobbyFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token }).parse(d))
  .handler(({ data }) => enterLobby(data.token));

export const renamePlayerFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, name: z.string().trim().min(1).max(20) }).parse(d))
  .handler(({ data }) => renamePlayer(data.token, data.name));

export const refillChipsFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token }).parse(d))
  .handler(({ data }) => refillChips(data.token));

export const createRoomFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({ token, stake: z.number().refine((n) => (STAKES as readonly number[]).includes(n)) })
      .parse(d),
  )
  .handler(({ data }) => createRoom(data.token, data.stake));

export const joinRoomFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, code }).parse(d))
  .handler(({ data }) => joinRoom(data.token, data.code));

export const getRoomFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, code }).parse(d))
  .handler(({ data }) => getRoom(data.token, data.code));

export const actInRoomFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, code, action }).parse(d))
  .handler(({ data }) => actInRoom(data.token, data.code, data.action));
