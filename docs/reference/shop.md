# Lojas, provador e skins completas

> **Status:** Implementado (IMPL-0027 e IMPL-0038); lojas fechadas · **Atualizado em:** 2026-11-30
> **Fonte de verdade:** `apps/client/src/ui/{Village,Wardrobe,SkinPurchase,AvatarPanel}.tsx`,
> `apps/client/src/game/{wardrobe,skins}.ts`, `apps/client/src/lib/account.ts`, `apps/api/src/{skins,skin-purchases}.ts`,
> `migrations/0017_skins.sql` e [IMPL-0038](../decisions/0038-paid-full-body-skins.md).

Este documento descreve o que as quatro lojas da praça mostram, o provador P08 e a prateleira de skins completas.
**As lojas continuam fechadas**: nenhum lojista vende nada e nenhum painel de loja inicia uma compra. O checkout
das skins completas é o Pix da AbacatePay na aba **Visuais** do painel de aparência, fora das lojas, e só aparece
com as contas e as bandeiras de skin ligadas.

## 1. As quatro lojas

| id | Loja | Tema | Categorias do provador |
|---|---|---|---|
| `shop-01` | Ateliê de Enfeites | enfeites de Natal | capacete, costas, rosto |
| `shop-02` | Oficina de Brinquedos | brinquedos e lembranças | mão esquerda, mão direita |
| `shop-03` | Alfaiataria de Inverno | roupas de inverno | blusa, calça, vestido, sapato |
| `shop-04` | Empório da Lareira | lenha e lanternas | especial |

Ao alcance da porta, o HUD oferece o painel **Loja de Natal**, com o nome da loja e o subtítulo **Provador da Vila**.
O texto é fixo em pt-BR: "Esta loja está fechada. O provador é grátis: experimente os visuais e equipe o que já é
seu.", o tema e "Nada é vendido nesta loja." O lojista do mesmo lugar diz "A loja está fechada." e "Nada é vendido
aqui." Nenhum personagem oferece produto, preço, data de abertura ou novidade futura.

## 2. Provador P08

O provador é o mesmo componente da aba **Visuais** do painel de aparência; dentro de uma loja ele mostra só as
categorias daquela loja, e no painel de aparência mostra as dez. O catálogo unificado tem 160 camadas em dez slots:
100 da v1 e 60 dos livros, sendo 110 gratuitas e 50 pagas.

- Os itens gratuitos liberam por missão ou nível e podem ser provados e equipados sem compra.
- As camadas pagas ficam **ocultas** (`SHOW_PAID_PREVIEWS = false`, decisão de 14/11/2026, PEN-022): não há
  cartão pago, preço, "Ver compra" nem equipar. As camadas pagas nunca são vendidas, desbloqueadas ou enviadas na
  presença.
- O inventário informa "No inventário: X de 110 visuais gratuitos" e oferece "Só o que eu tenho".
- "Equipar" grava o visual neste navegador; a presença transmite o look como antes da IMPL-0038.

O provador é grátis em qualquer loja. Ele não é uma vitrine de venda e não muda o estado "fechada" da loja.

## 3. Prateleira de skins completas

A prateleira "Skins completas" aparece **apenas** na aba **Visuais** (`Wardrobe` sem `shopId`), e só quando o
`/config` da API entrega `accounts`, `skins` e `skinPurchases` ligados. Ela não aparece dentro de uma loja.

- O catálogo ativo vem de `GET /skins`; as cinco skins nativas custam R$ 29,90 cada e mostram nome, prévia e preço.
  Uma skin personalizada gratuita mostra "Grátis".
- Os estados do cartão são **Em uso** (equipada), **Já é sua** (direito ativo) e **Exclusiva** (ainda não é sua).
  O botão é "Em uso" (desabilitado), "Equipar" ou "Comprar"; sem sessão, "Entre para comprar".
- A prévia substitui o personagem inteiro no retrato; voltar restaura o visual atual. Para uma skin paga ainda sem
  direito, um aviso explica que ela não está no inventário e que nada é equipado enquanto é só prévia.
- Uma skin paga só é equipada com direito ativo da conta; ao reler os direitos, uma skin paga sem direito ativo é
  desequipada. Uma skin gratuita pode ser equipada sem compra, mas a prateleira só existe com as contas e as
  bandeiras ligadas.
