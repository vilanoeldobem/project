# Decisões técnicas (ADRs)

> **Status:** Índice de decisões técnicas · **Atualizado em:** 2026-11-23
> **Fonte de verdade:** este diretório; decisões de produto em `vilanoeldobem/docs/docs/decisions/registro-de-decisoes.md`

## Como funciona

- Formato MADR simplificado. Arquivo `NNNN-titulo-kebab.md`, id `IMPL-NNNN` sequencial, nunca reutilizado.
- O namespace `IMPL-` é distinto das decisões de produto (`DEC-`), pendências (`PEN-`) e propostas (`PRP-`) do
  repositório de documentação. ADRs técnicos **não** decidem produto: quando dependem de uma decisão de produto,
  citam o `DEC-`/`PEN-` e, se ela não existe, registram a pergunta em [open-questions.md](open-questions.md).
- Seções fixas: Contexto, Decisão, Alternativas consideradas, Consequências, Relacionados.
- Cabeçalho: **Status**, **Data**, **Fontes**.
- Status: **Aceita (versão, data)** · **Proposta — a validar** · **Pendente do dono** · **Substituída por IMPL-NNNN**.
- Uma decisão nunca é editada para mudar de sentido: uma nova a substitui e a antiga tem o status atualizado.
  Complementos entram como **Adendo (AAAA-MM-DD)** no fim.

## Índice

