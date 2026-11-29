# apps/site — Vila Noel do Bem (site público)

Página institucional em `www.vilanoeldobem.com.br` (o domínio raiz redireciona para `www`). Os botões
para o jogo levam a `play.vilanoeldobem.com.br` (`apps/client`). Guia:
[`docs/guides/deploy.md`](../../docs/guides/deploy.md).

```bash
pnpm --filter @vila/site dev          # http://localhost:5173
pnpm --filter @vila/site build
pnpm --filter @vila/site run deploy   # build + wrangler deploy (custom domains www + raiz)
pnpm --filter @vila/site preview      # outra aba, para a verificação
node apps/site/scripts/verify.mjs http://localhost:4173
```

## Identidade e superfície

- **"Vila Voxel Nevada"**: tokens semânticos em `oklch()` (`src/styles.css`) derivados da paleta de
  `packages/shared/src/game/world.ts`, com dois temas — **Dia Nevado** (creme e neve) e **Noite Natalina**
  (pinho profundo). O tema segue o sistema e pode ser trocado no cabeçalho (salvo em `vila.site.theme.v1`).
- **Voxel sem motor 3D**: o site não carrega Three.js (IMPL-0005). O relevo vem de SVGs com
  `shape-rendering="crispEdges"` (`src/VoxelArt.tsx`) e da neve em canvas 2D (`src/VoxelSnow.tsx`). O botão
  "Neve" (salvo em `vila.site.snow.v1`) tira o canvas da página; com `prefers-reduced-motion` a neve ligada é um
  quadro parado.
- **Provas reais**: as três cenas do "diorama" são capturas do jogo (praça ao entardecer, neve forte à noite,
  avatar na praça com o painel de missões). Legenda e texto alternativo descrevem só o que a captura mostra.
  Nenhum número, ONG ou parceira é inventado (DEC-027).
- **Relógio da Vila**: a pílula "Hora na Vila (SP)" vem de `src/villageClock.ts`: `Intl` com `America/Sao_Paulo`
  e as fronteiras de fase `CYCLE` de `@vila/shared/environment/config`, as mesmas do jogo (IMPL-0006).
- **Texto aprovado**: DEC-021 (propósito e promessa), DEC-010..013 / DEC-026 / DEC-029 (doações), DEC-015
  (critérios de ONG). O texto atual foi fornecido pelo proprietário em 2026-11-27; a frase de abertura e a
  assinatura do rodapé fazem parte dele.
- **Marca**: o site exibe o logotipo em teste (IMPL-0029), no cabeçalho e no rodapé, a partir de
  `public/logo-vilanoeldobem.png` (96×91, 2× o tamanho de exibição). A aprovação final da logo segue pendente
  (DEC-024, PEN-016).

## Verificação

`scripts/verify.mjs` abre o Chrome real e confere **as duas rotas** (`/` e `/404.html`) em 320, 375, 414, 768,
1024, 1280, 1440 e 1920 px, nos temas claro e escuro: nenhum erro de console ou requisição, nenhum overflow
horizontal, todo link para o jogo em `play.*`, toda imagem carregada com dimensões, as duas imagens da marca
(cabeçalho e rodapé) com dimensões explícitas e largura natural ≤ 192 px, links das seções inteiros na tela e
alvos de toque ≥ 44 px. Também testa a ordem do teclado e o contraste do anel de foco (≥ 3:1 contra o fundo real,
inclusive no cabeçalho), abas do diorama (ponteiro e teclado), troca de tema persistida (e a cor da barra do
navegador), o que a neve pinta (ligada: flocos em movimento; desligada: nenhum pixel; movimento reduzido: quadro
parado, e o botão continua funcionando), cores forçadas, contraste alto nos dois temas (lendo os tokens), página sem
JavaScript nos dois esquemas de cor, conteúdo absurdo (CJK/RTL/emoji) e impressão. O cabeçalho compacto (CTA do
cabeçalho só a partir de 1024 px, altura ≤ 200 px no celular), a CTA do herói inteira na primeira viewport, o
conjunto WebP responsivo do diorama (640/960/1440 w), o contraste da faixa noturna de doações nos dois temas, o
disclosure "Por que essas exigências existem?", o zoom de texto a 200% em 320 e 1280 px e uma carga a 3G também
fazem parte do contrato. `src/site.test.ts` cobre o contrato do host do jogo e o gerador determinístico de flocos;
`src/villageClock.test.ts`, as fronteiras das fases do dia.
