import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePlayerToken } from "@/hooks/use-player";
import {
  createRoomFn,
  enterLobbyFn,
  joinRoomFn,
  refillChipsFn,
  renamePlayerFn,
} from "@/lib/truco.functions";
import { STAKES } from "@/lib/truco/stakes";
import { cn } from "@/lib/utils";

const description =
  "Truco paulista 1 contra 1, ao vivo, com aposta em fichas. Crie uma mesa e chame um amigo.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Zap — mini-truco online com aposta" },
      { name: "description", content: description },
      { property: "og:title", content: "Zap — mini-truco online com aposta" },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const token = usePlayerToken();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const enterLobby = useServerFn(enterLobbyFn);
  const rename = useServerFn(renamePlayerFn);
  const refill = useServerFn(refillChipsFn);
  const createRoom = useServerFn(createRoomFn);
  const joinRoom = useServerFn(joinRoomFn);

  const [name, setName] = useState("");
  const [stake, setStake] = useState<number>(STAKES[1]);
  const [code, setCode] = useState("");

  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () => enterLobby({ data: { token: token ?? "" } }),
    enabled: token !== null,
  });
  useEffect(() => {
    if (me.data) setName((n) => n || me.data.name);
  }, [me.data]);

  const saveName = useMutation({
    mutationFn: () => rename({ data: { token: token ?? "", name } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me"] }),
  });
  const ensureName = async () => {
    if (name.trim() && name.trim() !== me.data?.name) await saveName.mutateAsync();
  };

  const create = useMutation({
    mutationFn: async () => {
      await ensureName();
      return createRoom({ data: { token: token ?? "", stake } });
    },
    onSuccess: (r) => {
      if (!r.ok) return void toast.error(r.error);
      void navigate({ to: "/mesa/$code", params: { code: r.code } });
    },
    onError: () => toast.error("Não foi possível criar a mesa."),
  });
  const join = useMutation({
    mutationFn: async () => {
      await ensureName();
      return joinRoom({ data: { token: token ?? "", code } });
    },
    onSuccess: (r) => {
      if (!r.ok) return void toast.error(r.error);
      void navigate({ to: "/mesa/$code", params: { code: r.code } });
    },
    onError: () => toast.error("Confira o código da mesa."),
  });
  const refillChips = useMutation({
    mutationFn: () => refill({ data: { token: token ?? "" } }),
    onSuccess: (r) => {
      if (!r.ok) return void toast.error(r.error);
      void queryClient.invalidateQueries({ queryKey: ["me"] });
    },
  });

  const chips = me.data?.chips;
  const ready = token !== null && me.data !== undefined;
  const broke = chips !== undefined && chips < STAKES[0];

  return (
    <main className="min-h-screen bg-linear-to-b from-felt to-felt-deep px-4 py-10">
      <div className="mx-auto flex max-w-xl flex-col gap-6">
        <header className="text-center">
          <h1 className="font-display text-7xl text-primary drop-shadow-lg sm:text-8xl">ZAP</h1>
          <p className="mt-2 text-lg text-foreground/90">
            Mini-truco paulista, um contra um, valendo fichas.
          </p>
        </header>

        <section className="rounded-2xl border border-border bg-card p-5 shadow-xl">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
            <div className="min-w-0">
              <Label htmlFor="name">Seu nome na mesa</Label>
              <Input
                id="name"
                value={name}
                maxLength={20}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => void ensureName()}
                className="mt-1"
              />
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm text-muted-foreground">Suas fichas</p>
              <p className="font-display text-3xl text-primary" data-testid="chips">
                {chips ?? "…"}
              </p>
            </div>
          </div>
          {broke && (
            <Button
              variant="secondary"
              className="mt-4 w-full"
              onClick={() => refillChips.mutate()}
              disabled={refillChips.isPending}
            >
              Acabaram as fichas? Pegar mais 1000
            </Button>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            As fichas são de brincadeira e não valem dinheiro.
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5 shadow-xl">
          <h2 className="font-display text-2xl">Criar mesa</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Escolha a aposta. Quem ganhar a partida leva as fichas dos dois.
          </p>
          <div className="mt-4 grid grid-cols-4 gap-2" role="radiogroup" aria-label="Aposta">
            {STAKES.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={stake === s}
                onClick={() => setStake(s)}
                className={cn(
                  "rounded-xl border-2 py-3 font-display text-xl transition-colors",
                  stake === s
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-secondary text-secondary-foreground hover:border-primary",
                )}
              >
                {s}
              </button>
            ))}
          </div>
          <Button
            size="lg"
            className="mt-4 w-full text-base font-bold"
            disabled={!ready || create.isPending}
            onClick={() => create.mutate()}
          >
            Criar mesa valendo {stake} fichas
          </Button>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5 shadow-xl">
          <h2 className="font-display text-2xl">Entrar numa mesa</h2>
          <form
            className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              join.mutate();
            }}
          >
            <Input
              aria-label="Código da mesa"
              placeholder="Código da mesa"
              value={code}
              maxLength={8}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="font-display tracking-widest uppercase"
            />
            <Button type="submit" variant="secondary" disabled={!ready || code.trim().length < 4 || join.isPending}>
              Entrar
            </Button>
          </form>
        </section>
      </div>
    </main>
  );
}
