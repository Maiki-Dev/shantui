export class HttpError extends Error {
  constructor(status, message, field) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

export const json = (data, { status = 200, headers = {} } = {}) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

// { GET: fn, POST: fn } → Vercel function handler
export const routes = (methods) => ({
  async fetch(request) {
    const fn = methods[request.method];
    if (!fn) return json({ error: 'Method not allowed' }, { status: 405 });
    try {
      return await fn(request, new URL(request.url).searchParams);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message, field: e.field }, { status: e.status });
      console.error(e);
      return json({ error: 'Серверт алдаа гарлаа. Дахин оролдоно уу.' }, { status: 500 });
    }
  },
});
