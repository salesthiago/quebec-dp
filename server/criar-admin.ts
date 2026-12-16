/**
 * Cria o primeiro administrador do portal com uma senha provisória.
 *   npm run criar-admin            -> login "admin"
 *   npm run criar-admin -- joao    -> login "joao"
 * Usa o DATABASE_URL do .env.local (ou do ambiente). Para criar no banco da
 * Vercel, ponha no .env.local o DATABASE_URL de lá.
 */
import { fecharBanco, sql } from './db.js';
import { hashSenha, senhaProvisoria } from './senha.js';

try {
  process.loadEnvFile('.env.local');
} catch {
  // variáveis podem vir do ambiente
}

async function main(): Promise<void> {
  const login = (process.argv[2] ?? 'admin').toLowerCase();
  if (!/^[a-z0-9._-]{3,25}$/.test(login)) throw new Error(`Login inválido: ${login}`);

  const senha = senhaProvisoria();
  const criados = await sql(
    `INSERT INTO portal_usuario (login, nome, perfil, todas_filiais, senha_hash, trocar_senha, criado_por)
     VALUES ($1, 'Administrador do Portal', 'ADM', TRUE, $2, TRUE, 'criar-admin')
     ON CONFLICT (login) DO NOTHING RETURNING login`,
    [login, await hashSenha(senha)],
  );

  if (!criados.length) {
    console.log(`O usuário ${login} já existe. Nada foi alterado.`);
  } else {
    console.log(`Usuário criado: ${login}`);
    console.log(`Senha provisória: ${senha}`);
    console.log(
      'Anote agora: ela não será mostrada de novo. A troca é obrigatória no primeiro acesso.',
    );
  }
}

main()
  .catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => fecharBanco());
