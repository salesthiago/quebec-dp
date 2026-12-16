/**
 * Função da Vercel: todo o backend do portal (login, usuários e repasse do DP
 * ao Protheus) passa por aqui. O vercel.json reescreve /api/v1/<rota> para
 * /api/portal?rota=<rota>. A lógica fica em server/app.ts.
 */
import { tratar } from '../server/app.js';

export { tratar as GET, tratar as POST, tratar as PUT, tratar as DELETE };
