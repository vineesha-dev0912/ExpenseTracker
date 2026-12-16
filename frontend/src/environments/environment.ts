// Production build. '/api' means "same site as the frontend": put a reverse proxy in front of both,
// or replace it with the full API address (for example https://api.example.com/api).
export const environment = {
  production: true,
  apiUrl: '/api',
};
