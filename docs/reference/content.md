# Conteúdo procedural (voxels gerados por semente)

> **Status:** Fases 0–5 implementadas (núcleo, galeria, adereços, casas, moradores, animais, cosméticos; itens de quest: 5 de 5 da PROPOSTA `quests-v1`) · **Atualizado em:** 2026-11-11
> **Fonte de verdade:** `apps/client/src/scene/gen/`, testes em `gen.test.ts`
> ([IMPL-0010](../decisions/0010-seeded-procedural-voxel-content.md))

## 1. Regras

- **Determinístico.** Cada gerador é uma função pura `(semente) → modelo`. Mesma semente, mesmo modelo, em qualquer
  aparelho e no servidor. Sem `Math.random` (um teste varre o código), sem relógio.
- **Por partes.** Receita de peças reutilizáveis (`parts.ts`: caixa, paredes, disco, neve no topo, rotação) e
  escolhas de paleta (`palette.ts`). Cores só da `PALETTE` ou de variações nomeadas dela (`shade`), nunca hex solto.
- **Mesmo renderizador.** Saída é `Voxel[]` inteiro, base em y = 0, pronta para `<Voxels>` (malha com AO, IMPL-0007).
  Papéis de material por cor: `emissive` (lâmpadas), `glow` (janelas), `sway` (folhagem).
- **Orçamento por categoria**, verificado em teste para 12 sementes de cada gerador.
- **Sem texto, logotipo ou marca** em nenhum modelo (placas são tábuas lisas). Nenhuma ONG, doador ou parceiro
  inventado.

## 2. Orçamentos

| Categoria | Voxels máx. | Faces máx. (após remoção) |
|---|---:|---:|
| Adereços (`props`) | 220 | 600 |
| Casas (`houses`) | 900 | 1.800 |
| Personagens (`characters`) | 160 | 420 |
| Animais (`animals`) | 140 | 380 |
| Cosméticos (`cosmetics`, por camada) | 40 | 140 |

## 3. Geradores