- O texto de apoio é "Substituem o personagem inteiro. Pagamento pela AbacatePay; a skin é liberada só depois da
  confirmação."

As skins completas não entram nos dez slots, não usam `unlock.kind: "paid"` e não são um cosmético de livro.

## 4. Compra por Pix

"Comprar" abre o checkout da skin com o valor do banco e "Gerar Pix". O fluxo é o da API:

- A compra exige sessão e `accountId` da conta; o valor vem de `skins.price_cents`, nunca do cliente. Uma skin paga
  custa no mínimo R$ 2,00 e no máximo R$ 500,00; as cinco nativas custam R$ 29,90.
- O pedido usa uma chave de idempotência; repetir a mesma chave devolve a mesma compra. Uma cobrança viva
  (`creating`/`pending`) do mesmo par conta+skin é reutilizada, e o limite é de 10 novas cobranças por 60 s.
- O Pix mostra QR Code e código copiável; "Já paguei, verificar" consulta o provedor, e o painel também consulta a
  cada 3 s enquanto a compra está `creating` ou `pending`. O código expira em 30 minutos.
- A skin só é liberada com a confirmação da AbacatePay: o servidor grava o direito em
  `user_skin_entitlements`, o jogo relê `/me/skins`, equipa a skin e avisa "«nome» liberada. Bom passeio!".
- Nenhum botão marca a skin como paga por conta própria. O botão "Simular pagamento (sandbox)" só aparece numa
  cobrança `devMode` e fora do build de produção; em produção o simulador não fica disponível.

Estados exibidos: "Gerando o Pix…", "Aguardando o pagamento", "Pagamento em análise", "Não foi possível gerar o
Pix", "Pagamento confirmado", "Pagamento estornado", "Pagamento em disputa", "Código expirado" e "Cobrança
cancelada". Um estorno remove o direito, a menos que exista outra compra paga ou em disputa para a mesma skin.

## 5. Desligado

- **Lojas:** continuam fechadas com ou sem bandeira. O provador P08 grátis continua disponível; nada é vendido.
- **Skins:** a prateleira não é renderizada quando `accounts`, `skins` ou `skinPurchases` está desligado. Não há
  botão de compra quebrado nem promessa de venda.
- **API:** sem `SKINS_ENABLED`, catálogo e asset respondem `404 skins_disabled`; sem `SKIN_PURCHASES_ENABLED`, a
  compra responde `404 skin_purchase_disabled`; sem contas, `/me/*` e `/admin/*` respondem `404 accounts_disabled`.
  O detalhe das rotas, bandeiras e erros está em [api.md](api.md#skins-completas-impl-0038).
- **Painel:** com as contas desligadas mostra "Contas desligadas"; com `SKINS_ENABLED` desligado, a seção "Skins"
  mostra "Skins desligadas". O catálogo e o upload não são lidos nesses estados.
- **Produção:** as bandeiras de skin estão `"true"` no `wrangler.jsonc`, mas as contas estão `"false"`; o catálogo
  público existe e a prateleira/checkout não aparecem. A migration 0017 precisa ser aplicada antes do deploy; sem
  ela, as rotas de skin respondem `503 schema_outdated`.

## 6. Limites do produto

- As cinco skins nativas (`full_royal_elf`, `full_imperial_nutcracker`, `full_frost_guardian`,
  `full_arcane_snowman`, `full_celestial_reindeer`) são pagas, com preço editável no painel; o valor cobrado é o do
  banco.
- O upload do painel aceita `.vox` ou JSON de até 2 MiB, com seis segmentos, até 3 anexos, 2 200 voxels e 500 faces
  no total. Uma skin nova nasce inativa.
- A receita vai para a conta comercial do aplicativo, sem divisão com ONGs e fora dos indicadores de doação.
  Comprar uma skin não dá XP, missão, vantagem de jogo nem qualquer coisa além de aparência.
- O direito é do servidor. Um cliente modificado ainda pode exibir para os outros uma skin que não comprou; isso é
  visual, não dá vantagem e o cliente oficial não a equipa.
- A loja não processa pagamento, não reserva produto e não promete abertura futura.

## Ver também

[api.md](api.md#skins-completas-impl-0038) · [architecture.md](architecture.md) ·
[cosmetics-style.md](cosmetics-style.md) · [content.md](content.md) ·
[IMPL-0038](../decisions/0038-paid-full-body-skins.md)