| ADR | Título | Status |
|---|---|---|
| [IMPL-0001](0001-stack-react-threejs-cloudflare.md) | Stack: React + Three.js (react-three-fiber) + Cloudflare | Proposta — a validar (G11) |
| [IMPL-0002](0002-donations-disabled-until-partner-contract.md) | Doações desabilitadas até contrato da parceira e provedor | Aceita (0.1.0, 2026-11-08) |
| [IMPL-0003](0003-cloudflare-workers-static-assets-d1.md) | Um Worker com Static Assets + D1, monorepo pnpm | Aceita (0.1.0, 2026-11-08) |
| [IMPL-0004](0004-english-code-portuguese-docs.md) | Código e conversa com agentes em en-US; documentação em pt-BR | Aceita (0.2.0, 2026-11-08) |
| [IMPL-0005](0005-public-site-and-domains.md) | Site público em `apps/site` e domínios `www` / `app` | Aceita (0.3.0, 2026-11-08) |
| [IMPL-0006](0006-christmas-environment-real-time-procedural-weather.md) | Ambiente natalino: hora real de SP, clima procedural, vila nevada | Proposta — a validar (arte confirmada, OQ-07) |
| [IMPL-0007](0007-voxel-mesher-fixed-step-simulation.md) | Malha de voxels com AO, simulação em passo fixo, eventos de jogo | Proposta — a validar (G12) |
| [IMPL-0008](0008-multiplayer-presence-durable-objects.md) | Multiplayer de presença com Durable Objects e WebSocket | Aceita (2026-11-10, em produção) |
| [IMPL-0009](0009-split-client-api-server-shared.md) | Separar cliente, API e servidor em apps e subdomínios | Aceita (2026-11-10, em produção) |
| [IMPL-0010](0010-seeded-procedural-voxel-content.md) | Conteúdo voxel procedural por semente (geradores, orçamentos, galeria) | Proposta — fases 0–5 implementadas |
| [IMPL-0011](0011-accounts-magic-link-ngo-review.md) | Contas, link mágico, candidatura e análise de ONGs | Proposta — implementada, desligada em produção (`ACCOUNTS_ENABLED`); item 4 substituído por IMPL-0012; concessão de papel (item 8) revista por IMPL-0021 |
| [IMPL-0012](0012-resend-transactional-email.md) | E-mail transacional pelo Resend | Aceita (2026-11-11) — implementada; aguarda chave e domínio verificado |
| [IMPL-0013](0013-quests-v1-runtime.md) | Runtime das quests `quests-v1`: máquina de estados e gravação só de transições válidas (as bandeiras foram removidas pela IMPL-0037) | Proposta, substituída em parte pela IMPL-0037 (missões sempre ligadas e em paralelo); concorrência e confirmação de eventos revistas em IMPL-0019; conteúdo PROPOSTA (PEN-025) |
| [IMPL-0014](0014-realtime-idle-timeout.md) | Limite de inatividade na presença (desconectar quem está ausente) | Proposta — implementada, a validar (padrão de 5 min; em produção desde 2026-11-12) |
| [IMPL-0015](0015-dash-backoffice-app.md) | Painel administrativo em app e subdomínio próprios (`apps/dash`, `dash.*`) | Aceita (2026-11-11) — em produção desde 2026-11-12 (contas desligadas); menu PROPOSTA; concessão de papel e regra "só no painel" revistas por IMPL-0021 |
| [IMPL-0016](0016-click-navigation-and-colliders.md) | Navegação por clique com desvio de obstáculos e colisores medidos pelo que é desenhado | Proposta — implementada, a validar (layout do mundo segue PROPOSTA, PEN-017) |
| [IMPL-0017](0017-ngo-files-r2.md) | Arquivos das candidaturas de ONG no R2 (logo e documentos) | Proposta — implementada, desligada em produção (`NGO_FILES_ENABLED`); bucket criado em 2026-11-14, vazio; lista de documentos PENDENTE (PEN-019) |
| [IMPL-0018](0018-ngo-files-reconciliation.md) | Conciliação de logo/documentos e galeria sobre o fluxo do PR #32 | Proposta — implementada, sem ativação; conciliação de arquivos e galeria |
| [IMPL-0019](0019-progress-concurrency-and-acknowledgment.md) | Concorrência e confirmação da persistência de progresso | Proposta — implementada, bandeiras inalteradas |
| [IMPL-0020](0020-ngo-publication-withdrawal.md) | Retirada administrativa da publicação de ONG: registro aditivo, leituras públicas pelo terreno | Proposta — implementada, desligada em produção e homologação (`NGO_WITHDRAWAL_ENABLED`); política PENDENTE (OQ-14), missões na OQ-09 |
| [IMPL-0021](0021-administrator-role-and-moderation.md) | Papel de administrador e moderação: dois papéis, login próprio do painel, papéis geridos pelo painel, exceção de moderação dentro do jogo, bloqueio de conta e remoção de visitante de uma sala | Aceita (2026-11-12) para papéis, login do painel, gestão de papéis e exceção no jogo; Proposta — implementada, desligada em produção e homologação para o bloqueio de conta (`ACCOUNT_BLOCK_ENABLED`; política PENDENTE, OQ-11) e a remoção de visitante (`PRESENCE_MODERATION_ENABLED`) |
| [IMPL-0022](0022-immersive-entry-and-game-menu.md) | Chegada sem tela de boas-vindas, HUD sem botões de zoom e sem a marca, menu do jogo no Esc | Proposta — implementada, a validar (PROPOSTA do responsável técnico; ratificação na OQ-16) |
| [IMPL-0023](0023-donations-abacatepay.md) | Doações Pix com split e conciliação pela AbacatePay (global e por ONG), Título creditado uma vez | Proposta — implementada, desligada em produção e homologação (`DONATIONS_ENABLED`); depende de PEN-004, PEN-006 e PEN-026 |
| [IMPL-0024](0024-village-expansion-and-zoning.md) | Expansão da Vila e zoneamento: plano único, fachada de ONGs, três faixas residenciais, lojas e placas como marcadores, regra de vista para a árvore | Proposta — fase 1 implementada; posse de terrenos desligada em produção e homologação (`RESIDENTIAL_PLOTS_ENABLED`); política PENDENTE (OQ-17, OQ-18, OQ-19) |
| [IMPL-0025](0025-village-life.md) | Vida na Vila: 30 personagens e animais que andam, posição como função pura do relógio compartilhado (nada passa pelo servidor de tempo real), sem colisor e com reação local limitada, falas fixas sem IA, elenco inteiro numa chamada de desenho | Proposta — fase 3 implementada, visível; elenco, nomes, rotinas e falas PENDENTES do dono do produto (OQ-20) |
| [IMPL-0026](0026-boards-ui-and-character-appearance.md) | As pranchas P01–P15 no jogo: barra com a marca e quatro caminhos (substitui em parte a IMPL-0022), folhas de tela, telas de convite/catálogo/mapa/badges e aparência do personagem local ao navegador | Proposta — implementada, a validar; chat, emoji, itens pagos e demais telas dependentes de decisão não entram |
| [IMPL-0027](0027-cosmetic-shop-wardrobe.md) | O provador P08: dez categorias, 100 itens (80 gratuitos e 20 pagos), inventário derivado do progresso, prévia e equipar; a loja fechada abre o provador e o look vai compacto na presença | Proposta — D20 implementado, a validar; a compra paga (D21) fica fora, bloqueada por PEN-022 |
| [IMPL-0028](0028-donation-durable-intent.md) | Intenção durável da cobrança Pix (gravada antes do provedor, chave de idempotência do cliente), eventos do webhook em espera até a doação existir, visão do operador e limite de abuso | Proposta — implementada, desligada em produção e homologação (`DONATIONS_ENABLED`); idempotência do lado da AbacatePay PENDENTE; migration 0013 não aplicada no remoto |
| [IMPL-0029](0029-brand-logo-in-the-apps.md) | Logotipo da marca em teste nas três aplicações: site (cabeçalho, rodapé e compartilhamento), jogo (carregamento e barra do HUD), painel (entrada e cabeçalho) e favicon com a estrela | Aceita (2026-11-18) — aplicação do logotipo em teste; logo final **PENDENTE** (PEN-016); decisão 3 da IMPL-0005 substituída quanto ao logotipo |
| [IMPL-0030](0030-thawed-village-and-readable-streets.md) | Vila com menos neve (neve como detalhe, clima v2 com céu limpo mais frequente), ruas escuras com meio-fio e cruzamentos calçados, casas residenciais com quatro arquétipos | Proposta — implementada, a validar; direção de arte pedida pelo responsável técnico em 2026-11-19; DEC **PENDENTE** (G16, OQ-07, PEN-012) |
| [IMPL-0031](0031-village-rings-zoning-civic-buildings-and-boards.md) | A Vila em quatro anéis zoneados (raio 99 u): 97 terrenos de ONG e 23 casas (80/20), 11 prédios cívicos como cenário (Posto do Trenó no lugar do posto de gasolina), parques e praças, 37 placas em quatro formatos com o tamanho das artes definido; migration 0015 | Proposta — implementada, a validar; pedido do responsável técnico em 2026-11-19; planta final, placas e prédios **PENDENTES** (OQ-17, OQ-18, OQ-19, OQ-22); 0015 não aplicada no remoto |
| [IMPL-0032](0032-ngo-building-levels.md) | Casa da ONG em cinco níveis conforme o total confirmado das doações: `ngo_level` em `GET /lots` (só o nível, nunca o valor), cinco construções com as cores da própria ONG, bandeira `NGO_LEVELS_ENABLED` | Proposta — implementada, desligada em produção e homologação (`NGO_LEVELS_ENABLED`, e depende de `DONATIONS_ENABLED`); política **PENDENTE** (OQ-23) |
| [IMPL-0033](0033-block-look.md) | Visual de blocos: luz por face, tom por bloco e aresta fina de cada bloco no shader (`aFace`), sem triângulo ou chamada a mais; a grade dos modelos não muda | Aceita — implementada |
| [IMPL-0034](0034-authenticated-pix-issuance.md) | Conta válida para emitir Pix e recuperação de intenções anônimas anteriores | Proposta da #65, recuperada para revisão local |
| [IMPL-0035](0035-greedy-meshing-refined-buildings-ground-detail.md) | Malha gulosa, visual de blocos por pixel (`aGrid`), prédios refinados em blocos de um terço e detalhes no chão, dentro do orçamento de render | Aceita — implementada |
| [IMPL-0036](0036-isolated-staging.md) | Homologação isolada do cadastro de ONG: cinco Workers e hosts irmãos, build `staging` com assets próprios, D1 próprio, analytics desligado, limite só no login, publicação manual pelo operador | Aceita — implementada (issue #65, PR #112); publicação e ativação **PENDENTES** (LGPD/ECA, remetente, acesso dos testadores, operador) |
| [IMPL-0037](0037-parallel-quests-and-mission-journal.md) | Missões em paralelo, sem bandeira; Caderno de Missões com cartões e cadeias recolhíveis; HUD com rastreador e ícones vetoriais; elenco com assento nos anéis 1 a 4 | Aceita — implementada (2026-11-26, pedido do responsável pelas missões); conteúdo continua **PROPOSTA** (PEN-025) |
| [IMPL-0038](0038-village-minigame-catalog-and-play-xp.md) | Quinze minijogos ancorados em lugares e anfitriões da Vila, XP de primeira vitória na trilha `play`, quatro marcos de domínio liquidados pelo motor e dois cosméticos gratuitos | Aceita — implementada (2026-11-30, pedido do responsável técnico); catálogo e falas **PROPOSTA** |
| [IMPL-0039](0039-minigame-depth-and-difficulty-xp.md) | Minijogos completos: três jogos de lógica novos (grade, torres e nonograma), três jogos da Vila aprofundados e XP por dificuldade nos jogos novos | Aceita — implementada (2026-11-30, pedido do responsável técnico); catálogo, nomes e textos **PROPOSTA**; XP da opção B aprovado |
| [IMPL-0040](0040-paid-full-body-skins.md) | Skins completas premium: seis segmentos e anexos animados, catálogo separado, upload no dash, Pix pela AbacatePay, direito no servidor e presença própria | Aprovada pelo dono em 2026-11-30; implementação local em 2026-11-30; o checkout real depende de contas, secrets do provedor e deploy aprovado |

Perguntas que só o dono do produto responde: [open-questions.md](open-questions.md).