| Id | Nome | Categoria | Variação (por semente) | Máx. voxels / faces (8 sementes da galeria) |
|---|---|---|---|---|
| `gift` | Presente | props | papel (6 pares), padrão (listras, bolinhas, xadrez, liso), fita, laço, tamanho | 130 / 166 |
| `lantern` | Lanterna | props | moldura, altura do poste, largura, telhado, ponteira | 85 / 216 |
| `fence` | Cerca | props | tinta, comprimento, altura, estilo (trilhos, ripas, cruzada) | 49 / 166 |
| `sled` | Trenó | props | patins, assento, comprimento, encosto, carga | 80 / 250 |
| `mailbox` | Caixa de correio | props | cor, poste, altura, bandeira | 64 / 146 |
| `signpost` | Placa | props | 1–3 tábuas, direção, cores (sem texto) | 25 / 102 |
| `garland` | Guirlanda | props | comprimento, curvatura, lâmpadas, laços | 44 / 154 |
| `market-stall` | Barraca | props | toldo listrado, madeira, largura, mercadorias | 111 / 318 |
| `panettone-stand` | Barraca de panetone | props | toldo, madeira, largura (toque brasileiro) | 110 / 322 |
| `log-pile` | Pilha de lenha | props | casca e corte de cada tora, neve no topo (pegada fixa de 3,5 × 1,5 u; pátio da lenha, [IMPL-0024](../decisions/0024-village-expansion-and-zoning.md)) | 54 / 114 (12 sementes do teste) |
| `quest-reindeer-bell` | Sino do arreio | props | metal ouro/bronze, altura e largura da boca, tom da faixa, estilo do laço, orientação | 57 / 138 |
| `quest-lucky-charm` | Patuá da sorte | props | par de tecido, cordão, selo frontal, boca arrepiada, lado do raminho, orientação | 50 / 108 |
| `quest-ornament-crate` | Caixa de enfeites | props | madeira, profundidade, altura, combinação de bolas emissivas, topo, lado da neve | 68 / 156 |
| `quest-donation-panel` | Painel de doação global | props | madeira, largura, altura, moldura, guirlanda, lâmpada, orientação | 77 / 196 |
| `quest-story-page` | Página da história | props | largura, comprimento, dourado, lacre, borda enrolada, orientação | 47 / 130 |
| `quest-winter-sprig` | Ramo de pinheiro | props | par de tons de agulha, duas ou três bagas, lado das bagas, neve no topo, haste curta/longa, giro | 23 / 90 |
| `house` | Chalé | houses | planta 5×5 a 7×7, 1–2 andares, telhado (duas águas, quatro águas, chalé alpino), cores de parede/telhado/porta, parede lisa, em enxaimel, em tábuas ou em tijolos, base de pedra, venezianas, canteiro, varanda, guirlanda na porta, pingentes, neve só na cumeeira, chaminé de ardósia (âncora `chimney` = origem da fumaça) | ver `stats.json` |
| `house-dormer`, `house-townhouse`, `house-terrace` | Casa com água-furtada, sobrado, casa com terraço | houses | os arquétipos das casas residenciais (IMPL-0030, PROPOSTA): janela acesa sobre a porta; dois andares sob telhado baixo; laje com mureta, floreiras e um cômodo no terraço | ver `stats.json` |
| `civic-bank`, `civic-restaurant`, `civic-gym`, `civic-school`, `civic-cinema`, `civic-theatre`, `civic-supermarket`, `civic-hospital`, `civic-sleigh-station`, `civic-mall`, `civic-sports-hall` | Banco, Cantina, Academia, Escola, Cine, Teatro, Mercado, Hospital, Posto do Trenó, Galeria e Ginásio da Vila | civic | prédios cívicos ([IMPL-0031](../decisions/0031-village-rings-zoning-civic-buildings-and-boards.md), **PROPOSTA**, cenário): a semente (o id do lugar) escolhe só cores de parede, friso, telhado e toldo; a forma é fixa e bate com o colisor em `CIVIC` (`world.ts`). Sem texto, logo ou marca. Orçamento da categoria: 2 400 voxels, 1 800 faces | ver `stats.json` |
| `ngo-level-1` … `ngo-level-5` | Casa de ONG, níveis 1 a 5 | houses | a casa de um terreno de ONG ([IMPL-0032](../decisions/0032-ngo-building-levels.md), **PROPOSTA**): `ngoBuilding(semente, nível)` usa a semente do terreno em todos os níveis, então parede, telhado, porta e lado da chaminé são os mesmos; mudam a planta (5 × 5, 7 × 5, 7 × 7), os andares (1, 1, 2, 2, 3) e, nos níveis 4 e 5, a torre de pedra, as luzes e a estrela. Sem telhado alpino; interior preenchido; dentro de `HOUSE_ENVELOPE` | ver `stats.json` |
| `shop` | Loja de Natal | houses | cor das paredes, do friso, do telhado e da porta, toldo listrado, vitrine larga ou estreita, guirlanda; pegada fixa de 7 × 7 u, sem texto nem marca (PROPOSTA, IMPL-0024) | 287 / 496 (12 sementes do teste) |
| `villager` | Morador | characters | corpo (largura, altura), casaco, calça, botas, luvas, cachecol, chapéu (gorro, cartola, protetor de orelha, boné, nenhum), cabelo, tom de pele (4 variações nomeadas) | 128 / 266 |
| `reindeer` | Rena | animals | pelagem, galhada, arreio, nariz (raro: vermelho) | 124 / 294 |
| `dog` | Cachorro | animals | pelagem, manchas, porte, orelhas, coleira | 80 / 190 |
| `cat` | Gato | animals | pelagem, listras, cauda | 59 / 160 |
| `bird` | Passarinho | animals | plumagem (6 pares), cauda, topete | 30 / 78 |
| `rabbit` | Coelho | animals | pelagem, orelhas (em pé/caídas) | 62 / 140 |
| `owl` | Coruja (noite) | animals | penas (nevada ou marrom), olhos que brilham, tufos | 58 / 106 |
| `hat` | Chapéu (camada) | cosmetics | estilo (Noel, tricô, protetor de orelha, azevinho, cartola), cores | 14 / 42 |
| `scarf` | Cachecol (camada) | cosmetics | listras, ponta | 19 / 76 |
| `sweater` | Suéter (camada) | cosmetics | padrão (floco de neve, listras, zigue-zague, bolinhas), cores | 12 / 38 |

