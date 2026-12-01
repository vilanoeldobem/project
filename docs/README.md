# Documentação técnica — Vila Noel do Bem

> **Status:** Implementado (0.9.0) · **Versão do software:** 0.9.0 · **Schema D1:** v15 em produção (v17 no código) ·
> **Atualizado em:** 2026-11-30
> **Fonte de verdade:** código em `apps/` (`client`, `api`, `server`, `site`, `dash`), `packages/shared/` e `migrations/`;
> produto em `vilanoeldobem/docs`

Organizada segundo [Diátaxis](https://diataxis.fr/): cada documento responde a um tipo de pergunta.

| Tipo | Pergunta | Onde |
|---|---|---|
| Tutorial | "Como começo?" | [`getting-started.md`](getting-started.md) |
| Guia (how-to) | "Como faço X?" | [`guides/`](guides/) |
| Referência | "Como exatamente funciona X?" | [`reference/`](reference/) |
| Explicação | "Por que é assim?" | [`explanation/`](explanation/), [`decisions/`](decisions/README.md) |
| Especificação | "O que o produto deve ser?" | [`specs/`](specs/README.md) → repositório de documentação |
| Registro | "O que foi entregue e como?" | [`implementation/`](implementation/) |

## Índice

**Tutorial**
- [getting-started.md](getting-started.md) — instalar, rodar a Vila localmente (jogo, API com D1 e servidor), verificar.

**Guias**
- [guides/development.md](guides/development.md) — ciclo de desenvolvimento, gates, receitas, checklist de PR.
- [skills/manual-da-marca-skill.md](skills/manual-da-marca-skill.md) — roteiro genérico para manual da marca (**PROPOSTA**; não é o manual oficial da Vila).
- [guides/deploy.md](guides/deploy.md) — publicar os Workers na Cloudflare (conta do projeto), D1 remoto, rollback; painel administrativo; arquivos de ONG no R2.
- [guides/staging-database.md](guides/staging-database.md) — banco D1 de homologação: acesso, migrations, backup e recuperação.

**Referência**
- [reference/architecture.md](reference/architecture.md) — apps, subdomínios, componentes, limites entre apps.
- [reference/api.md](reference/api.md) — rotas da API (`api.*`) e do servidor de tempo real (`server.*`), CORS e erros.
- [reference/environment.md](reference/environment.md) — hora real de São Paulo, clima procedural, efeitos e presets.
- [reference/display-boards.md](reference/display-boards.md) — placas da Vila (PROPOSTA): quatro formatos, tamanho das artes e como prepará-las.
- [reference/quests.md](reference/quests.md) — missões narrativas `quests-v1` (PROPOSTA): estados, eventos, flags, NPCs, painel de doação e portão da casa publicada.
- [reference/quests-v2.md](reference/quests-v2.md) — saga das Longas Noites (PROPOSTA, desligada): runtime, 10 livros, epílogo/pós-jogo, minijogos, marcos e lacunas.
- [reference/shop.md](reference/shop.md) — lojas fechadas, provador gratuito, skins completas pagas e o fluxo Pix (IMPL-0040).
- [reference/storage.md](reference/storage.md) — schema D1, migrations, estados; arquivos de ONG e skins no R2.
- [reference/versioning.md](reference/versioning.md) — SemVer, schema, changelog e release.
- [reference/releases.md](reference/releases.md) — registro de cada publicação em produção: commit, hosts, schema, R2, bandeiras e conferências.

**Explicação**
- [explanation/design-principles.md](explanation/design-principles.md) — princípios e onde aparecem no código.
- [explanation/domain-model.md](explanation/domain-model.md) — entidades, invariantes, glossário.
- [decisions/README.md](decisions/README.md) — ADRs `IMPL-NNNN` e [perguntas abertas](decisions/open-questions.md).

**Registro**
- [implementation/slice-01-report.md](implementation/slice-01-report.md) — entrega da 0.1.0.
- [implementation/ngo-files-reconciliation-report.md](implementation/ngo-files-reconciliation-report.md) — conciliação de arquivos, galeria e respostas às revisões.
- [implementation/progress-persistence-report.md](implementation/progress-persistence-report.md) — persistência concorrente e correção do progresso divergente ao entrar na conta.
- [implementation/ngo-withdrawal-report.md](implementation/ngo-withdrawal-report.md) — retirada de ONG publicada (PROPOSTA, desligada): porte para o fluxo canônico e respostas à revisão.
- [implementation/story-v2-legal-review.md](implementation/story-v2-legal-review.md) — revisão jurídica e de conteúdo da saga v2 (checklist, não parecer).

## Status por área (2026-11-26)

| Área | Status | Referência |
|---|---|---|
| Apps separados (client, api, server, site, dash) e subdomínios | Em produção; último deploy em 2026-11-14, 0.5.0 ([releases](reference/releases.md)) (IMPL-0009) | [architecture](reference/architecture.md) |
| Praça 3D, avatar, câmera | Parcial (estudo de câmera, G12) | [architecture](reference/architecture.md) |
| Vila de inverno com a neve como detalhe, dia/noite real, clima compartilhado | Implementado — vila nevada confirmada em 2026-11-09 (OQ-07) e neve reduzida a detalhe em 2026-11-19, com ruas escuras e clima v2 (IMPL-0030, PROPOSTA); DEC pendente (IMPL-0006, G16) | [environment](reference/environment.md) · [0030](decisions/0030-thawed-village-and-readable-streets.md) |
| Terrenos e casas de ONG | Parcial — candidatura e análise implementadas, desligadas em produção (IMPL-0011) | [api](reference/api.md#candidatura-de-ong-p12-dec-015-dec-037) |
| Logo e documentos de ONG (R2) | Implementado, desligado em produção (`NGO_FILES_ENABLED`); bucket criado em 2026-11-14, vazio; lista de documentos PENDENTE (PEN-019, OQ-12) (IMPL-0017) | [api](reference/api.md#arquivos-da-candidatura-impl-0017) · [storage](reference/storage.md#5-arquivos-no-r2-impl-0017) |
| Retirada de ONG publicada | Implementado como PROPOSTA, desligado em produção e homologação (`NGO_WITHDRAWAL_ENABLED`); política PENDENTE (OQ-14) (IMPL-0020) | [api](reference/api.md#retirada-administrativa-de-ong-publicada-impl-0020-proposta) · [0020](decisions/0020-ngo-publication-withdrawal.md) |
| Administrador e moderação | Papéis geridos pela API e remoção de logo por administrador implementados (valem com as contas ligadas); bloqueio de conta e remoção de visitante de uma sala implementados como PROPOSTA, desligados em produção e homologação (`ACCOUNT_BLOCK_ENABLED`, `PRESENCE_MODERATION_ENABLED`); política de sanções PENDENTE (OQ-11); telas do painel e do jogo implementadas (IMPL-0021) | [api](reference/api.md#papéis-impl-0021) · [0021](decisions/0021-administrator-role-and-moderation.md) |
| Expansão da Vila: praça maior, lojas, placas e terrenos residenciais | Layout, cena e leitura pública implementados como PROPOSTA; posse de terrenos desligada em produção e homologação (`RESIDENTIAL_PLOTS_ENABLED`); migration 0012 aplicada em produção em 2026-11-14; política PENDENTE (OQ-17, OQ-18, OQ-19) (IMPL-0024) | [architecture](reference/architecture.md#24-plano-da-vila-impl-0024-proposta) · [api](reference/api.md#get-residential-plots) · [0023](decisions/0024-village-expansion-and-zoning.md) |
| A Vila em quatro anéis: 80 % para ONGs, prédios cívicos, parques e placas | Implementado como PROPOSTA (IMPL-0031): 97 terrenos de ONG e 23 casas, 11 prédios cívicos como cenário, 3 parques, 2 praças e 37 placas com o tamanho das artes definido; migration 0015 **não aplicada em produção**; planta final, placas e prédios PENDENTES (OQ-18, OQ-19, OQ-22) | [architecture](reference/architecture.md) · [display-boards](reference/display-boards.md) · [0031](decisions/0031-village-rings-zoning-civic-buildings-and-boards.md) |
| Casa da ONG em cinco níveis conforme as doações | Implementado como PROPOSTA, desligado em produção e homologação (`NGO_LEVELS_ENABLED`; depende de `DONATIONS_ENABLED`); política PENDENTE (OQ-23) (IMPL-0032) | [api](reference/api.md#get-lots) · [0032](decisions/0032-ngo-building-levels.md) |
| Vida na Vila: personagens e animais que andam | Implementado como PROPOSTA, visível (sem dado, rota nem mensagem novos); elenco, nomes, rotinas e falas PENDENTES do dono do produto (OQ-20) (IMPL-0025) | [architecture](reference/architecture.md#25-vida-na-vila-impl-0025-proposta) · [content](reference/content.md) · [0025](decisions/0025-village-life.md) |
| Contas (P13, link mágico) | Implementado, desligado em produção até a revisão LGPD / ECA Digital (IMPL-0011) | [api](reference/api.md#contas-impl-0011) |
| Skins completas pagas | Implementado (IMPL-0040): cinco skins nativas, upload no painel e Pix pela AbacatePay; flags ligadas em produção/homologação, mas a vitrine exige contas e a migration 0017 **não aplicada em produção**; catálogo administrativo e direito no servidor | [shop](reference/shop.md) · [api](reference/api.md#skins-completas-impl-0040) · [0038](decisions/0040-paid-full-body-skins.md) |
| Painel administrativo (`apps/dash`, `dash.*`) | Publicado em 2026-11-12, contas desligadas (IMPL-0015): análise de ONGs, terrenos, auditoria, contas, sistema; doações, indicadores e documentos só como avisos | [architecture](reference/architecture.md#11-painel-administrativo-appsdashsrc) |
| Missões e XP | Parcial (local; no servidor só com conta); missões sempre ligadas (IMPL-0037), conteúdo PROPOSTA (PEN-025); a saga v2 tem 516 entradas/12.585 XP, dezoito minijogos com XP de brincar e seis marcos de domínio; lacunas de marcos de livro e props de estado | [quests](reference/quests.md) · [quests-v2](reference/quests-v2.md) · [domain-model](explanation/domain-model.md) |
| Doações | Não implementado (bloqueado, IMPL-0002) | [0002](decisions/0002-donations-disabled-until-partner-contract.md) |
| Chat, avatar, skins, badges | Planejado | [ROADMAP](../ROADMAP.md) |

## Convenções desta documentação

- Documentação em pt-BR; código, comandos e saídas em inglês; conversa com agentes em inglês ([IMPL-0004](decisions/0004-english-code-portuguese-docs.md)).
- Todo documento começa com o bloco **Status / Versão / Atualizado em / Fonte de verdade**.
- Status de funcionalidade: *Implementado*, *Parcial*, *Planejado (marco)*, *Não implementado*. Nunca descrever como
  existente algo que só está na especificação.
- Código e documento divergentes: o código vence e o documento é corrigido no mesmo PR.
- Citações: decisões do produto `DEC-NNN`, pendências `PEN-NNN`, propostas `PRP-NNN` (repositório de
  documentação); ADRs deste repositório `IMPL-NNNN`; perguntas abertas `OQ-NN`.
