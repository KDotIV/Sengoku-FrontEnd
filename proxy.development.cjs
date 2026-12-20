// The existing Provider proxy stays local. Only these anonymous Junes reads
// can leave the dev server, since localhost is outside the QA CORS allowlist.
module.exports = {
  ...require('./proxy.local.json'),
  '^/junes/api/tv/channels(?:/[1-9][0-9]*/guide(?:[?]missedStart=1(?:&corrections=2)?)?)?$': {
    target: 'https://sengoku-junes-api-qa.azurewebsites.net',
    secure: true,
    changeOrigin: true,
    rewrite: path => path.slice('/junes'.length),
    bypass(request) {
      if (request.method !== 'GET') return false;
      // Same-origin XHR includes local cookies. Forward only a JSON accept header.
      request.headers = { accept: 'application/json' };
    },
    configure(proxy) {
      proxy.on('proxyRes', response => { delete response.headers['set-cookie']; });
    }
  }
};
