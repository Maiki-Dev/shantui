import { HttpError, routes } from '../server/http.js';
import { store } from '../server/store.js';

export default routes({
  async GET(request, params) {
    const name = params.get('name') || '';
    const body = /^[a-z0-9-]+\.jpg$/.test(name) && (await store().readImage(name));
    if (!body) throw new HttpError(404, 'Зураг олдсонгүй.');
    // every upload gets a new name, so a given URL never changes
    return new Response(body, {
      headers: {
        'Content-Type': 'image/jpeg',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
      },
    });
  },
});
