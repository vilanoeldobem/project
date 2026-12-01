# IMPL-0040: skins completas pagas — catálogo próprio, Pix pela AbacatePay e direito no servidor

**Status:** Aprovada pelo responsável pelo produto em 2026-11-30; implementação local em 2026-11-30. O checkout real depende de contas, secrets do provedor e deploy aprovado.
**Data:** 2026-11-30
**Fontes:** pedido do responsável pelo produto de 2026-11-30 (“as skins são premium mesmo, pagas via AbacatePay”);
IMPL-0002 (sem pagamento simulado); IMPL-0023/0028 (Pix e reconciliação AbacatePay); IMPL-0027 (provador P08 e
`SHOW_PAID_PREVIEWS = false` para as camadas de dez slots); DEC-055 (piso de R$ 2,00 por cosmético pago);
PEN-004/PEN-006/PEN-026 (contrato, provedor e Título); OQ-21 (prévias de camadas pagas e público menor).

## Contexto

O catálogo P08 existente tem dez slots de **camadas** cosméticas sobre o avatar padrão. Vinte dessas camadas são
`unlock.kind: "paid"`, continuam sem compra e ocultas (`SHOW_PAID_PREVIEWS = false`, PEN-022/OQ-21). O responsável
decidiu que as **skins completas** — que substituem o personagem inteiro — são produtos premium, vendidos de verdade
por Pix pela AbacatePay. Isso não transforma as camadas antigas em produtos: são catálogos, mensagens de presença e
direitos diferentes.

## Decisão

### 1. Cinco skins completas, pagas

O catálogo nativo de skins completas tem cinco entradas, cada uma com seis segmentos articulados (cabeça, torso,
braço esquerdo, braço direito, perna esquerda, perna direita) e até três anexos animados:

| slug | nome | preço |
|---|---|---:|
| `full_royal_elf` | Elfo Real da Oficina | R$ 29,90 (2990 centavos) |
| `full_imperial_nutcracker` | Quebra-Nozes Imperial | R$ 29,90 |
| `full_frost_guardian` | Guardião Glacial | R$ 29,90 |
| `full_arcane_snowman` | Golem de Neve Arcano | R$ 29,90 |
| `full_celestial_reindeer` | Rena Celestial | R$ 29,90 |

Todas usam `tier: "mythic"`, `isPaid: true` e um `vfx_preset` próprio. O preço é editável no painel administrativo;
o valor cobrado vem do banco, nunca do cliente. A receita vai para a conta comercial do aplicativo, sem divisão com
ONGs e sem entrar nos indicadores de doação. Comprar uma skin não dá XP, missão, vantagem de jogo ou qualquer coisa
além de aparência.

### 2. Um catálogo separado das camadas

As skins completas **não** entram em `COSMETICS`, `COSMETICS_V2`, `SLOTS` nem no código de dez caracteres do look.
Elas têm metadados em D1 (`skins`), definição voxel nativa em código ou JSON no R2 e uma mensagem de presença própria
(`["f", slug, hash]`). O avatar de quem não veste uma skin completa continua exatamente o de hoje. A presença continua
anônima e efêmera; o servidor não guarda nome, conta ou direito.

### 3. Direito no servidor e Pix real

A compra grava uma linha em `skin_purchases` antes de chamar o provedor, com chave de idempotência, valor do banco e
`externalId` igual ao id da compra. A AbacatePay devolve o Pix; o webhook (ou a consulta de status) aplica a transição
e `user_skin_entitlements` passa a conter o par conta/skin. Um estorno remove o direito, a menos que exista outra
compra paga ou em disputa para a mesma skin. Uma disputa mantém o direito até a resolução. Um pagamento ambíguo vira
`unknown` e nunca é recriado automaticamente; o webhook tardio ainda pode confirmá-lo pelo `externalId`.

O checkout exige conta (`ACCOUNTS_ENABLED`). O catálogo e o painel podem existir com as contas desligadas, mas a loja
de skins completas só aparece no jogo quando `accounts`, `skins` e `skinPurchases` estão ligados. Em produção as contas
continuam desligadas até a revisão LGPD/ECA Digital; ligar a loja sem elas não é possível e não é simulado.

### 4. Upload e R2

O painel administrativo (`apps/dash`, seção “Skins”) lista, ativa/desativa, edita preço e envia `.vox` (MagicaVoxel) ou
JSON de segmentos. O `.vox` é lido no Worker, dividido nos seis segmentos por altura/largura e validado pelo mesmo
`parseFullSkin` do jogo; o JSON é validado diretamente. O arquivo normalizado vai para o bucket privado `FILES` em
`skins/<id>/<hash>.json` e é servido só pela API, com hash imutável na URL. Nenhuma URL de R2, chave de objeto ou
caminho de arquivo chega ao cliente. O bucket deixa de conter apenas arquivos de ONG; continua privado e sem URL
pública.

### 5. Preview e presença

O painel tem prévia 3D rotacionável em `<canvas>` 2D, sem três.js e sem afrouxar a CSP. No jogo, o `Wardrobe` mostra as
skins completas na aba Aparência (nunca dentro das lojas fechadas), com preço, prévia, “Equipar” ou compra Pix. As
camadas pagas antigas continuam ocultas. A presença transmite `slug` + hash; os outros clientes buscam a definição
pública e desenham os seis segmentos, os anexos, o brilho pulsante e as partículas. Um cliente modificado pode exibir
uma skin que não comprou para os outros: é visual, não dá vantagem, e o cliente oficial não a equipa.

## Consequências

- As lojas continuam fechadas e as personagens dizem “Nada é vendido aqui.”; as skins completas são vendidas na aba
  Aparência, não por um lojista.
- A migração 0017 é obrigatória antes do deploy da API; sem ela as rotas de skins respondem `schema_outdated`.
- `FILES` passa a guardar JSON de skin; a regra de privacidade e as rotas de leitura continuam as mesmas.
- O checkout real depende de `ACCOUNTS_ENABLED`, das secrets `ABACATEPAY_API_KEY`/`ABACATEPAY_WEBHOOK_SECRET` e da
  aprovação de deploy. Nada é marcado como pago sem a confirmação do provedor.

## Verificação

Testes de `packages/shared` (definições, orçamento, `.vox`), `apps/api` (CRUD, upload, R2, compra, webhook, direito,
idempotência), `apps/client` (rig, materiais, presença, provador) e `apps/dash` (rotas, API, prévia). Em navegador:
`verify-budget.mjs`, `verify-shop.mjs`, `verify-fullroom.mjs`, `verify.mjs`, `gallery.mjs skins` e o verificador do dash.
