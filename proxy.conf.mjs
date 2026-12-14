// Proxy do `ng serve`: /api/v1/* vai para o backend local (npm run api).
// As credenciais do Protheus ficam só no backend, nunca no navegador.
export default {
  '/api/v1': {
    target: `http://localhost:${process.env.PORTAL_API_PORT ?? 3001}`,
    changeOrigin: true,
  },
};