Na Vila: os presentes escondidos usam `gift` com a semente = id do presente (`gift-palm`, `gift-bench`,
`gift-street`). Cada terreno com ONG publicada recebe a casa de `ngoBuilding()` com a semente = id do terreno
(`plaza-01`…, `ring1-01`…) no nível que a API informa (nível 1 com a função desligada,
[IMPL-0032](../decisions/0032-ngo-building-levels.md)): a mesma casa para todos, sem nome, logo ou cor de marca; janelas acendem com a hora real de São Paulo (papel `glow`); a
fumaça sai da âncora `chimney`. A casa cabe em 5 voxels do centro do terreno (a varanda termina na borda da rua).
`house()` devolve também `solid`: os retângulos das paredes e da varanda, que viram os colisores do chalé
([IMPL-0016](../decisions/0016-click-navigation-and-colliders.md)).

Terrenos residenciais ([IMPL-0024](../decisions/0024-village-expansion-and-zoning.md), PROPOSTA): cada um recebe um
`house` com a semente = id do terreno (`premium-01`…) e as opções da sua faixa (`residence()` em
`apps/client/src/scene/villageModels.ts`): pegada fixa (7 × 7 com varanda, 7 × 5, 5 × 5 sem beiral), um andar,
sem telhado alpino e com a cumeeira ao longo da rua. Cada terreno sorteia ainda um **arquétipo** pela semente do
seu id (`archetypeOf()`, [IMPL-0030](../decisions/0030-thawed-village-and-readable-streets.md), PROPOSTA): chalé
clássico (metade dos terrenos), água-furtada, sobrado ou terraço, sempre com as paredes da faixa e até 9 voxels de
altura. Sem opções, `house()` desenha a forma da semente (os terrenos de ONG). A casa é cenário: nenhuma chaminé solta fumaça enquanto ninguém for dono;
`chimneyOf()` dá o topo da chaminé para quando houver lareira. As lojas usam `shop` com a semente = id da loja. As
peças que distinguem as faixas (muro, pilar, arbusto, cerca de ripas, cerca-viva, estaca, lenha) e a moldura da
placa são modelos fixos em `villageModels.ts`, não geradores.

Moradores e animais (PROPOSTA, [IMPL-0025](../decisions/0025-village-life.md); elenco final na OQ-20): 30
personagens numa tabela só (`LIFE_CAST` em `packages/shared/src/game/life.ts`), cada um com semente fixa. Os 3
moradores, o cachorro, o gato, os dois passarinhos, o coelho e a coruja que eram decoração (`CRITTERS`, que deixou
de existir) estão nela com a mesma semente e o mesmo boneco, e agora andam; somam-se Papai Noel, 3 duendes, 4
lojistas, o lenhador, mais 3 moradores, 3 visitantes da temporada, 2 renas em cercados, outro cachorro, outro gato
e 2 passarinhos de chão. O boneco de cada um vem dos geradores que já existiam (`villager`, `dog`, `cat`, `bird`,
`rabbit`, `owl`, `reindeer`), cortado em partes rígidas que giram em torno de um pivô
(`apps/client/src/scene/gen/cast.ts`); Papai Noel, duendes, lojistas, lenhador e visitantes são um morador com
fantasia. **Nenhum bloqueia o avatar** (dão passagem; ver a referência de arquitetura §2.5); "Menos movimento"
tira o balanço, e "Mostrar os moradores e os animais da Vila", nas configurações, esconde todos. A coruja só
aparece à noite e os passarinhos, de dia (hora de São Paulo). Os cinco NPCs de quest continuam parados, com
colisor e rótulo. Os adereços colocados no mapa (`PLACED_PROPS`) trazem a própria pegada (`solid`), inclusive as
cercas dos dois cercados das renas (`PADDOCKS`).
Animais pequenos não projetam sombra (economia de chamadas). Sem nomes nem rótulos. Os demais adereços ainda não têm lugar no mapa (layout é PEN-017/PEN-023).

