/**
 * `npm run dev` sandbox backend. When no Supabase project is configured, the
 * Vite dev server hosts the real database layer in PGlite and exposes:
 *   POST /__local/auth          — sandbox game-master sign-in
 *   POST /__local/rpc           — call a public SQL function (like PostgREST)
 *   POST /__local/media         — upload a file → "media/<uuid>.<ext>"
 *   GET  /__local/media/<path>  — serve it
 *   POST /__local/media-delete  — delete files
 * Data persists in .local/ (git-ignored). Delete that folder to start fresh.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { LocalDb, type Caller } from './localDb';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, '.local');
const MEDIA = join(DATA, 'media');
const SESSIONS = join(DATA, 'gm-sessions.json');

const MIME: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf' };

function readBody(req: IncomingMessage, limit = 50 * 1024 * 1024): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('Payload too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(body));
}

export function localBackend(): Plugin {
  let dbPromise: Promise<LocalDb> | null = null;
  let sessions: Record<string, { userId: string; email: string }> = {};

  const db = () => {
    if (!dbPromise) {
      mkdirSync(MEDIA, { recursive: true });
      if (existsSync(SESSIONS)) {
        try {
          sessions = JSON.parse(readFileSync(SESSIONS, 'utf8'));
        } catch {
          sessions = {};
        }
      }
      dbPromise = LocalDb.create(join(DATA, 'pgdata')).catch((err) => {
        dbPromise = null;
        throw err;
      });
    }
    return dbPromise;
  };

  const gm = (req: IncomingMessage) => {
    const token = req.headers['x-local-gm'];
    return typeof token === 'string' ? sessions[token] : undefined;
  };

  return {
    name: 'gauntlet-local-backend',
    apply: 'serve',
    configureServer(server) {
      const base = (server.config.base || '/').replace(/\/$/, '');
      const prefix = `${base}/__local/`;

      // Re-apply setup.sql when the SQL sources change, so edits take effect live.
      server.watcher.on('change', (file) => {
        if (file.endsWith('.sql') && dbPromise) {
          void dbPromise.then((d) => d.migrate()).then(
            () => server.config.logger.info('  sandbox: re-applied setup.sql', { timestamp: true }),
            (err) => server.config.logger.error(`  sandbox: setup.sql failed — ${(err as Error).message}`),
          );
        }
      });

      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith(prefix)) return next();
        const path = req.url.slice(prefix.length).split('?')[0];
        try {
          if (req.method === 'POST' && path === 'auth') {
            const { email, password } = JSON.parse((await readBody(req)).toString() || '{}');
            const r = await (await db()).signIn(String(email ?? ''), String(password ?? ''));
            if (!r.ok || !r.id) return send(res, 401, { error: { message: r.error ?? 'Invalid login credentials' } });
            const token = randomBytes(24).toString('hex');
            sessions[token] = { userId: r.id, email: r.email! };
            writeFileSync(SESSIONS, JSON.stringify(sessions));
            return send(res, 200, { data: { token, userId: r.id, email: r.email } });
          }

          if (req.method === 'POST' && path === 'rpc') {
            const { fn, args } = JSON.parse((await readBody(req)).toString() || '{}');
            const who = gm(req);
            const caller: Caller = who
              ? { role: 'authenticated', userId: who.userId, email: who.email, headers: { 'user-agent': String(req.headers['user-agent'] ?? '') } }
              : { role: 'anon', headers: { 'user-agent': String(req.headers['user-agent'] ?? '') } };
            const data = await (await db()).rpc(String(fn), args ?? {}, caller);
            return send(res, 200, { data });
          }

          if (req.method === 'POST' && path === 'media') {
            if (!gm(req)) return send(res, 403, { error: { message: 'not_admin' } });
            const ext = (new URL(req.url, 'http://x').searchParams.get('ext') ?? 'jpg').replace(/[^a-z0-9]/gi, '').slice(0, 5) || 'jpg';
            const name = `${randomUUID()}.${ext}`;
            writeFileSync(join(MEDIA, name), await readBody(req));
            return send(res, 200, { data: `media/${name}` });
          }

          if (req.method === 'POST' && path === 'media-delete') {
            if (!gm(req)) return send(res, 403, { error: { message: 'not_admin' } });
            const { paths } = JSON.parse((await readBody(req)).toString() || '{}');
            for (const p of (paths as string[]) ?? []) {
              const file = normalize(join(MEDIA, String(p).replace(/^media\//, '')));
              if (file.startsWith(MEDIA) && existsSync(file)) rmSync(file);
            }
            return send(res, 200, { data: true });
          }

          if (req.method === 'GET' && path.startsWith('media/media/')) {
            const file = normalize(join(MEDIA, decodeURIComponent(path.slice('media/media/'.length))));
            if (!file.startsWith(MEDIA) || !existsSync(file)) {
              res.statusCode = 404;
              return res.end();
            }
            res.setHeader('content-type', MIME[file.split('.').pop()!.toLowerCase()] ?? 'application/octet-stream');
            res.setHeader('cache-control', 'public, max-age=31536000, immutable');
            return res.end(readFileSync(file));
          }

          return send(res, 404, { error: { message: 'not_found' } });
        } catch (err) {
          const e = err as { message?: string; code?: string };
          return send(res, 400, { error: { message: e.message ?? String(err), code: e.code } });
        }
      });
    },
  };
}
