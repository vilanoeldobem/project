# IMPL-0038: Quinze minijogos ancorados na Vila, XP de brincar e marcos de domínio

**Status:** Aceita — implementada (pedido do responsável técnico em 2026-11-30). O catálogo, os nomes, os
anfitriões e as falas continuam **PROPOSTA**; esta decisão muda o catálogo de jogos, o XP e a interface.
**Data:** 2026-11-30
**Fontes:** [IMPL-0013](0013-quests-v1-runtime.md) e [IMPL-0037](0037-parallel-quests-and-mission-journal.md)
(eventos idempotentes, XP uma vez), [IMPL-0022](0022-immersive-entry-and-game-menu.md) (uma ação contextual),
[IMPL-0025](0025-village-life.md) (elenco e cópia fixa), [IMPL-0027](0027-cosmetic-shop-wardrobe.md) (cosméticos
gratuitos por missão) e [IMPL-0031](0031-village-rings-zoning-civic-buildings-and-boards.md) (prédios, parques e
praças); código: `packages/shared/src/game/quests-v2/minigames.ts`, `progress.ts`, `quests-v2/engine.ts`,
`apps/client/src/{game,ui,scene}`, `apps/api/src/progress.ts`.

## Contexto

A Vila tinha dez minijogos (o Jogo da Memória e nove jogos de história). O catálogo P09 não dizia onde cada jogo
acontece nem quem o apresenta; fora das missões, só o Jogo da Memória pagava XP; os quatro marcos de domínio
existiam como conceito, mas o cliente não calculava contadores nem liquidava marcos. O jogador não conseguia
lançar um jogo a partir de um lugar da Vila e os nove jogos de história eram listas de fichas de texto.

## Decisão

1. **Quinze jogos, um contrato.** O catálogo compartilhado tem quinze `Minigame`s com `locationId`,
   `locationLabel`, `hostName`, `hostRole`, `flavor`, `category`, `playMissionId` e `playXp`. Os nove jogos
   existentes mantêm ids, títulos, regras, dicas e eventos de missão; entram cinco jogos calmos novos:
   Oficina dos Presentes (encaixe por formas), Correio do Polo (entregas por pistas), Lanternas da Praça
   (sequência sem cronômetro), Balança da Feira (porções iguais) e Mosaico do Coreto (simetria). Nenhum jogo tem
   cronômetro, todos têm as três dificuldades e todos pulam depois de três tentativas.
2. **Âncoras na Vila.** Cada jogo tem um ponto no chão, derivado do lugar existente (lojas, prédios cívicos,
   parques, praças, lago, feira e o balcão do correio), deslocado da frente do lugar para que a ação do próprio
   lugar continue alcançável. O marcador é um anel de luz no chão, sem colisor e sem rótulo; a ação contextual
   única do HUD (`Nearby`) abre o jogo e é a única forma de começar a partir do mundo. O P09 mostra lugar,
   anfitrião, categoria, estado de conclusão, os selos de dificuldade e uma capa ilustrada de cada jogo; o
   cartão inteiro abre a partida.
3. **XP de brincar, uma vez.** Cada jogo tem uma missão rápida de primeira vitória na trilha `play` (25 XP; o
   Jogo da Memória reutiliza `play-memory`, 40 XP). A vitória grava `win` e `win-<dificuldade>`; depois da
   primeira vitória, os eventos de dificuldade são registrados sem pagar XP de novo. Pular um jogo grava apenas a
   interação da missão em andamento, nunca o evento de brincar.
4. **Marcos de domínio.** Quatro marcos derivam de contadores calculados do próprio progresso: cinco, dez e
   quinze jogos diferentes (50, 75 e 120 XP) e cinco vitórias no Desafio (100 XP). O motor liquida os marcos
   dentro de `applyEventIn`, de modo que cliente e API reconstroem o mesmo progresso sem uma tabela nova. O marco
   dos quinze jogos libera `special-minigame-lights`; o do Desafio libera `back-minigame-sash`. Nenhum marco
   envolve doação, compra ou tempo online.
5. **Interface calma.** As fichas de texto viram cartões com desenho próprio por jogo; há placar de movimentos e
   tentativas, dificuldade lembrada neste navegador, pausa, sino de vitória e um resumo pós-vitória com o XP e as
   ações "Jogar novamente" e "Voltar à Vila". Os sons são procedurais e respeitam o interruptor de som existente.

## Consequências

- O manifesto canônico passa de 484 para 502 entradas e de 11.400 para 12.095 XP (14 missões rápidas e 4 marcos);
  sem as três entradas do ramo, 12.010. O teto de nível calculado sobe para 9 sem o catálogo de missões e 14 com
  ele; os três requisitos de terreno continuam alcançáveis sem doar.
- Nenhuma migration, coluna ou tabela nova. `KNOWN_EVENTS` aceita `win`, `win-calma`, `win-normal` e
  `win-desafio` para as missões de brincar; ids desconhecidos continuam `400`.
- O catálogo unido de cosméticos passa a 162 entradas (112 gratuitas e 50 pagas), com os dois itens novos no fim
  dos respectivos slots para preservar os índices da presença.
- Os marcos dos livros continuam sem contador no cliente; esta decisão só liga os marcos de minijogo.

## Adendo (2026-11-30)

A [IMPL-0039](0039-minigame-depth-and-difficulty-xp.md) acrescenta três jogos de lógica completos e aprofunda a
Oficina, a Balança e as Lanternas, sem mudar os ids, os títulos ou os valores de XP desta decisão. O catálogo passa a
dezoito jogos, o manifesto a 516 entradas e 12.585 XP e o teto de nível a 13 sem o catálogo de missões e 19 com ele.
Os quatro marcos desta decisão continuam com os mesmos ids, limiares, XP e recompensas.