Os cinco moradores das quests narrativas (`NPCS`; PROPOSTA `quests-v1`, PEN-025) usam o mesmo gerador `villager` com
semente igual ao `npc_id` (Baltazar, Dona Filó, Seu Nivaldo, Aurora, Dona Guida), bloqueiam o avatar com a pegada de
morador (cápsula de 1,5 × 0,9 u) e carregam um
rótulo curto de símbolo + nome (`?`, `!`, `...` ou o nome). O painel de leitura da doação global
(`quest-donation-panel`, semente `donation-panel`) fica em `DONATION_PANEL` `(4.6, 6.4)`, com um rótulo curto
"Doação global"; leva ao mesmo painel de doação da árvore (DEC-026). NPCs, atril, rótulos e obstáculos só existem com
as quests ligadas. Posições e rótulos são sugestões PROPOSTA; a copy diz
"ao sul" para o trenó e o trenó pequeno, que estão em `+z` na tela. Ver [quests.md](quests.md).

## 3b. Minijogos ancorados (IMPL-0038)

Os dezoito minijogos não criam geradores de voxels novos: cada um tem um anel de luz no chão, sem colisor, ao lado de um
cenário existente (lojas, prédios cívicos, parques, praças, o lago, a feira e o balcão do correio). O anel é desenhado
numa malha agregada, a ação contextual única do HUD abre o jogo e a tabela de lugares é `minigame-sites.ts`; a lista
com anfitrião e categoria está em [quests-v2.md](quests-v2.md#8-minijogos-ancorados-impl-0038).

## 4. Cosméticos do avatar e o provador P08 (PROPOSTA)

O catálogo unido tem 162 entradas (112 gratuitas e 50 pagas), incluindo dois itens gratuitos de minijogo em `special` e `back`. Catálogo e regras em `packages/shared/src/game/cosmetics.ts`; modelos de voxels em
`apps/client/src/scene/gen/cosmetics.ts`. A prancha P08 fixa **dez categorias**: capacete, blusa, calça, vestido,
sapato, costas, rosto, mão esquerda, mão direita e especial. São **100 entradas** (80 gratuitas e 20 pagas), com 94
modelos e seis estados "sem item". O padrão de cada slot é o primeiro item, e o visual escolhido fica neste navegador
em `vila.look.v2` (o `vila.look.v1` é migrado uma vez: `hat`→`helmet`, `sweater`→`blouse`; `scarf`/`palette` saem).

| Categoria | Loja do provador | Itens | Como libera |
|---|---|---:|---|
| Capacete | Ateliê de Enfeites | 10 | 1 padrão, 7 por missão ou nível 2, 2 pagos |
| Costas | Ateliê de Enfeites | 10 | 1 "sem item", 7 por missão ou nível 2, 2 pagos |
| Rosto | Ateliê de Enfeites | 10 | 1 "sem item", 7 por missão ou nível 2, 2 pagos |
| Blusa | Alfaiataria de Inverno | 10 | 1 padrão, 7 por missão ou nível 2, 2 pagos |
| Calça | Alfaiataria de Inverno | 10 | 1 padrão, 7 por missão ou nível 2, 2 pagos |
| Vestido | Alfaiataria de Inverno | 10 | 1 "sem item", 7 por missão ou nível 2, 2 pagos |
| Sapato | Alfaiataria de Inverno | 10 | 1 padrão, 7 por missão ou nível 2, 2 pagos |
| Mão esquerda | Oficina de Brinquedos | 10 | 1 "sem item", 7 por missão ou nível 2, 2 pagos |
| Mão direita | Oficina de Brinquedos | 10 | 1 "sem item", 7 por missão ou nível 2, 2 pagos |
| Especial | Empório da Lareira | 10 | 1 "sem item", 7 por missão ou nível 2, 2 pagos |

Regras: os itens gratuitos liberam só por missão ou nível (derivado do progresso; regras de XP inalteradas); todos são
alcançáveis sem doar e nenhum se liga à missão de doação. Um vestido repõe blusa e calça nos padrões; vestir blusa ou
calça tira o vestido. O aviso de missão resume a leva de itens novos em vez de listar todos. Não há compra, sorteio,
recompensa por tempo online nem contagem regressiva.

O painel de cada loja abre o **provador** (P08/IMPL-0027): categorias daquela loja, retrato com prévia, dez cartões por
categoria, "Em uso", o requisito exato dos itens fechados, "Equipar", o inventário ("No inventário: X de 80 visuais
gratuitos") e "Só o que eu tenho". A loja continua **fechada** e nada é vendido; o provador é grátis. As 20 prévias
pagas do catálogo ficam **ocultas** até a PEN-022 (decisão de 14/11/2026, `SHOW_PAID_PREVIEWS = false`): oito cartões
gratuitos por categoria, sem selo "Pago", "Ver compra" ou texto de compra; a presença recusa um visual com item pago.
As **skins completas** são um catálogo separado (IMPL-0040): cinco personagens inteiros pagos, vendidos por Pix pela
AbacatePay na aba Aparência, com direito no servidor e checkout real; não são camadas de dez slots e não mudam a regra
acima. O teste da
P08 é `apps/client/scripts/verify-shop.mjs`. Os geradores `hat`/`scarf`/`sweater` da tabela da seção 3 são só da galeria de
desenvolvimento; o catálogo usa os modelos explícitos desta seção.

O visual viaja pela presença (IMPL-0008) como um código compacto de ids do catálogo (IMPL-0027): os outros visitantes
veem o que cada um veste. Todos os avatares remotos são desenhados numa malha só: 3 chamadas no total (cena, sombra e
sombra de contato), com qualquer combinação de visuais na sala.

## 5. Testes (contrato de todo gerador)

Determinismo por semente · orçamento · ≥ 6 variantes distintas em 12 sementes · coordenadas inteiras · base em
y = 0 · hash de saída para sementes fixas em snapshot (`__snapshots__/gen.test.ts.snap`): mudar a arte aparece
como diff a revisar (`vitest -u` depois de revisar na galeria).

## 6. Galeria (só desenvolvimento)

`?gallery` (localhost ou build de desenvolvimento) mostra cada categoria em 8 sementes girando, com voxels/faces
máximos contra o orçamento e custo de renderização. `?gallery&cat=props` abre uma categoria.
`node apps/client/scripts/gallery.mjs http://localhost:8799 [categoria…]` fotografa; `verify.mjs` também.

## Ver também

[IMPL-0010](../decisions/0010-seeded-procedural-voxel-content.md) · [IMPL-0007](../decisions/0007-voxel-mesher-fixed-step-simulation.md) ·
[architecture.md](architecture.md)

## Modelos dos anéis que não são geradores com semente (IMPL-0031, PROPOSTA)

Em `apps/client/src/scene/villageModels.ts`, com o colisor de cada um ao lado da colocação em
`packages/shared/src/game/world.ts` (`SITE_PROP_SOLID`, `BOARD_SOLID`):

| Modelo | Onde aparece | Colisor |
|---|---|---|
| `bandstand()` | coreto de cada parque (5 × 5 u, telhado em degraus) | caixa 5 × 5 |
| `fountain()` | fonte de cada praça (bacia redonda de 5 u, voxels de 0,5 u) | caixa 5 × 5 de cantos arredondados |
| `outdoorFrame()` | moldura do outdoor: painel de 8 × 4 u num mastro | o mastro (1 × 1) |
| `screenFrame(base)` | fundo escuro do telão: num mastro (praças) ou em duas pernas sobre um telhado de altura `base` | o mastro; nenhum no telhado |
| `lawnSign()` | placa de jardim de 2 × 1,5 u em duas estacas (voxels de 0,5 u) | caixa 2,2 × 0,6 |
| `dressingModel("hedge")` | sebe entre dois terrenos de ONG vizinhos de um anel (`LOT_DRESSING`) | a pegada da sebe |

Bancos e postes dos parques e das praças reutilizam `bench()` e `lamp()` da praça central; o pinheiro de cada
parque entra na lista `PINES` e balança com os outros. Nenhuma placa gira: todas ficam de frente para a câmera.
Tamanho das artes de cada formato de placa: [display-boards.md](display-boards.md).

