import type { Card } from "@/lib/truco/engine";
import { cn } from "@/lib/utils";

const SYMBOL = { ouros: "♦", espadas: "♠", copas: "♥", paus: "♣" } as const;

export function cardName(card: Card) {
  return `${card.rank} de ${card.suit}`;
}

export function PlayingCard({
  card,
  className,
  highlight = false,
}: {
  card: Card | null;
  className?: string;
  highlight?: boolean;
}) {
  if (!card) {
    return (
      <div
        aria-hidden
        className={cn(
          "h-28 w-20 rounded-xl border-2 border-card-face/70 bg-card-back shadow-lg sm:h-36 sm:w-24",
          className,
        )}
      />
    );
  }
  const red = card.suit === "ouros" || card.suit === "copas";
  return (
    <div
      role="img"
      aria-label={cardName(card)}
      className={cn(
        "relative flex h-28 w-20 flex-col justify-between rounded-xl bg-card-face p-2 font-display shadow-lg sm:h-36 sm:w-24",
        red ? "text-suit-red" : "text-suit-black",
        highlight && "ring-4 ring-primary",
        className,
      )}
    >
      <span className="text-xl leading-none sm:text-2xl">{card.rank}</span>
      <span className="self-center text-4xl leading-none sm:text-5xl">{SYMBOL[card.suit]}</span>
      <span className="rotate-180 text-xl leading-none sm:text-2xl">{card.rank}</span>
    </div>
  );
}
