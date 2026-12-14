/** Mesma política do servidor (U_PDVALSEN): 8+ caracteres, letras e números, diferente do login. */
export function validarSenha(senha: string, login = ''): string {
  if (!senha || senha.length < 8) return 'A senha deve ter pelo menos 8 caracteres';
  if (!/[A-Za-z]/.test(senha) || !/\d/.test(senha)) return 'A senha deve ter letras e números';
  if (login && senha.toLowerCase() === login.toLowerCase())
    return 'A senha não pode ser igual ao login';
  return '';
}

/** Senha provisória aleatória de 10 caracteres (sempre com letra e número). */
export function gerarSenhaProvisoria(): string {
  // sem 0/O, 1/l/I, para ditar a senha sem confusão
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (;;) {
    const rnd = crypto.getRandomValues(new Uint32Array(10));
    const senha = Array.from(rnd, (n) => chars[n % chars.length]).join('');
    if (!validarSenha(senha)) return senha;
  }
}

/** Extrai a mensagem de erro da resposta do REST Protheus (SetRestFault) ou do proxy. */
export function mensagemErro(
  err: unknown,
  padrao = 'Não foi possível concluir a operação',
): string {
  const e = err as { status?: number; error?: unknown };
  const corpo = e?.error;
  if (corpo && typeof corpo === 'object') {
    const c = corpo as Record<string, unknown>;
    const msg = c['errorMessage'] ?? c['message'] ?? c['detailedMessage'];
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  if (
    typeof corpo === 'string' &&
    corpo.trim() &&
    corpo.length < 300 &&
    !corpo.trim().startsWith('<')
  ) {
    return corpo;
  }
  if (e?.status === 0) return 'Sem comunicação com o servidor';
  return padrao;
}
