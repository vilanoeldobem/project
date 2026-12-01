# Armazenamento (D1 e R2)

> **Status:** Implementado, contas desligadas em produção · **Versão do software:** 0.5.0 · **Schema D1 no código:** v16 ·
> **Atualizado em:** 2026-11-19
> **Fonte de verdade:** `migrations/`, `apps/api/wrangler.jsonc`, `apps/api/src/{auth,session,progress,ngo,admin,files,ngo-photos,media-storage,ngo-withdrawal,account-moderation,presence-moderation,donations,abacatepay}.ts`

Banco D1 `vilanoeldobem`, binding `DB`, ligado só ao Worker da API (`apps/api`,
[IMPL-0009](../decisions/0009-split-client-api-server-shared.md)). Versão do schema = número da última migration
(**v15 no último registro de produção**: `0004` a `0012` aplicadas no deploy da 0.5.0, a `0013` em 2026-11-15, depois da
0.6.0, e a `0014` e a `0015` na publicação da 0.7.0, em 2026-11-20 02h37 UTC; ver [releases.md](releases.md). As
tabelas da `0013` e a coluna da `0014` só são lidas pelas rotas de doação, desligadas). O histórico aplicado identifica o schema real e
deve corresponder ao código publicado. Migrations locais: `pnpm db:migrate:local`; remotas: `pnpm --filter @vila/api db:migrate:remote`
(com autorização).

