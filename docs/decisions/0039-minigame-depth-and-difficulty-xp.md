# IMPL-0039: Minijogos completos — três jogos de lógica novos, três jogos da Vila aprofundados e XP por dificuldade

**Status:** Aceita — implementada (pedido do responsável técnico em 2026-11-30). O catálogo, os nomes, os textos e os
lugares continuam **PROPOSTA**; o dono aprovou a tabela de XP da opção B nesta sessão.
**Data:** 2026-11-30
**Fontes:** [IMPL-0038](0038-village-minigame-catalog-and-play-xp.md) (catálogo, âncoras, XP de brincar e marcos),
[IMPL-0022](0022-immersive-entry-and-game-menu.md) (uma ação contextual), [IMPL-0025](0025-village-life.md) (elenco e
cópia fixa), [IMPL-0031](0031-village-rings-zoning-civic-buildings-and-boards.md) (prédios, parques e praças);
código: `packages/shared/src/game/quests-v2/minigames.ts`, `packages/shared/src/game/progress.ts`,
`apps/client/src/game/{story-games,puzzles}`, `apps/client/src/ui/{Games,StoryGamePanel,boards}`, `apps/api/src/progress.ts`.

## Contexto

O responsável técnico avaliou os quinze minijogos da IMPL-0038 como simples demais: "eles são considerados minigames só
porque estão dentro do jogo principal, mas era para ser jogos completos". Pediu regras reais, dificuldade, interação,
jogos de domínio público (Sudoku, Skyscrapers e outros), HUD e visual coerentes, e mais XP e progressão. A escolha dos
jogos e das mecânicas foi delegada; os números de XP foram apresentados em três opções e o dono escolheu a opção B.

## Decisão

1. **Três jogos novos, completos e de domínio público.** Cada um tem regra própria, geração determinística por
   semente, três dificuldades com mudança real, vitória verificável por função pura, conferir/desfazer/recomeçar,
   teclado, foco, alvos de 44 px exceto nas grades densas (ver consequências), `prefers-reduced-motion`, resumo e XP
   de primeira vitória. As capas e os tabuleiros são SVG/TSX originais; nenhum nome, arte ou layout de produto
   existente é copiado.
   - **Grade do Campanário** (`grade-do-campanario`): grade lógica 4×4, 6×6 e 9×9, com candidatos, apagar, desfazer,
     conferir e teclado numérico; Campanário da Praça, Mestre Anselmo, relojoeiro.
   - **Torres do Campanário** (`torres-do-campanario`): torres 4×4, 5×5 e 6×6 com pistas de visibilidade nas quatro
     bordas; mesmo lugar e anfitrião.
   - **Pintura por Números** (`pintura-por-numeros`): nonograma 5×5, 10×10 e 15×15 com pistas de linha e coluna,
     pintar/marcar vazio, desfazer e conferir; Ateliê de Enfeites, Duende, ajudante do Papai Noel.
   Os anfitriões já existem no elenco; não há pessoa, lugar ou prop 3D novos.
2. **Três jogos da Vila deixam de ser um tabuleiro com botões.** Os ids, títulos e missões de brincar não mudam.
   - **Lanternas da Praça** (`lanternas-da-praca`): sequência de luzes de 4, 6 e 8 passos com 3, 5 e 9 lanternas,
     feedback imediato por passo, lista opcional (também o caminho do leitor de tela), apagar última e repetição;
     um erro recomeça a rodada.
   - **Oficina dos Presentes** (`oficina-dos-presentes`): encaixe real de peças de quatro células que giram, com
     contorno, sobreposição recusada, desfazer e conferir. Qualquer cobertura completa do contorno vence.
   - **Balança da Feira** (`balanca-da-feira`): uma porção pesa mais, a balança dá esquerda/direita/igual e o jogador
     tem 2, 2 e 3 pesagens para apontar a porção certa; os pesos nunca aparecem. Uma resposta final errada encerra a
     rodada: o jogador recomeça pelo rodapé, nunca por tentativa e erro na mesma rodada.
