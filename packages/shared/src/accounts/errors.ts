/**
 * API errors as the browser apps see them (the game and the backoffice dashboard): the stable English code,
 * the pt-BR field messages, and the pt-BR sentence shown for each code.
 */

/** API error with the stable code and pt-BR field messages. `status` 0 = the request never got an answer. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly fields: Record<string, string> = {}
  ) {
    super(code);
  }
}

const ERROR_TEXT: Record<string, string> = {
  network: "Sem conexão com a Vila. Tente de novo em instantes.",
  too_many_requests: "Muitas tentativas seguidas. Espere um minuto e tente de novo.",
  mail_unavailable: "Não conseguimos enviar o e-mail agora. Tente de novo mais tarde.",
  account_changed: "Você entrou ou saiu da conta em outra aba. Confira a conta e tente de novo.",
  photo_cleanup_pending: "A foto já foi retirada. A remoção do arquivo ainda não terminou; tente remover novamente.",
  photo_review_required: "Abra a foto desta revisão antes de aprovar.",
  account_deleting: "A exclusão desta conta está pendente. Confira o aviso de exclusão antes de continuar.",
  schema_outdated: "As contas estão temporariamente indisponíveis durante uma atualização. Tente de novo mais tarde.",
  files_unavailable: "O armazenamento dos arquivos está indisponível. Tente concluir a exclusão novamente mais tarde.",
  stale_revision: "A organização enviou uma nova versão enquanto esta tela estava aberta. Revise a versão atual.",
  lot_unavailable: "O terreno não está disponível. Confira a lista atualizada.",
  checks_required: "Marque as três verificações antes de aprovar.",
  self_review: "Esta candidatura foi enviada pela sua conta. Peça a outro administrador para revisar.",
  donation_link_unchecked: "Confira o link de doação informado pela ONG antes de aprovar.",
  public_presentation_invalid: "Peça ajustes para a ONG corrigir os dados da apresentação.",
  files_disabled: "O envio de arquivos não está disponível agora.",
  no_application: "Envie a candidatura antes de anexar arquivos.",
  application_locked: "Os arquivos não podem ser alterados agora: a candidatura está em análise ou a organização já foi publicada.",
  application_changed: "A candidatura mudou enquanto o arquivo era enviado. Atualize a página e tente de novo.",
  application_selection_required: "Escolha a ONG que você quer alterar na lista de candidaturas.",
  ngo_profile_unavailable: "A apresentação fica disponível para a conta responsável depois que sua ONG tiver uma casa aprovada.",
  ngo_profile_changed: "A apresentação ou o vínculo com a casa mudou. Reabra o formulário para conferir a versão atual.",
  application_withdrawn: "Esta organização foi retirada da Vila pela administração. Não é possível enviar arquivos, reenviar a candidatura nem registrar novas decisões.",
  // Roles and moderation (IMPL-0021).
  admin_only: "Esta ação é só para administradores. Seu papel pode ter mudado; atualize a página.",
  self_role: "Você não pode mudar o seu próprio papel. Peça a outro administrador.",
  last_admin: "Esta pessoa é a única administradora. A Vila precisa de pelo menos um administrador.",
  session_blocked: "Esta conta está bloqueada pela administração. Você ainda pode ler o motivo, sair e excluir a conta.",
  account_blocked: "Esta conta está bloqueada. Desbloqueie a conta antes de torná-la administradora.",
  self_block: "Você não pode bloquear a sua própria conta.",
  admin_account: "Esta conta é de um administrador. Mude o papel para Padrão antes de bloquear.",
  bad_transition: "A situação mudou enquanto esta tela estava aberta. Atualize a página e confira antes de tentar de novo.",
  // Donations (IMPL-0023, PROPOSTA).
  invalid_subaccount_name: "A AbacatePay exige um nome de titular de 1 a 100 caracteres para criar a subconta. Confira o nome ou informe o ID de uma subconta já conferida para o mesmo CNPJ.",
  payment_provider_unavailable: "O provedor de pagamento está indisponível no momento. Tente novamente em instantes.",
  ngo_payment_not_configured: "Esta organização ainda não está com o recebimento de doações configurado.",
  pix_disabled: "O Pix integrado está desativado neste ambiente.",
  subaccount_beneficiary_unverified: "A AbacatePay não confirmou uma subconta do CNPJ da ONG neste ambiente.",
  donation_terms_changed: "O destino ou a divisão do Pix mudou. Confira as condições atuais antes de tentar de novo.",
  global_donation_not_configured: "A instituição parceira da doação global ainda não foi configurada.",
  invalid_donation_amount: "O valor da doação precisa ser um número inteiro entre R$ 2,00 e R$ 50.000,00.",
  // Durable creation intent (IMPL-0028, PROPOSTA).
  invalid_idempotency_key: "Não foi possível identificar este pedido de doação. Atualize a página e tente de novo.",
  idempotency_key_reused: "Este pedido de doação já foi feito com outros dados. Se precisar, comece um novo pedido.",
  donation_in_progress: "Estamos gerando o código Pix deste pedido. Aguarde alguns segundos e tente de novo.",
  donation_not_confirmed: "Não conseguimos confirmar o código Pix agora. Tente de novo em instantes para retomar este mesmo pedido.",
  donation_intent_unknown: "Não conseguimos confirmar este pedido de doação. Ele não será cobrado de novo por aqui. Se precisar, comece um novo pedido.",
  donation_intent_failed: "Não foi possível gerar o código Pix deste pedido. Se precisar, comece um novo pedido.",
  subaccounts_unavailable:"A AbacatePay ainda não habilitou subcontas nesta conta. Peça a ativação ao suporte e informe o ID da subconta no painel.",
};

/** The sentence to show for a failed call (UI copy, pt-BR). */
export const errorText = (e: unknown): string =>
  e instanceof ApiError ? (ERROR_TEXT[e.code] ?? (Object.keys(e.fields).length ? "Confira os campos destacados." : "Algo deu errado. Tente de novo.")) : "Algo deu errado.";