Arquivos das candidaturas de ONG (logo e documentos) ficam fora do D1, num bucket R2 privado: ver
[§ 5](#5-arquivos-no-r2-impl-0017).

## 1. Migrations

| Arquivo | Conteúdo |
|---|---|
| `0001_initial.sql` | tabelas `ongs` (nome antigo), `lots`, `audit_events` e índices |
| `0002_seed_lots.sql` | 8 terrenos `praca-01..08` disponíveis (estrutura do mundo, não dados fictícios) |
| `0003_english_schema.sql` | nomes em inglês: `ongs` → `ngos`, `ong_id` → `ngo_id`, estados e ids (`praca-NN` → `plaza-NN`); dados migrados ([IMPL-0004](../decisions/0004-english-code-portuguese-docs.md)) |
| `0004_accounts_ngo_applications.sql` | contas (`users`), links (`login_tokens`), `sessions`, `progress_events` e colunas da candidatura em `ngos` ([IMPL-0011](../decisions/0011-accounts-magic-link-ngo-review.md)) |
| `0005_one_active_application.sql` | índice único parcial: no máximo uma candidatura ativa por pessoa (`submitted`, `under_review`, `changes_requested`, `published`) |
| `0006_ngo_files.sql` | tabela `ngo_files`: metadados dos arquivos das candidaturas guardados no R2 ([IMPL-0017](../decisions/0017-ngo-files-r2.md)) |
| `0007_ngo_media_reconciliation.sql` | galeria `ngo_photos`, registro `media_upload_intents`, token de escrita `ngos.file_write_token` e intenção durável `users.files_deleting` (IMPL-0018) |
| `0008_progress_write_guard.sql` | revisão por conta e token da gravação de progresso; requer as tabelas de `0004` ([IMPL-0019](../decisions/0019-progress-concurrency-and-acknowledgment.md)) |
| `0009_ngo_withdrawals.sql` | tabela `ngo_withdrawals`: registro das retiradas administrativas de ONG publicada (**PROPOSTA**, [IMPL-0020](../decisions/0020-ngo-publication-withdrawal.md)); aditiva, só requer `ngos` |
| `0010_account_blocks.sql` | colunas `users.blocked` e `users.moderation_token`, registro `account_blocks` e bilhetes `moderation_tickets` ([IMPL-0021](../decisions/0021-administrator-role-and-moderation.md); bloqueio e remoção de visitante são **PROPOSTA**); aditiva, requer as tabelas de `0004` |
| `0011_donations_abacatepay.sql` | `donation_settings`, `ngo_payment_configs`, `donations`, `donation_redirects` e `abacatepay_webhook_events`: doações e conciliação com a AbacatePay (**PROPOSTA**, [IMPL-0023](../decisions/0023-donations-abacatepay.md)); aditiva, só requer `ngos` e `users` |
| `0012_village_expansion.sql` | expansão da Vila ([IMPL-0024](../decisions/0024-village-expansion-and-zoning.md), **PROPOSTA**): move os 8 terrenos de `lots` para a fachada da praça (mesmos ids, estado e ONG), acrescenta `plaza-09`…`plaza-12` e cria `residential_plots` com os 112 terrenos residenciais (id, faixa e posição; sem colunas de posse); aditiva, só requer `lots` |
| `0013_donation_durable_intent.sql` | `donation_intents` (intenção durável da cobrança Pix, gravada antes de chamar o provedor) e `abacatepay_pending_events` (eventos do webhook que chegam antes da doação) (**PROPOSTA**, [IMPL-0028](../decisions/0028-donation-durable-intent.md)); aditiva, requer `ngos` e `users` |
| `0014_pending_event_hold_reason.sql` | coluna `abacatepay_pending_events.hold_reason` (`no_donation`/`transition_refused`): por que um evento do webhook espera (**PROPOSTA**, [IMPL-0028](../decisions/0028-donation-durable-intent.md)); aditiva, com padrão `no_donation` para as linhas da 0013; **não aplicada no remoto** |
| `0015_village_growth.sql` | a Vila em quatro anéis ([IMPL-0031](../decisions/0031-village-rings-zoning-civic-buildings-and-boards.md), **PROPOSTA**): acrescenta a `lots` os 85 terrenos dos anéis (`ring1-01`…`ring4-30`, `street` = id do anel, todos `available`) e semeia `residential_plots` de novo (112 → 23 linhas; a tabela não tem posse nem é referenciada). Não toca nos doze terrenos da praça. Só estrutura do mundo; requer a 0012; **não aplicada no remoto** |
| `0016_application_history_index.sql` | índice por `ngos.updated_at` e `ngos.id` para percorrer o histórico administrativo de candidaturas |
| `0017_ngo_public_profiles.sql` | apresentação pública da casinha, vinculada ao ID da ONG |
| `0018_ngo_application_social_links_and_contract.sql` | redes sociais na candidatura e armazenamento do contrato social em PDF |
| `0019_ngo_reviewed_presentation.sql` | indica se a aprovação publica a apresentação da candidatura |
| `0020_ngo_impact_per_donation.sql` | estimativa de pessoas impactadas por R$ 100 doados |
| `0021_multiple_ngo_applications.sql` | remove o índice único parcial sobre `ngos.applicant_id`. Preserva o índice de consulta por conta, o CNPJ único e todos os vínculos existentes. |

Esta versão contém 0001–0021, sem lacunas. A 0006 mantém o contrato canônico de arquivos; a 0007 acrescenta a
galeria e os guardas de conciliação; a 0008 protege a gravação concorrente de progresso; a 0009 registra as
retiradas; a 0010 acrescenta o bloqueio de conta e os bilhetes de moderação; a 0011 acrescenta as doações e a
conciliação com a AbacatePay, sem tocar nas tabelas existentes; a 0012 move os terrenos de ONG para a fachada da
praça, acrescenta quatro e cria os terrenos residenciais, sem tocar nas tabelas da 0011; a 0013 acrescenta a
intenção durável da cobrança e a fila de eventos em espera, sem tocar nas tabelas da 0011; a 0014 acrescenta o
motivo da espera de um evento, sem mudar o sentido das linhas da 0013.
A 0012 chamava-se 0011 enquanto estava em revisão: nunca foi aplicada em lugar nenhum e recebeu o próximo número
livre ao integrar, depois da 0011 das doações.
A 0007 chamava-se 0010
enquanto estava em revisão: nunca foi aplicada no remoto e recebeu o próximo número livre antes de integrar.
Simuladores locais com a antiga 0010 são bases alternativas: usar nova base isolada, sem renomear seu histórico
ou apagá-los.
A 0007 é pré-requisito do código conciliado mesmo com flags desligadas (sessão e decisões leem colunas novas).
Os fallbacks públicos do #32 para ausência de `ngo_files` permanecem: `/lots` responde sem logo e a rota de logo
responde 404. Eles não dispensam a migration 0007 para usar as rotas privadas conciliadas.
Operações de conta que encontrem ausência das novas colunas retornam `503 schema_outdated`; isso não substitui
a preparação do esquema nem bloqueia endpoints de autenticação que não consultam essas colunas.
A 0009 é pré-requisito das rotas de candidatura e de análise mesmo com `NGO_WITHDRAWAL_ENABLED` desligada: sem
ela essas rotas respondem `503 schema_outdated`. **Nenhuma rota pública lê `ngo_withdrawals`**: `/lots`,
`/indicators`, `/ngos/:id`, logo e fotos respondem igual nos schemas v3 a v15 (com as contas ligadas, a migration
vem antes da API; ver [deploy §3](../guides/deploy.md#3-aplicar-migrations-remotas)).
A 0010 é pré-requisito de **toda rota que lê a sessão**, com qualquer combinação de bandeiras: a conferência da
sessão lê `users.blocked`. Sem ela, com as contas ligadas, essas rotas e as três rotas de entrada (cadastro, pedido
e confirmação do link) respondem `503 schema_outdated` sem gravar nada. Nenhuma rota pública lê `users.blocked`,
`account_blocks` ou `moderation_tickets`.
Com `DONATIONS_ENABLED` desligada, nenhuma rota pública lê as tabelas da 0011; com a bandeira ligada e o banco sem
ela, as rotas de doação (`/donations/config`, `/ngos/:id/donation-info`, `/donations/:id`, o webhook e as rotas
administrativas) respondem `503 schema_outdated`. Sem a 0013, com a bandeira ligada, `POST /donations/pix`,
`GET /donations/:id`, o webhook e `GET /admin/donations/overview` respondem `503 schema_outdated`; sem a 0014,
também as duas ações do operador (`/admin/donations/intents/:id/resolve` e `/admin/donations/events/:id/dismiss`).

Regras: imutáveis depois de aplicadas no remoto; números sequenciais; nada de `IF NOT EXISTS` sobre tabela existente.

## 2. Tabelas

### ngos

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | TEXT PK | UUID |
| `name` | TEXT | |
| `cnpj` | TEXT UNIQUE | só dígitos, com dígitos verificadores conferidos (critério 1, DEC-015) |
| `cnpj_opened_on` | TEXT | `YYYY-MM-DD` (critério 2, ≥ 1 ano; medida PROPOSTA, PEN-013) |
| `summary` | TEXT | aparece na casa publicada |
| `status` | TEXT | `submitted` → `under_review` → (`changes_requested`) → `published` \| `rejected`. Uma ONG retirada ou despublicada continua aprovada no banco. As respostas privadas mostram `withdrawn` quando há retirada vigente e `unpublished` quando o terreno está reservado sem uma casa publicada. |
| `revision` | INTEGER > 0 | sobe a cada reenvio, envio/remoção de arquivo, retirada, despublicação, republicação e exclusão da conta responsável |
| `file_write_token` | TEXT | v7; token exclusivo da escrita/decisão vencedora, usado para condicionar efeitos e auditoria |
| `created_at`, `updated_at` | TEXT | RFC 3339 UTC com milissegundos |
| `applicant_id` | TEXT FK → users, `ON DELETE SET NULL` | v4; conta que enviou; some se a conta for excluída |
| `city` | TEXT | v4; cidade da sede |
| `description` | TEXT | v4 |
| `funds_confirmation` | TEXT | v4; como os recursos podem ser confirmados (DEC-015, critério 3) |
| `declarations` | TEXT (JSON) | v4; `{activeCnpj, oneYear, fundsConfirmable}` declarados |
| `tags` | TEXT (JSON) | v4; ids das áreas de atuação (DEC-028) |
| `projects` | TEXT (JSON) | v4; `[{title, description}]`, até 20 |
| `social_links` | TEXT (JSON) | v18; redes sociais fornecidas na candidatura e visíveis apenas ao responsável e à administração |
| `people_per_100_brl` | INTEGER | v20, pessoas impactadas por R$ 100 doados. Registros anteriores podem ficar sem estimativa. |
| `requested_lot_id` | TEXT FK → lots | v4; terreno pedido |
| `review_note` | TEXT | v4; mensagem da administração à organização (ajustes ou rejeição) |

Índice v4: `idx_ngos_applicant (applicant_id)`. Dados de organização, não pessoais.

### ngo_files (v6)

Metadados dos arquivos de uma candidatura ([IMPL-0017](../decisions/0017-ngo-files-r2.md)); os bytes ficam no R2.

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | TEXT PK | UUID; a chave no R2 é `ngo/<ngo_id>/<id>` |
| `ngo_id` | TEXT FK → ngos | sem `ON DELETE`: uma ONG com arquivos não pode ser apagada |
| `kind` | TEXT | `logo` ou `document` |
| `content_type` | TEXT | `image/png`, `image/jpeg` ou `application/pdf` |
| `size` | INTEGER > 0 | bytes guardados (imagens já sem os metadados conhecidos) |
| `uploaded_by` | TEXT FK → users, `ON DELETE SET NULL` | conta que enviou |
| `created_at` | TEXT | RFC 3339 UTC com milissegundos |

Índices: `idx_ngo_files_ngo (ngo_id, kind, created_at)`; `idx_ngo_files_one_logo`, único parcial em `ngo_id` onde
`kind = 'logo'` (um logo por ONG). **Não há coluna de nome de arquivo.**

### ngo_photos (v7, PROPOSTA)

Galeria institucional no **mesmo bucket `FILES`**, com chave `ngo-photos/<ngo_id>/<photo_id>`; não substitui o
logo em `ngo_files`. Colunas: `id`, `ngo_id` (FK sem cascata, como `ngo_files`), `object_key` único, `content_type` PNG/JPEG,
`byte_size` (1–2097152), `caption` (até 240), `position` (0–9), `status` (`pending|approved|rejected|removed`),
`revision`, `decision_token` único, `upload_pending`, `cleanup_pending`, `created_at`, `updated_at`.
Índice `(ngo_id,status,position,id)`. A intenção de upload existe antes dos bytes; `upload_pending=1` não pode
ser publicado. Remoção/rejeição limpa legenda e revoga acesso antes da limpeza R2; falha mantém
`cleanup_pending=1` para nova tentativa. Limite de 10 pendentes/aprovadas é conferido no INSERT; rejeitadas não
consomem cota. Nenhuma chave contém nome/legenda. A FK impede apagar a ONG enquanto houver metadados
de fotos: remover bytes e registros explicitamente antes de excluir uma ONG evita perder a referência ao R2.

### media_upload_intents (v7)

Registro de upload/limpeza de logo e comprovantes; a galeria usa os marcadores na própria `ngo_photos`.

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | TEXT PK | id gerado para o arquivo; chave R2 derivada `ngo/<ngo_id>/<id>` |
| `ngo_id` | TEXT FK → ngos | impede apagar a ONG enquanto houver intenção pendente |
| `uploaded_by` | TEXT NOT NULL | id interno da conta; sem cascade que apague o rastro antes da limpeza |
| `created_at` | TEXT | RFC 3339 UTC; instante usado para recuperar uploads abandonados |
| `cleanup_pending` | INTEGER 0/1 | 0 durante envio; 1 impede finalização e solicita limpeza |

Índice `idx_media_upload_intents_ngo (ngo_id,cleanup_pending,created_at)`. Sem nomes, chaves redundantes ou
metadados duplicados do arquivo. A intenção precede R2 e é apagada na transação que publica os metadados em
`ngo_files`, ou depois de excluir o objeto. Remoção/substituição cria a intenção na mesma transação que remove
o metadado antigo. `DELETE /me` limpa as chaves e depois apaga as intenções da conta.

### ngo_withdrawals (v9, PROPOSTA)

Registro da retirada vigente de uma ONG aprovada ([IMPL-0020](../decisions/0020-ngo-publication-withdrawal.md)).
As ações administrativas são habilitadas por `NGO_WITHDRAWAL_ENABLED = "true"`.

| Coluna | Tipo | Notas |
|---|---|---|
| `ngo_id` | TEXT PK, FK → ngos | uma retirada vigente por ONG, sem cascata |
| `operation_token` | TEXT UNIQUE | token exclusivo do pedido: revisão, terrenos e auditoria só valem para quem inseriu a linha |
| `reason` | TEXT, 10–1000 caracteres | **mensagem para a organização**, mostrada ao responsável como foi escrita; não é anotação interna |
| `actor` | TEXT | id do admin (nunca e-mail); sem FK, como `audit_events.actor` |
| `withdrawn_at` | TEXT | RFC 3339 UTC |
| `revision` | INTEGER > 1 | revisão da ONG logo depois da retirada (remoções posteriores de arquivo continuam subindo `ngos.revision`) |
| `lot_ids` | TEXT (JSON) | ids dos terrenos liberados; pode ser `[]` |

Uma transação: a linha só é inserida se a ONG ainda estiver `published`, na revisão lida, sem retirada anterior e
sem exclusão de conta pendente; as instruções seguintes conferem o token e incrementam a revisão, liberam **todas
as associações atuais** em `lots` (`available`, `ngo_id = NULL`) e gravam a auditoria. Quem perde a disputa não
altera nada; falha em qualquer instrução desfaz tudo. `requested_lot_id`, `review_note`, arquivos, fotos e
progresso não são tocados.

Enquanto a retirada está vigente, a conta continua vinculada à candidatura existente e o CNPJ continua em
uso. A republicação associa a candidatura a um terreno disponível e encerra a retirada vigente na mesma
transação que grava o evento `ngo.republish`. Os eventos anteriores ficam em `audit_events`.
Para uma despublicação que mantém o terreno reservado, o estado desse terreno muda de `published` para
`under_review` e o vínculo em `lots.ngo_id` permanece.

As leituras públicas não consultam esta tabela (exigem o terreno publicado, que a retirada libera). As rotas de
candidatura e de análise a consultam para projetar `withdrawn` e recusar envios; ver
[api.md](api.md#retirada-administrativa-de-ong-publicada-impl-0020-proposta).

### donation_settings, ngo_payment_configs, donations, donation_redirects e abacatepay_webhook_events (v11, PROPOSTA)

Doações e conciliação com a AbacatePay ([IMPL-0023](../decisions/0023-donations-abacatepay.md)). **PROPOSTA**: só
recebem linhas com `DONATIONS_ENABLED = "true"` (desligada em produção e homologação). O que o produto decide sobre
parceira, provedor e Título segue PENDENTE (PEN-004, PEN-006, PEN-026); a migration não decide nada disso.
Valores são inteiros em **centavos**.

| Tabela | Papel | Campos que importam |
|---|---|---|
| `donation_settings` | linha única (`id = 'global'`) da instituição parceira e do split padrão | `primary_ngo_name` (público), `primary_ngo_cnpj` (privado), `primary_sub_account_id` (`sacc_…`/`dev_sacc_…`), `ngo_percent_bps` 100–10000, `fixed_fee_cents` 80–190 |
| `ngo_payment_configs` | uma linha por ONG: modo pedido na candidatura e confirmação do admin | `payment_method` (`abacatepay`/`external_link`), `donation_url`, `sub_account_id`, `link_validated` 0/1, percentual e taxa |
| `donations` | cobranças Pix do provedor e comprovantes externos conferidos | `provider` (`abacatepay`/`external_proof`), `provider_charge_id` UNIQUE, `status` (`pending`/`paid`/`refunded`/`under_dispute`/`expired`/`cancelled`), `title_credited` 0/1, split e valores, `br_code`/`br_code_base64`, `dev_mode` |
| `donation_redirects` | clique que enviou alguém ao link próprio da ONG; **não é doação** | `ngo_id`, `user_id`, `target_url` (a URL não é exibida em lista pública) |
| `abacatepay_webhook_events` | deduplicação do webhook pelo id do evento (`log_…`) | `id` PK (a única coluna que decide se o evento é novo), `event`, `charge_id`, `processed_at` (só registro) |

Índices: `idx_donations_ngo_status`, `idx_donations_user_title`, `idx_donations_status` e
`idx_donation_redirects_ngo`. `donations.user_id` e `donation_redirects.user_id` referenciam `users` com
`ON DELETE SET NULL` (a doação e o registro ficam, sem ligação nominal); `ngo_id` em `donations` também usa
`SET NULL`, e em `ngo_payment_configs`/`donation_redirects` usa `ON DELETE CASCADE`.

A confirmação de pagamento (webhook, `?refresh=1` ou simulação de sandbox) atualiza a linha sob a transição de
status permitida; `title_credited` vira 1 só em `paid` de uma conta, e 0 em estorno ou disputa perdida. `refunded`
é final e vale a partir de qualquer outro status: se o estorno chega antes da confirmação do pagamento, a
confirmação atrasada não muda a linha. A soma do Título e os indicadores públicos são lidos de `donations` (sem
contador paralelo), então repetir o webhook não duplica crédito. Nenhuma rota pública lê estas tabelas com a
bandeira desligada; com ela ligada e o banco sem a 0011, as rotas respondem `503 schema_outdated`.
A partir da v13, `abacatepay_webhook_events` só recebe eventos **processados** (ou ignorados por não tratarem de um
status acompanhado); um evento sobre uma cobrança ainda sem doação fica em `abacatepay_pending_events` (abaixo).
A partir da v14, um evento cuja mudança de status a guarda recusa também fica lá (`transition_refused`), e não em
`abacatepay_webhook_events`.

### donation_intents e abacatepay_pending_events (v13, PROPOSTA)

Intenção durável da cobrança Pix e eventos do webhook que chegam antes da doação
([IMPL-0028](../decisions/0028-donation-durable-intent.md)). **PROPOSTA**, como todas as doações: só recebem linhas
com `DONATIONS_ENABLED = "true"`. Aditiva: não altera nenhuma tabela da 0011.

| Tabela | Papel | Campos que importam |
|---|---|---|
| `donation_intents` | uma linha por pedido de doação, gravada **antes** da chamada ao provedor | `id` (= `donations.id` e `externalId` do provedor), `idempotency_key` UNIQUE (UUID do cliente), `request_hash` (SHA-256 de destino, ONG, valor e conta), destino, recebedor, subconta e split, `state` (`pending_provider`/`created`/`unknown`/`failed`), `last_error` (só código: `store_failed`, `stale_in_flight`, `payment_provider_unavailable`…), `provider_charge_id` UNIQUE e cópia da resposta do provedor (`provider_status`, `br_code`, `br_code_base64`, `receipt_url`, `expires_at`, `platform_fee_cents`, `dev_mode`) |
| `abacatepay_pending_events` | evento assinado em espera; **não** conta como processado | `id` PK (id do evento), `event`, `charge_id`, `next_status` (`paid`/`refunded`/`under_dispute`), `provider_status`, `receipt_url`, `platform_fee_cents`, `dev_mode`, `received_at`, `resolved_at`, `hold_reason` (v14: `no_donation` = cobrança sem doação ainda; `transition_refused` = a guarda de status recusou a mudança) |

Índices: `idx_donation_intents_state` (`state`, `updated_at`) e `idx_abacatepay_pending_events_charge`
(`charge_id`, `resolved_at`). `donation_intents.user_id` e `ngo_id` usam `ON DELETE SET NULL`, como `donations`.

- O provedor é chamado no máximo uma vez por intenção (por chave). `unknown` e `failed` nunca voltam ao provedor;
  uma `pending_provider` parada há mais de 60 s vira `unknown` (`stale_in_flight`) na próxima leitura da chave.
- A cópia da resposta do provedor só é gravada quando a doação não pôde ser (`unknown`, `store_failed`): a
  repetição com a mesma chave cria a doação a partir dela, sem nova chamada. Quando a doação existe, a intenção
  passa a `created` e `provider_status`, `br_code`, `br_code_base64`, `receipt_url`, `expires_at` e
  `platform_fee_cents` voltam a `NULL` (o código Pix fica só em `donations`); `provider_charge_id` fica (liga a
  intenção à cobrança) e `dev_mode` mantém o valor.
- Uma intenção nunca é apagada pelo fluxo: `unknown` e `pending_provider` parada aparecem para o operador em
  `GET /admin/donations/overview` com a idade, e um administrador pode encerrá-la
  (`POST /admin/donations/intents/:id/resolve`): `state = 'failed'`, `last_error = 'resolved_by_admin'`, cópia da
  resposta do provedor apagada, `provider_charge_id` mantido, auditoria `donation.intent_resolve`.
- Um evento `no_donation` é aplicado, na ordem de chegada, assim que a doação da cobrança existe; nesse momento o
  id entra em `abacatepay_webhook_events` e `resolved_at` é preenchido na mesma transação. Se a guarda recusar a
  mudança, ele passa a `transition_refused` sem entrar em `abacatepay_webhook_events`.
- Um evento `transition_refused` nunca é aplicado sozinho. Um administrador o encerra com
  `POST /admin/donations/events/:id/dismiss` (`resolved_at`, auditoria `donation.event_dismiss`); o id continua na
  tabela, então uma nova entrega dele responde `duplicate`. Um id fica em `abacatepay_webhook_events` ou em
  `abacatepay_pending_events`, nunca nos dois (linhas antigas, resolvidas pela 0013, podem estar nos dois).
- Sem a 0013, com a bandeira ligada, `POST /donations/pix`, `GET /donations/:id`, o webhook e
  `GET /admin/donations/overview` respondem `503 schema_outdated`. Nenhuma rota pública sempre ativa lê estas tabelas.

### lots

Só terrenos reservados a ONGs aprovadas (DEC-028): 8 até a v11, 12 a partir da v12 (a 0012 move os oito primeiros
para a fachada da praça sem tocar em `state` nem em `ngo_id`).

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | TEXT PK | `<street>-<NN>`, ex.: `plaza-01` |
| `street`, `slot` | TEXT, INTEGER | únicos juntos |
| `x`, `z` | REAL | posição no mundo; espelha `LOTS` em `packages/shared/src/game/world.ts` |
| `state` | TEXT | `available`, `application_sent`, `under_review`, `published` (DEC-028); ver transições em [api.md](api.md#análise-administrativa-dec-037) |
| `ngo_id` | TEXT FK → ngos | candidatura que reserva ou ocupa o terreno |

### residential_plots (v12, PROPOSTA)

Terrenos residenciais ([IMPL-0024](../decisions/0024-village-expansion-and-zoning.md)). Estrutura do mundo, como
`lots`: as 112 linhas vêm da migração e espelham `RESIDENTIAL_PLOTS` em `packages/shared/src/game/world.ts`
(testes conferem linha a linha, no texto da migração e no banco migrado). **A posse está desligada e não tem
esquema** (`RESIDENTIAL_PLOTS_ENABLED = "false"`, [OQ-17](../decisions/open-questions.md)): a tabela guarda só a
estrutura do mundo. Quem pode ter um terreno, quantos por conta e o que acontece quando a conta é excluída não
estão decididos; as colunas de posse entram com a migration que trouxer a rota de posse (o SQLite acrescenta
coluna anulável com `ALTER TABLE`, sem recriar a tabela).

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | TEXT PK | `<faixa>-<NN>`, ex.: `premium-01`, `standard-32`, `economy-64` |
| `tier` | TEXT | `premium`, `standard` ou `economy` |
| `slot` | INTEGER | posição dentro da faixa; único com `tier` |
| `x`, `z` | REAL | centro do terreno |
| `facing` | REAL | rotação (rad) para a rua em frente |

Não há coluna de preço nem de dono: o que uma faixa exigiria é um requisito no código (`VILLAGE_PLAN`), nunca um
valor. Dado pessoal: nenhum. As posições que valem são as do layout compartilhado: `GET /residential-plots` lê
desta tabela só os ids (e só com a bandeira ligada), para dizer quais terrenos existem no banco.

### users (v4)

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | TEXT PK | UUID |
| `name` | TEXT | Nome (P13) |
| `nickname` | TEXT | Nickname como digitado; **único dado público** |
| `nickname_key` | TEXT UNIQUE | Chave legada. Em novos cadastros recebe o ID da conta. Registros antigos preservam o valor histórico. O nome na Vila pode se repetir. |
| `city` | TEXT | Cidade (P13) |
| `email` | TEXT UNIQUE | E-mail em minúsculas; nunca público, nunca em log |
| `role` | TEXT | `player` (a interface mostra "Padrão") ou `admin` ("Administrador"). O primeiro administrador é criado à mão; os demais, pelo painel ([IMPL-0021](../decisions/0021-administrator-role-and-moderation.md), DEC-037) |
| `verified_at` | TEXT | preenchido pelo primeiro link confirmado |
| `files_deleting` | INTEGER 0/1 | v7; intenção durável de exclusão, impede alterações de evidências durante limpeza R2 |
| `blocked` | INTEGER 0/1 | v10, **PROPOSTA**; `1` enquanto há um bloqueio em vigor em `account_blocks`. Lida em toda conferência de sessão; muda no mesmo batch do registro |
| `moderation_token` | TEXT | v10; UUID da última mudança de papel, bloqueio ou desbloqueio: só a requisição vencedora grava o registro e a auditoria |
| `created_at` | TEXT | RFC 3339 UTC |

### account_blocks (v10, PROPOSTA)

Registro dos bloqueios de conta ([IMPL-0021](../decisions/0021-administrator-role-and-moderation.md)).
**PROPOSTA**: só recebe linhas novas com `ACCOUNT_BLOCK_ENABLED = "true"` (desligada em produção e homologação);
quais sanções existem, quem aplica, duração, recurso e aviso são PENDENTES ([OQ-11](../decisions/open-questions.md)).

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | TEXT PK | UUID; citado no detalhe da auditoria (`{"block": id}`) |
| `user_id` | TEXT FK → users, `ON DELETE CASCADE` | a conta bloqueada; a exclusão da conta apaga o registro |
| `message` | TEXT, 10 a 1000 caracteres | **mensagem para a pessoa bloqueada**, mostrada a ela como foi escrita (`GET /me`); não é anotação interna. A API guarda o texto sem caracteres de formatação ou de controle invisíveis (a restrição do banco confere só o tamanho) |
| `blocked_by` | TEXT | id do administrador (nunca e-mail); sem FK, como em `audit_events` |
| `blocked_at` | TEXT | RFC 3339 UTC |
| `lifted_at` | TEXT | `NULL` enquanto o bloqueio vale; instante do desbloqueio |
| `lifted_by` | TEXT | id do administrador que desbloqueou |

Índice único parcial `idx_account_blocks_active` em `(user_id) WHERE lifted_at IS NULL`: no máximo um bloqueio em
vigor por conta; bloqueios anteriores ficam como histórico. Nenhuma rota pública lê esta tabela.

### moderation_tickets (v10, PROPOSTA)

Bilhetes de uso único para remover um visitante de uma sala do servidor de tempo real
([IMPL-0021](../decisions/0021-administrator-role-and-moderation.md), **PROPOSTA**, atrás de
`PRESENCE_MODERATION_ENABLED`).

| Coluna | Tipo | Notas |
|---|---|---|
| `ticket_hash` | TEXT PK | SHA-256 (hex) do bilhete; o bilhete em claro nunca é gravado |
| `admin_id` | TEXT FK → users, `ON DELETE CASCADE` | o administrador que pediu |
| `room` | INTEGER ≥ 0 | sala (`0…7`) |
| `target` | INTEGER > 0 | id anônimo da conexão do visitante (IMPL-0008): não é conta nem dado pessoal |
| `created_at`, `expires_at` | TEXT | RFC 3339 UTC; validade de 30 segundos |
| `used_at` | TEXT | preenchido pelo consumo; `NULL` enquanto não usado |
| `consume_token` | TEXT | UUID do consumo vencedor: só ele grava a auditoria |

Índice `(admin_id, created_at)` para o limite de 10 bilhetes por administrador por minuto. Linhas com mais de um
minuto são apagadas quando qualquer bilhete é emitido. O Durable Object da sala nunca guarda o bilhete nem o
resultado.

### login_tokens (v4)

`token_hash` (PK, SHA-256 hex do token do link), `user_id` (FK → users, `ON DELETE CASCADE`), `expires_at`,
`used_at`, `created_at`. Índice `(user_id, created_at)` para o limite de 3 links por 15 minutos.

### sessions (v4)

`token_hash` (PK, SHA-256 hex do cookie `__Host-vila_session`), `user_id` (FK → users, `ON DELETE CASCADE`), `expires_at`,
`created_at`. Índice `(user_id)`.

### progress_events (v4)

| Coluna | Tipo | Notas |
|---|---|---|
| `user_id` | TEXT FK → users, `ON DELETE CASCADE` | |
| `mission_id` | TEXT | id de `MISSIONS` |
| `event_id` | TEXT | id estável do evento (`/^[A-Za-z0-9:_.-]{1,64}$/`) |
| `created_at` | TEXT | ordem de repetição |

Chave primária `(user_id, mission_id, event_id)`: evento repetido não muda nada (DEC-042). Replay usa
`ORDER BY created_at,rowid`. Novas gravações usam timestamp igual ou maior que o último da conta; empates preservam
a ordem de inserção. Eventos de quest já aceitos não são substituídos; apenas linha legada ignorada pelo replay pode
ser reposicionada após reenvio agora válido. Essa recuperação não concede XP extra nem muda o catálogo.

### progress_writes (0008)

`user_id` (PK e FK → users, `ON DELETE CASCADE`), `revision` (inteiro ≥ 0) e `write_token` (UUID da última gravação).
A linha é criada sob demanda, sem duplicar dados pessoais. Uma consulta única lê revisão e eventos. A transação
D1 só troca a revisão esperada; todos os eventos do lote exigem o token exclusivo da tentativa vencedora. Uma
tentativa que perde a corrida não grava eventos, e uma falha de SQL desfaz tanto a revisão quanto o lote inteiro.

Não há mutex em memória nem estado persistido em Durable Object. Todos os escritores de progresso precisam passar
pelo protocolo; escrita manual em `progress_events` ou execução concorrente do Worker antigo não recebe essa
garantia. Antes de ativar, aplicar a migration autorizada e garantir que não há escritores legados ativos.

Limite de 500 eventos considera novas chaves distintas, sem cobrar reenvios ou reposicionamento de linha legada.
A API tenta novamente até três vezes após conflito de revisão, com jitter curto entre tentativas. Eventos de quest
inaplicáveis são omitidos; a resposta `200` devolve o progresso autoritativo para não impedir o login por um
conflito com progresso de visitante. Contenção persistente retorna `409 progress_conflict`; contrato em [api.md](api.md).

### audit_events

`id`, `at`, `actor` (id da conta que agiu, nunca e-mail), `action`, `subject`, `detail` (JSON sem dados pessoais).

| `action` | `actor` | `subject` | `detail` |
|---|---|---|---|
| `ngo.submit`, `ngo.resubmit` | quem enviou | `ngo:<id>` | `{lot, revision}` |
| `ngo.start_review`, `ngo.approve`, `ngo.request_changes`, `ngo.reject` | admin | `ngo:<id>` | `{from, to, lot, revision, hasNote}` (sem o texto da mensagem) |
| `ngo.withdraw` (PROPOSTA, IMPL-0020) | admin | `ngo:<id>` | `{from, to, revision, lots, hasReason}` (ids dos terrenos liberados; sem o texto da mensagem) |
| `ngo.unpublish`, `ngo.republish` | admin | `ngo:<id>` | `{from, to, lotId, previousLotId, revision}` |
| `ngo.file_add`, `ngo.file_remove` | quem enviou | `ngo:<id>` | `{kind, file, revision}` (ids; sem nome de arquivo) |
| `ngo.file_read` | admin que baixou um **documento** | `ngo:<id>` | `{kind, file}` |
| `ngo.file_cleanup` | admin que iniciou recuperação | `ngo:<id>` | `{requested}`; quantidade selecionada, registrada antes de excluir bytes; não prova sucesso |
| `user.delete` | a própria conta | `user:<id>` | `NULL` |
| `ngo.logo_remove` (IMPL-0021) | admin | `ngo:<id>` | `{file, revision}` |
| `user.role_change` (IMPL-0021) | admin | `user:<id>` | `{from, to}` (`player` / `admin`) |
| `user.block`, `user.unblock` (PROPOSTA, IMPL-0021) | admin | `user:<id>` | `{block}` (id do registro em `account_blocks`; sem o texto da mensagem) |
| `presence.remove` (PROPOSTA, IMPL-0021) | admin que pediu o bilhete | `room:<n>` | `{target}` (id anônimo da conexão; sem o bilhete e sem endereço). Registra que a remoção foi **autorizada** (bilhete consumido), não que uma conexão foi fechada: o alvo pode ter saído antes |

Lida pelo painel administrativo em `GET /admin/audit` (o autor aparece pelo nickname; consultar não grava nada
aqui: só mutações são auditadas — [IMPL-0015](../decisions/0015-dash-backoffice-app.md); a exceção é o download de
um documento de ONG por um admin, `ngo.file_read` — [IMPL-0017](../decisions/0017-ngo-files-r2.md)).

## 3. Dados pessoais e retenção

Dados pessoais guardados (P13, DEC-038): **Nome, Nickname, Cidade e E-mail**, só na tabela `users`. Só o nickname
aparece para outras pessoas (inclusive para o admin, que vê quem enviou a candidatura só pelo nickname). A lista de
contas do painel administrativo (`GET /admin/users`) traz nickname, papel, cidade, data de criação, se a conta foi
verificada e se está bloqueada — nunca e-mail, nome ou a mensagem do bloqueio. Tokens e
sessões ficam só como hash. IP é usado apenas como chave do limite de requisições (`AUTH_LIMITER`; em
`DONATION_LIMITER`, só o SHA-256 dele) e não é gravado.
Logs nunca recebem corpo de requisição, e-mail, token ou CNPJ.

| Dado | Retenção (PROPOSTA, a confirmar na revisão LGPD / ECA Digital) |
|---|---|
| Cadastro não confirmado | apagado depois de 24 h (na próxima chamada de cadastro); **exceto** se estiver bloqueado: fica até o desbloqueio ou a exclusão da conta (OQ-11) |
| Link de acesso | válido por 15 min, uso único; a linha fica até a conta ser excluída |
| Sessão | 30 dias; sessões vencidas da conta são apagadas no próximo login; logout apaga a sessão |
| Conta, sessões, links, eventos de missão | apagados em `DELETE /me` |
| Candidatura de ONG e `audit_events` | ficam após a exclusão da conta, sem o vínculo `applicant_id` |
| Documentos da candidatura (R2) | até a pessoa removê-los (fora da análise e antes da publicação, ou depois de uma retirada) ou excluir a conta (`DELETE /me` apaga do R2 e do D1); **sem prazo definido**, inclusive depois de uma rejeição (OQ-12) ou de uma retirada (OQ-14) |
| Logo (R2) | de candidatura fora da Vila (não publicada, ou retirada): apagado com a conta; de ONG publicada em terreno publicado: fica, como a ONG |
| Galeria (R2) | todas as fotos são removidas ao excluir a conta, inclusive as aprovadas; falha de limpeza permite repetição |
| Retirada vigente (`ngo_withdrawals`, D1) | mantém a mensagem até a republicação da candidatura, inclusive se a conta do responsável for excluída nesse intervalo. A auditoria da retirada é preservada. |
| Registro de bloqueio (`account_blocks`, D1; PROPOSTA) | fica, com a mensagem, enquanto a conta existir (inclusive depois de desbloqueada); **apagado com a conta** em `DELETE /me`. Depois da exclusão nada guarda o e-mail: ele pode ser cadastrado de novo. **Sem prazo definido** (OQ-11) |
| Bilhete de moderação (`moderation_tickets`, D1; PROPOSTA) | 30 segundos de validade; a linha (só o hash) é apagada na emissão seguinte, depois de um minuto, ou com a conta do administrador |
| Intenção de arquivo (D1) | até finalizar o upload ou confirmar a limpeza; cancelamento de envio abandonado pode ser solicitado após 15 min, sem prazo automático de retenção |
| Doação Pix ou comprovante externo (`donations`, D1; PROPOSTA) | o vínculo `user_id` vira `NULL` em `DELETE /me`; valor, destino, status e crédito de Título ficam para os indicadores e a conciliação; **sem prazo definido** (PEN-026) |
| Redirecionamento para link próprio (`donation_redirects`, D1; PROPOSTA) | o vínculo `user_id` vira `NULL` em `DELETE /me`; a linha permanece como registro do envio; **sem prazo definido** |

## 4. Dados que **não** ficam no D1 nesta versão

Progresso de visitantes sem conta (só `localStorage` do navegador, chave `vila.progress.v2`; migra para
`progress_events` ao entrar e é apagado do navegador; o progresso de uma conta nunca é gravado nessa chave, e eventos
ainda não enviados ficam em `vila.pending.v1:<id da conta>`, só ids de missão/evento; preferências do navegador: visual `vila.look.v1`, zoom da câmera `vila.zoom.v1` e `vila.moved.v1`, que guarda só `1` depois do primeiro passo para a dica de como andar não voltar, IMPL-0022), os bytes de logos e documentos de ONG (ficam no R2, [§ 5](#5-arquivos-no-r2-impl-0017)), pagamentos são a exceção das doações confirmadas
(`donations`, sem nome, e-mail ou dado de cartão; o vínculo com a conta é anulado na exclusão). Logs de pagamento
ficarão separados dos dados de gamificação (dossiê §13).

## 5. Arquivos no R2 (IMPL-0017)

Bucket `vilanoeldobem-files`, binding `FILES`, ligado só ao Worker da API. **PROPOSTA, desligado em produção**
(`NGO_FILES_ENABLED = "false"`); o bucket foi criado em 2026-11-14 (deploy da 0.5.0), vazio e privado.

| Item | Como é |
|---|---|
| Acesso | privado: sem `r2.dev`, sem domínio próprio; todo byte sai pela API |
| Chave | `ngo/<id da ONG>/<id do arquivo>` (dois UUIDs; nenhum nome) |
| Metadado do objeto | só `contentType` |
| Conteúdo | logo (PNG/JPEG, até 512 KB) e até 5 documentos (PDF/PNG/JPEG, até 5 MB) por candidatura |
| Imagens | guardadas sem EXIF, XMP, IPTC, comentários, miniaturas e blocos de texto (fica só a orientação do JPEG); só recodificar removeria tudo |
| Quem lê | logo: público só com ONG e terreno realmente `published`; documento: quem enviou e admins (leitura de admin auditada). Admins leem sempre que o bucket está ligado, mesmo com o envio desligado |
| Localização | dica `enam`, como o D1 (o R2 não tem região na América do Sul) |
| Homologação | `env.staging` não tem bucket: as rotas respondem `404 files_disabled` |

D1 e R2 não dividem transação: o contrato de arquivos vem da
[IMPL-0017](../decisions/0017-ngo-files-r2.md), com recuperação de falhas na
[IMPL-0018](../decisions/0018-ngo-files-reconciliation.md). Rotas e limites: [api.md](api.md#arquivos-da-candidatura-impl-0017).

## 6. Conciliação e exclusão concorrente (IMPL-0018)

Há um mecanismo de bytes/sanitização (`FILES`, `checkFile`/`cleanImage`), dois propósitos de metadados
(`ngo_files` para logo/evidências; `ngo_photos` para galeria) e nenhuma tabela/rota `ngo_documents` paralela.
`NGO_FILES_ENABLED` e `NGO_PHOTOS_ENABLED` continuam `false` em produção/staging; não houve provisionamento remoto.
O arquivo separado `apps/api/wrangler.reconciliation-local.jsonc` usa D1/R2 sintéticos `ngo-media-review-local`,
com `remote:false`, sem conta remota, limitadores remotos ou envio de e-mail. Use sempre `--local -c`; ele não
integra a configuração de deploy. A base antiga do simulador é preservada.

Logo/comprovantes gravam `media_upload_intents` antes de R2. `media-storage.ts`, compartilhado com a galeria,
cria reserva vazia e condiciona a escrita ao ETag: apagar a reserva impede que uma escrita atrasada recrie
bytes pessoais. O commit canônico exige intenção ativa; confirmação incerta exige reler metadados antes de
compensar. Falha ao remover/substituir um arquivo mantém uma intenção de limpeza privada.

Recuperação explícita: `POST /ngo/application/files/recover` (responsável) ou
`POST /admin/applications/:id/files/recover` (admin), ambos com `X-Vila-Account`. Funciona com envio desligado,
exige sessão/contas e bucket, trata até 50 registros por chamada e responde `{cleaned, remaining}`. Seleciona
`cleanup_pending=1` ou uploads com mais de 15 minutos; não cancela envios recentes. Falha de limpeza responde
`503 file_cleanup_pending` e preserva a intenção para repetição. O prazo é de recuperação de upload, não uma
política de retenção de documentos. Não há cron; operação e testes ainda dependem da validação registrada na
entrega. Uma queda na criação tardia de reserva já cancelada pode deixar um objeto vazio; não contém foto/documento.

Antes de limpar R2, `DELETE /me` marca `files_deleting=1`. Os guards de candidatura, arquivos, fotos e revisão
administrativa recusam novas mutações enquanto essa marca existe. O conjunto a apagar não pode virar conteúdo
publicado durante a limpeza. R2 falhou: mantém conta/sessão/intenção; repetir `DELETE /me` retoma a limpeza.
`GET /me` e o responsável no detalhe administrativo expõem `deletionPending`. As telas explicam a pendência e
o caminho de repetição. Rejeitar uma candidatura ainda aberta é a exceção ao bloqueio administrativo: libera o
terreno, preserva a intenção e não pode publicar evidências. Estado/revisão exatos e auditoria continuam exigidos.
Metadados sem binding `FILES`: `503 files_unavailable`, sem excluir a conta e sem tocar em nenhum objeto; como
nada foi apagado, o próprio pedido desfaz a marca que acabou de pôr e a conta não fica congelada. Fora desse caso
não se deve zerar a marca para "destravar" uma conta: depois de uma falha do R2, ou quando a marca veio de uma
tentativa anterior, alguns bytes já podem ter sido removidos. A transação final remove metadados, incrementa
as revisões das candidaturas, remove as intenções de upload/limpeza da conta, registra uma única auditoria e apaga o usuário. A revisão invalida decisões antigas
mesmo depois que o vínculo e a linha do usuário desaparecerem.

O logo institucional segue a retenção canônica por status da ONG. A galeria é apagada com a conta em qualquer
estado; antes da exclusão, leitura pública exige foto aprovada e terreno publicado. Direitos de imagem e
consentimentos continuam sujeitos à decisão operacional OQ-15. A retirada da ONG (IMPL-0020, PROPOSTA) não
apaga arquivo algum; o logo só continua guardado depois da exclusão da conta enquanto a ONG estiver publicada em
um terreno publicado, e a retirada é recusada (`409 account_deleting`) enquanto uma exclusão estiver pendente.

## Ver também

[api.md](api.md) · [guides/deploy.md](../guides/deploy.md) · [IMPL-0011](../decisions/0011-accounts-magic-link-ngo-review.md) ·
[IMPL-0017](../decisions/0017-ngo-files-r2.md) · [IMPL-0020](../decisions/0020-ngo-publication-withdrawal.md)
