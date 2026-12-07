// Opt-in frontend acceptance proxy. Public reads only, for the two existing
// handoff examples. This does not test production browser CORS or change QA.
const provider = 'https://sengoku-alexandria-qa.azurewebsites.net';
const allowed = new Set([
  '/health/ready', '/api/user/Session', '/api/leagues/GetAvailableLeagues',
  '/api/leagues/GetLeaguesByLeagueIds', '/api/leagues/GetLeagueTournamentSchedule',
  '/api/leagues/333404/standings', '/api/leagues/404590/standings'
]);
const readOnly = {
  target: provider, secure: true, changeOrigin: true,
  bypass(req) {
    const path = new URL(req.url, 'http://127.0.0.1').pathname;
    if (req.method !== 'GET' || !allowed.has(path)) return false;
    delete req.headers.cookie;
    delete req.headers.authorization;
    delete req.headers['x-csrf-token'];
  },
  configure(proxy) {
    proxy.on('proxyReq', outgoing => {
      outgoing.removeHeader('cookie');
      outgoing.removeHeader('authorization');
      outgoing.removeHeader('x-csrf-token');
    });
    proxy.on('proxyRes', incoming => { delete incoming.headers['set-cookie']; });
  }
};
module.exports = { '/api/**': readOnly, '/health/**': readOnly };
