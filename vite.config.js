import { Readable } from 'node:stream';
import { resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite';

// `npm run dev` үед api/ доторх функцүүдийг Vercel-гүйгээр ажиллуулна.
// Өгөгдөл .local-data/ хавтсанд хадгалагдах тул жинхэнэ сайтад нөлөөлөхгүй.
const devApi = {
  name: 'dev-api',
  apply: 'serve',
  configureServer(server) {
    process.env.LOCAL_STORE = resolve(server.config.root, '.local-data');
    process.env.ADMIN_PASSWORD ||= loadEnv('development', server.config.root, 'ADMIN_').ADMIN_PASSWORD || '';
    server.middlewares.use(async (req, res, next) => {
      const name = req.url.match(/^\/api\/(products|parts|types|session|image)(?:\?|$)/)?.[1];
      if (!name) return next();
      try {
        const { default: handler } = await server.ssrLoadModule(`/api/${name}.js`);
        const hasBody = !['GET', 'HEAD'].includes(req.method);
        const response = await handler.fetch(new Request(`http://${req.headers.host}${req.url}`, {
          method: req.method,
          headers: req.headers,
          ...(hasBody ? { body: Readable.toWeb(req), duplex: 'half' } : {}),
        }));
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(Buffer.from(await response.arrayBuffer()));
      } catch (e) {
        next(e);
      }
    });
  },
};

export default defineConfig({
  input: ['index.html', 'admin.html'],
  plugins: [devApi],
});