3. **Economia de XP aprovada (opção B).** Os quinze jogos antigos mantêm exatamente os valores atuais. Os três jogos
   novos pagam 30 XP na primeira vitória e, uma vez por jogo e dificuldade, 10 XP na Calma, 15 no Normal e 25 no
   Desafio; a primeira vitória numa dificuldade paga a primeira vitória + a maestria daquela dificuldade, e cada
   missão de maestria aceita somente o seu `win-<dificuldade>`. Eventos continuam idempotentes; abrir, pausar, pular,
   recomeçar ou doar não paga XP.

   | Jogo | 1ª vitória | Calma | Normal | Desafio | Total se dominar as três |
   |---|---:|---:|---:|---:|---:|
   | Grade do Campanário | 30 | 10 | 15 | 25 | 80 |
   | Torres do Campanário | 30 | 10 | 15 | 25 | 80 |
   | Pintura por Números | 30 | 10 | 15 | 25 | 80 |

4. **Dois marcos novos, sem mexer nos antigos.** `minigame-marco-18` (18 jogos, 150 XP) e
   `minigame-marco-desafio-10` (10 jogos vencidos no Desafio, 100 XP). Os marcos 5/10/15 e o de 5 Desafio mantêm ids,
   limiares e XP; só o título do marco de 15 passa a "Quinze jogos diferentes", porque "todos os jogos" deixaria de
   ser verdade com dezoito.
5. **Nada de flag, migration, contrato de API, 3D ou dependência.** Os ids novos usam os eventos `win` e
   `win-<dificuldade>` que a API já aceita; o XP deriva do progresso no mesmo motor. As três âncoras entram na malha
   agregada que já desenha os anéis; não há mesh, material ou orçamento novo. O catálogo continua **PROPOSTA**.

## Alternativas consideradas

- **Opção A (paridade):** 25 XP por primeira vitória, sem XP por dificuldade e só o marco de 18 jogos (100 XP),
  +175 XP e teto 10/16. Mantinha os jogos novos no mesmo preço dos antigos, mas não refletia a profundidade pedida.
- **Opção B (escolhida):** 30 XP + 10/15/25 por dificuldade, marcos de 18 jogos (150) e 10 Desafio (100), +490 XP e
  teto 13/19. Faz a profundidade pagar sem alterar o que já foi gravado.
- **Opção C (generosa):** 50 XP + 15/25/40, marcos de 200/150, +740 XP e teto 16/21. Aumentava a curva rápido demais e
  deixava os quinze jogos antigos desvalorizados.
- **Adicionar XP de dificuldade aos jogos antigos:** recusado porque mudaria valores já registrados e exigiria
  migração/retroatividade, o que o pedido proíbe.

## Consequências

- O catálogo passa a dezoito jogos em seis categorias; o P09 mostra progresso, seis marcos, a faixa de categorias e
  o cartão inteiro como alvo. A lista completa continua visível, sem filtro escondido.
- O manifesto canônico passa de 502 para 516 entradas e de 12.095 para 12.585 XP; o teto de nível sobe de 9/14 para
  13/19 (`attainableLevel`). O total sem as entradas `bough` passa de 12.010 para 12.500.
- As grades densas não cabem em 44 px numa tela de 390 px: o Sudoku 9×9 usa ~38 px por célula e o nonograma 15×15
  ~24,6 px; os dois atendem ao mínimo AA de 24×24 da WCAG 2.5.8. O nonograma no celular mantém esse tamanho: a pista
  da linha é lida por um seletor de linha, que move o cursor sem pintar, em vez de uma coluna fixa que reduziria as
  células. Todos os demais controles têm pelo menos 44 px; os subtítulos e pistas não são alvos de toque. Se o dono
  exigir 44 px também nessas grades, as dificuldades 9×9 e 15×15 saem do telefone, o que contraria o pedido original.
- A API já aceita os eventos canônicos e agora restringe cada missão de maestria ao seu `win-<dificuldade>`; não há
  migration, coluna ou tabela nova. O progresso de quem já jogou é preservado: os eventos antigos não são reescritos e
  os marcos novos liquidam no próximo evento de brincar.
- O tamanho da mudança pede o verificador de navegador de todos os jogos (`verify-indicator-signals.mjs`, 17 jogos de
  história) e o `verify-minigames.mjs` de 18 cartões/âncoras; o `verify.mjs` confirma que as três âncoras não mudam o
  orçamento de render.

## Relacionados

[IMPL-0038](0038-village-minigame-catalog-and-play-xp.md) · [quests-v2.md](../reference/quests-v2.md#8-minijogos-ancorados-impl-0038) ·
[content.md](../reference/content.md) · [open-questions.md](open-questions.md)
