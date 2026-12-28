import { requireAdmin } from './auth.js';
import { json } from './http.js';

// ?admin → always fresh, login needed; otherwise public and cached for a few seconds
export const getList = (read) => async (request, params) => {
  if (params.has('admin')) {
    requireAdmin(request);
    return json(await read());
  }
  return json(await read(), { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=10, stale-while-revalidate=20' } });
};
