/**
 * Runs the real database layer (supabase/setup.sql) inside PGlite — Postgres
 * compiled to WebAssembly — with small stand-ins for Supabase's auth/storage
 * schemas. Powers the test suite and the `npm run dev` sandbox, so both
 * exercise exactly the SQL that ships to Supabase.
 */
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSetupSql } from '../scripts/bundle-sql.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const IDENT = /^[a-z_][a-z0-9_]*$/;

export interface Caller {
  role: 'anon' | 'authenticated';
  userId?: string;
  email?: string;
  headers?: Record<string, string>;
}

export class RpcError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

export class LocalDb {
  private queue: Promise<unknown> = Promise.resolve();

  private constructor(readonly pg: PGlite) {}

  static async create(dataDir?: string, opts: { migrate?: boolean } = {}): Promise<LocalDb> {
    const options = { extensions: { pgcrypto } };
    const pg = dataDir ? new PGlite(dataDir, options) : new PGlite(options);
    await pg.waitReady;
    const db = new LocalDb(pg);
    // `migrate: false` gives an empty database (the upgrade tests install an old schema first).
    if (opts.migrate !== false) await db.migrate();
    return db;
  }

  /** Apply stubs + the bundled setup. Idempotent, like the real thing. */
  async migrate(): Promise<void> {
    await this.serial(async () => {
      await this.pg.exec(readFileSync(join(ROOT, 'db/local/stubs.sql'), 'utf8'));
      await this.pg.exec(buildSetupSql());
    });
  }

  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => undefined);
    return run;
  }

  /** Call a public function the way PostgREST would: named args, one transaction, as `caller`. */
  async rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}, caller: Caller = { role: 'anon' }): Promise<T> {
    if (!IDENT.test(fn)) throw new RpcError(`invalid function ${fn}`, 'PGRST202');
    const names = Object.keys(args).filter((k) => args[k] !== undefined);
    for (const n of names) if (!IDENT.test(n)) throw new RpcError(`invalid argument ${n}`, 'PGRST202');
    const params = names.map((n) => {
      const v = args[n];
      if (v === null) return null;
      if (typeof v === 'object') return JSON.stringify(v);
      return String(v);
    });
    const call = `select to_jsonb(public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')})) as r`;
    const claims =
      caller.role === 'authenticated' ? JSON.stringify({ sub: caller.userId, email: caller.email, role: 'authenticated' }) : '';
    const headers = JSON.stringify({ 'user-agent': 'Local sandbox', 'x-forwarded-for': '127.0.0.1', ...(caller.headers ?? {}) });

    return this.serial(async () => {
      await this.pg.exec('begin');
      try {
        await this.pg.exec(`set local role ${caller.role === 'authenticated' ? 'authenticated' : 'anon'}`);
        await this.pg.query(
          `select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true), set_config('request.headers', $3, true)`,
          [claims, caller.userId ?? '', headers],
        );
        const res = await this.pg.query<{ r: T }>(call, params);
        await this.pg.exec('commit');
        return res.rows[0]?.r as T;
      } catch (err) {
        await this.pg.exec('rollback');
        const e = err as { message?: string; code?: string };
        throw new RpcError(e.message ?? String(err), e.code ?? 'XX000');
      }
    });
  }

  /** Run a superuser SQL script (several statements, $$ bodies allowed). For tests. */
  async exec(script: string): Promise<void> {
    await this.serial(async () => {
      await this.pg.exec(script);
    });
  }

  /** Superuser SQL, for tests that need to poke at internals. */
  async sql<T = Record<string, unknown>>(query: string, params: unknown[] = []): Promise<T[]> {
    return this.serial(async () => (await this.pg.query<T>(query, params)).rows);
  }

  async signIn(email: string, password: string): Promise<{ ok: boolean; id?: string; email?: string; error?: string }> {
    return this.rpc('local_auth_signin', { p_email: email, p_password: password }, { role: 'anon' });
  }

  async close(): Promise<void> {
    await this.pg.close();
  }
}
