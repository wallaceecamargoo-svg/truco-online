<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Truco rules live in `src/lib/truco/engine.ts` as pure functions with injected randomness; keep I/O out so they stay unit-testable (`src/test/truco-engine.test.ts`).
- Game state and chip balances are server-authoritative: tables have RLS with no browser policies and are reached only through server functions in `src/lib/truco.functions.ts` → `src/lib/truco/rooms.server.ts`. Why: a browser must never see the opponent's hand or change a balance.
- Players have no accounts: a secret token in localStorage identifies them and only its SHA-256 hash is stored. Real-money features must add sign-in first.
- Room updates use optimistic locking on `rooms.version`; chip changes go through the `adjust_chips` SQL function. Why: two simultaneous moves must not both apply.
- Live updates are a data-free broadcast "ping" per room plus a slow poll; never broadcast game state.
