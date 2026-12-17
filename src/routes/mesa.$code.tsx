import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { cardName, PlayingCard } from "@/components/playing-card";
import { Button } from "@/components/ui/button";
import { usePlayerToken } from "@/hooks/use-player";
import { supabase } from "@/integrations/supabase/client";
import { actInRoomFn, getRoomFn, joinRoomFn } from "@/lib/truco.functions";
import { other, type GameView, type Seat } from "@/lib/truco/engine";
import type { RoomAction, RoomView } from "@/lib/truco/rooms.server";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/mesa/$code")({
  head: () => ({
    meta: [
      { title: "Mesa de truco — Zap" },
      { name: "description", content: "Entre na mesa e jogue truco paulista ao vivo no Zap." },
      { property: "og:title", content: "Mesa de truco — Zap" },
      { property: "og:description", content: "Entre na mesa e jogue truco paulista ao vivo no Zap." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Mesa,
});

const CALL: Record<number, string> = { 3: "Truco", 6: "Seis", 9: "Nove", 12: "Doze" };

function Mesa() {
  const { code } = Route.useParams();
  const token = usePlayerToken();
  const queryClient = useQueryClient();
  const getRoom = useServerFn(getRoomFn);
  const actFn = useServerFn(actInRoomFn);
  const joinFn = useServerFn(joinRoomFn);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const room = useQuery({
    queryKey: ["room", code, token],
    queryFn: () => getRoom({ data: { token: token ?? "", code } }),
    enabled: token !== null,
    // Rede de segurança caso o aviso ao vivo se perca.
    refetchInterval: (q) => (q.state.data?.status === "waiting" || q.state.data?.status === "playing" ? 3000 : false),
  });

  // Aviso ao vivo, sem dados: cada jogada "toca a campainha" e o outro jogador recarrega a mesa.
  useEffect(() => {
    const channel = supabase
      .channel(`zap-mesa-${code.toUpperCase()}`)
      .on("broadcast", { event: "ping" }, () => {
        void queryClient.invalidateQueries({ queryKey: ["room", code] });
      })
      .subscribe((status) => {
        // Quem acabou de chegar avisa a mesa, para o outro jogador ver na hora.
        if (status === "SUBSCRIBED") void channel.send({ type: "broadcast", event: "ping", payload: {} });
      });
    channelRef.current = channel;
    return () => {
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [code, queryClient]);

  const afterChange = () => {
    void queryClient.invalidateQueries({ queryKey: ["room", code] });
    void queryClient.invalidateQueries({ queryKey: ["me"] });
    void channelRef.current?.send({ type: "broadcast", event: "ping", payload: {} });
  };

  const act = useMutation({
    mutationFn: (action: RoomAction) => actFn({ data: { token: token ?? "", code, action } }),
    onSuccess: (r) => {
      if (!r.ok) toast.error(r.error);
      afterChange();
    },
    onError: () => toast.error("Não foi possível enviar a jogada."),
  });
  const join = useMutation({
    mutationFn: () => joinFn({ data: { token: token ?? "", code } }),
    onSuccess: (r) => {
      if (!r.ok) toast.error(r.error);
      afterChange();
    },
  });

  const data = room.data;

  return (
    <main className="min-h-screen bg-linear-to-b from-felt to-felt-deep px-3 py-4 sm:px-6">
      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <Link to="/" className="font-display text-3xl text-primary">
            ZAP
          </Link>
          {data && (
            <p className="shrink-0 text-sm text-foreground/90">
              Mesa <span className="font-display tracking-widest">{data.code}</span> · pote{" "}
              <strong>{data.stake * 2} fichas</strong>
            </p>
          )}
        </header>

        {token === null || room.isPending ? (
          <Panel>Carregando a mesa…</Panel>
        ) : room.isError ? (
          <Panel>
            Não foi possível abrir a mesa.
            <Button className="mt-4" onClick={() => void room.refetch()}>
              Tentar de novo
            </Button>
          </Panel>
        ) : !data ? (
          <Panel>
            Essa mesa não existe.
            <BackHome />
          </Panel>
        ) : data.status === "cancelled" ? (
          <Panel>
            Essa mesa foi cancelada.
            <BackHome />
          </Panel>
        ) : data.status === "waiting" ? (
          <Waiting data={data} onJoin={() => join.mutate()} onCancel={() => act.mutate({ type: "cancel" })} busy={join.isPending || act.isPending} />
        ) : data.seat === null || !data.game ? (
          <Panel>
            Essa mesa já está cheia.
            <BackHome />
          </Panel>
        ) : (
          <Table data={data} game={data.game} seat={data.seat} busy={act.isPending} onAct={(a) => act.mutate(a)} />
        )}
      </div>
    </main>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-border bg-card p-8 text-center text-lg shadow-xl">
      {children}
    </div>
  );
}

function BackHome() {
  return (
    <Button asChild className="mt-4">
      <Link to="/">Voltar ao início</Link>
    </Button>
  );
}

function Waiting({
  data,
  onJoin,
  onCancel,
  busy,
}: {
  data: RoomView;
  onJoin: () => void;
  onCancel: () => void;
  busy: boolean;
}) {
  if (data.seat === null) {
    return (
      <Panel>
        <p>
          <strong>{data.names[0]}</strong> está te esperando para um truco.
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Aposta de {data.stake} fichas. Você tem {data.myChips}.
        </p>
        <Button size="lg" className="mt-4 font-bold" onClick={onJoin} disabled={busy}>
          Entrar apostando {data.stake} fichas
        </Button>
      </Panel>
    );
  }
  const link = typeof window === "undefined" ? "" : window.location.href;
  return (
    <Panel>
      <p>Mande este código para o seu adversário:</p>
      <p className="my-3 font-display text-6xl tracking-widest text-primary" data-testid="room-code">
        {data.code}
      </p>
      <Button
        variant="secondary"
        onClick={() => {
          void navigator.clipboard.writeText(link).then(() => toast.success("Link copiado!"));
        }}
      >
        Copiar link da mesa
      </Button>
      <p className="mt-4 text-sm text-muted-foreground">
        Esperando alguém entrar… Sua aposta de {data.stake} fichas já está no pote.
      </p>
      <Button variant="ghost" className="mt-2" onClick={onCancel} disabled={busy}>
        Cancelar mesa e pegar as fichas de volta
      </Button>
    </Panel>
  );
}

function Table({
  data,
  game,
  seat,
  busy,
  onAct,
}: {
  data: RoomView;
  game: GameView;
  seat: Seat;
  busy: boolean;
  onAct: (a: RoomAction) => void;
}) {
  const opp = other(seat);
  const myName = data.names[seat] ?? "Você";
  const oppName = data.names[opp] ?? "Adversário";
  const p = game.pending;
  const finished = data.status === "finished";
  const myTurn = !finished && !p && game.turn === seat;
  const mustAnswer = p?.kind === "truco" && p.by !== seat;
  const waitingAnswer = p?.kind === "truco" && p.by === seat;
  const myOnze = p?.kind === "onze" && p.seat === seat;

  const tableEmpty = !game.table[0] && !game.table[1];
  const shown = tableEmpty && game.lastRound ? game.lastRound.cards : game.table;
  const showingLast = tableEmpty && game.lastRound !== null;

  let status: string;
  if (finished) status = data.winnerSeat === seat ? "Você ganhou a partida!" : `${oppName} ganhou a partida.`;
  else if (mustAnswer) status = `${oppName} pediu ${CALL[p.value] ?? "truco"}! Vale ${p.value} pontos.`;
  else if (waitingAnswer) status = `Você pediu ${CALL[p.value] ?? "truco"}. Esperando ${oppName} responder…`;
  else if (myOnze) status = "Mão de onze: jogar valendo 3 ou correr?";
  else if (p?.kind === "onze") status = `Mão de onze: ${oppName} está decidindo…`;
  else status = myTurn ? "Sua vez de jogar" : `Vez de ${oppName}`;

  const lastHand = game.lastHand;
  const lastHandText = !lastHand
    ? null
    : lastHand.winner === "none"
      ? "Última mão: empate, ninguém pontuou."
      : `Última mão: ${lastHand.winner === seat ? "você" : oppName} levou ${lastHand.points} ${lastHand.points === 1 ? "ponto" : "pontos"}.`;

  return (
    <>
      <section className="grid grid-cols-2 gap-3 text-center" aria-label="Placar">
        <Score name={myName} points={game.score[seat]} mine />
        <Score name={oppName} points={game.score[opp]} />
      </section>

      <section className="rounded-3xl border-4 border-felt-deep bg-felt p-4 shadow-2xl sm:p-6">
        <div className="flex flex-col items-center gap-2">
          <p className="truncate text-sm text-foreground/80">{oppName}</p>
          <div className="flex gap-2" aria-label={`${oppName} tem ${game.oppCount} cartas`}>
            {Array.from({ length: game.oppCount }, (_, i) => (
              <PlayingCard key={i} card={null} className="h-20 w-14 sm:h-24 sm:w-16" />
            ))}
          </div>
        </div>

        <div className="my-6 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
          <div className="flex flex-col items-center gap-1">
            <PlayingCard card={game.vira} className="h-24 w-16 sm:h-28 sm:w-20" />
            <p className="text-xs text-foreground/80">
              Vira · manilha <strong>{game.manilha}</strong>
            </p>
          </div>
          <div className="flex flex-col items-center gap-2">
            <div className={cn("flex min-h-28 items-center justify-center gap-3 sm:min-h-36", showingLast && "opacity-60")}>
              {shown[opp] && (
                <div className="flex flex-col items-center gap-1">
                  <PlayingCard card={shown[opp]} />
                  <span className="text-xs">{oppName}</span>
                </div>
              )}
              {shown[seat] && (
                <div className="flex flex-col items-center gap-1">
                  <PlayingCard card={shown[seat]} />
                  <span className="text-xs">Você</span>
                </div>
              )}
            </div>
            {showingLast && <p className="text-xs text-foreground/80">Vaza anterior</p>}
            <p className="text-sm">
              Mão valendo <strong className="text-primary">{game.value}</strong>{" "}
              {game.value === 1 ? "ponto" : "pontos"}
            </p>
          </div>
        </div>

        <p role="status" className="rounded-xl bg-felt-deep px-4 py-3 text-center text-lg font-bold" data-testid="status">
          {status}
        </p>
        {lastHandText && !finished && (
          <p className="mt-2 text-center text-sm text-foreground/80">{lastHandText}</p>
        )}

        {finished ? (
          <div className="mt-4 flex flex-col items-center gap-2">
            <p className="text-center">
              {data.winnerSeat === seat
                ? `Você levou o pote de ${data.stake * 2} fichas.`
                : `Você perdeu ${data.stake} fichas.`}{" "}
              Saldo: <strong>{data.myChips}</strong> fichas.
            </p>
            <BackHome />
          </div>
        ) : (
          <>
            <div className="mt-5 flex justify-center gap-2 sm:gap-3">
              {game.myHand.map((card, index) => (
                <button
                  key={`${card.rank}-${card.suit}`}
                  type="button"
                  aria-label={`Jogar ${cardName(card)}`}
                  disabled={!myTurn || busy}
                  onClick={() => onAct({ type: "play", index })}
                  className="rounded-xl transition-transform enabled:hover:-translate-y-2 disabled:opacity-70 focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-hidden"
                >
                  <PlayingCard card={card} highlight={card.rank === game.manilha} />
                </button>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {mustAnswer && (
                <>
                  <Button size="lg" disabled={busy} onClick={() => onAct({ type: "accept" })}>
                    Aceitar
                  </Button>
                  {game.nextValue !== null && (
                    <Button size="lg" variant="secondary" disabled={busy} onClick={() => onAct({ type: "raise" })}>
                      Pedir {CALL[game.nextValue]}!
                    </Button>
                  )}
                  <Button size="lg" variant="destructive" disabled={busy} onClick={() => onAct({ type: "run" })}>
                    Correr
                  </Button>
                </>
              )}
              {myOnze && (
                <>
                  <Button size="lg" disabled={busy} onClick={() => onAct({ type: "onze_play" })}>
                    Jogar valendo 3
                  </Button>
                  <Button size="lg" variant="destructive" disabled={busy} onClick={() => onAct({ type: "onze_run" })}>
                    Correr
                  </Button>
                </>
              )}
              {game.canTruco && game.nextValue !== null && (
                <Button size="lg" className="font-display text-xl" disabled={busy} onClick={() => onAct({ type: "truco" })}>
                  {CALL[game.nextValue]}!
                </Button>
              )}
            </div>
          </>
        )}
      </section>

      {!finished && (
        <Button
          variant="ghost"
          className="self-center text-muted-foreground"
          disabled={busy}
          onClick={() => {
            if (window.confirm("Desistir da partida? Você perde a aposta.")) onAct({ type: "forfeit" });
          }}
        >
          Desistir da partida
        </Button>
      )}
    </>
  );
}

function Score({ name, points, mine = false }: { name: string; points: number; mine?: boolean }) {
  return (
    <div className={cn("rounded-2xl border bg-card px-3 py-2", mine ? "border-primary" : "border-border")}>
      <p className="truncate text-sm text-muted-foreground">{mine ? `${name} (você)` : name}</p>
      <p className="font-display text-4xl text-primary">{points}</p>
    </div>
  );
}
