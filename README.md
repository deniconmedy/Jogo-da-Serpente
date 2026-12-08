# Serpente 3D Realista

Jogo Snake 3D completo desenvolvido com **Three.js**, **WebGL**, **React**, **TypeScript**, **Tailwind CSS**, **Web Audio API**, **Supabase / PostgreSQL (Cloud SQL + Drizzle ORM)** e **Firebase Authentication (Google Sign-In)**.

## Recursos Principais

- **Conta Google e Banco de Dados em Nuvem**: Cada jogador pode entrar com sua própria conta Google (`signInWithPopup`) para salvar automaticamente progresso, personalizações, configurações, histórico de pontuações e competir no **Ranking Global**.
- **Integração com Supabase**: O servidor suporta integração direta com o seu projeto Supabase via `SUPABASE_URL` e `SUPABASE_ANON_KEY` (ou `SUPABASE_SERVICE_ROLE_KEY`), com fallback automático para o banco PostgreSQL gerenciado quando essas variáveis não estiverem definidas.
- **Serpente 3D Realista**: Cabeça esculpida com mandíbula articulada, olhos com pupila vertical, narinas, língua bifurcada animada e corpo segmentado com texturas PBR procedurais de escamas.
- **Câmera Superior 3D (Top View)**: Visão completa do campo com inclinação ajustável (`0°` a `45°`) e enquadramento automático para celulares, tablets e computadores.
- **6 Cenários Naturais 3D**: Floresta Tropical, Jardim Natural, Selva Densa, Deserto Dourado, Floresta Noturna e Pedras e Grama.
- **Suporte Offline & Build Único**: Funciona offline com armazenamento local (`localStorage` + `IndexedDB`) e gera `dist/index.html` autocontido.

## Configurar Banco de Dados no Supabase

1. No painel do seu projeto Supabase, abra **SQL Editor** e execute o script do arquivo `supabase_schema.sql` para criar as tabelas `users` e `scores`.
2. Em **Settings -> Secrets** (ou no arquivo `.env` local), configure as variáveis de servidor:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(opcional, recomendada se você ativar Row Level Security nas tabelas)*
3. Reinicie o servidor para que todas as rotas `/api/*` passem a persistir diretamente no Supabase.

## Execução Local

```bash
npm install
npm run dev
```

O servidor Express + Vite inicia em `http://localhost:3000`.

## Build e Produção

```bash
npm run build
npm start
```

### Publicação e Domínio Autorizado

- Para login Google em produção, adicione o domínio publicado em **Firebase Console -> Authentication -> Settings -> Authorized domains**.
- Em produção, mantenha `SUPABASE_URL` e `SUPABASE_ANON_KEY` configuradas apenas nas variáveis de ambiente do servidor.
