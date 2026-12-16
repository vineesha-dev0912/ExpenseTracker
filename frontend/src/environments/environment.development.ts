// `ng serve` forwards /api to the local API (see proxy.conf.json), so there is no CORS or certificate setup.
export const environment = {
  production: false,
  apiUrl: '/api',
};
