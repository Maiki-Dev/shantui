import { login, logout } from '../server/auth.js';
import { json, routes } from '../server/http.js';

export default routes({
  async POST(request) {
    const { password } = await request.json().catch(() => ({}));
    return json({ ok: true }, { headers: { 'Set-Cookie': await login(request, password) } });
  },
  async DELETE(request) {
    return json({ ok: true }, { headers: { 'Set-Cookie': logout(request) } });
  },
});
