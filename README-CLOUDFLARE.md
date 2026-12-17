# Zap — Truco Online | Publicação na Cloudflare

Este projeto foi preparado para deploy como Cloudflare Worker com assets estáticos.

## 1. Banco de dados (Supabase)

O jogo usa Supabase para guardar jogadores, fichas e mesas em tempo real. Antes de publicar:

1. Abra o projeto Supabase conectado ao jogo.
2. Entre em SQL Editor.
3. Execute o conteúdo de `drizzle/migrations/0000_create_truco_players_rooms.sql`.
4. Em Project Settings → API, copie a Project URL e a chave secreta (service_role/secret).

A chave secreta é somente do servidor. Nunca coloque essa chave em variáveis `VITE_` nem no código do navegador.

## 2. Variáveis no Cloudflare

Em Workers & Pages → zap-truco-online → Settings → Variables and Secrets, configure:

- `SUPABASE_URL` — Project URL do Supabase.
- `SUPABASE_SERVICE_ROLE_KEY` — chave secreta/service_role do Supabase (marcar como Secret).

Na etapa de build do projeto, configure também estas variáveis para o Vite:

- `VITE_SUPABASE_URL` — a mesma Project URL.
- `VITE_SUPABASE_PUBLISHABLE_KEY` — chave publishable/anon pública do Supabase.
- `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` — necessárias durante SSR/build quando aplicável.

Não use a chave `service_role` como publishable key.

## 3. Build e publicação

Requer Node.js 22+ ou Bun e uma conta Cloudflare autenticada no Wrangler.

```bash
bun install
bun run build
bunx wrangler login
bunx wrangler deploy
```

O Worker usa `wrangler.toml`, com entrada em `.output/server/index.mjs` e arquivos públicos em `.output/public`.

## 4. Desenvolvimento local

```bash
cp .dev.vars.example .dev.vars
# Edite .dev.vars com as credenciais do Supabase
bun run dev
```

## Observação

O ZIP não inclui `.env`, `.dev.vars`, `node_modules` nem o build gerado. Isso evita enviar credenciais junto com o código. Configure as variáveis no painel Cloudflare antes de testar o jogo publicado.
