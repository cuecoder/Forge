import { randomUUID } from 'node:crypto';
import { HttpException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { sha256Hex, type EnvService } from '@app/common';
import {
  invites,
  sessions,
  tenants,
  users,
  type ControlDbService,
} from '@app/db';
import { AuthService } from './auth.service';
import { TokenService } from './token.service';

type Row = Record<string, unknown>;

interface StubState {
  users: Row[];
  sessions: Row[];
  tenants: Row[];
  invites: Row[];
}

const dialect = new PgDialect();

function snakeToCamel(name: string): string {
  return name.replace(/_([a-z])/g, (_, char: string) => char.toUpperCase());
}

function toTime(value: unknown): number {
  return value instanceof Date
    ? value.getTime()
    : new Date(String(value)).getTime();
}

/**
 * Compiles a drizzle where-condition into a row predicate by rendering it to
 * SQL text and interpreting the small set of clause shapes AuthService uses
 * (`eq`, `and`, `isNull`, `gt` on timestamps, and the raw `lower(col) = $n`
 * template).
 */
function compileWhere(cond: SQL | undefined): (row: Row) => boolean {
  if (!cond) {
    return () => true;
  }
  const { sql: text, params } = dialect.sqlToQuery(cond);
  const stripped =
    text.startsWith('(') && text.endsWith(')') ? text.slice(1, -1) : text;
  const clauses = stripped.split(' and ');

  const predicates = clauses.map((clause): ((row: Row) => boolean) => {
    let match = /^lower\("\w+"\."(\w+)"\) = \$(\d+)$/.exec(clause);
    if (match) {
      const key = snakeToCamel(match[1]);
      const value = params[Number(match[2]) - 1];
      return (row) => String(row[key]).toLowerCase() === value;
    }
    match = /^"\w+"\."(\w+)" = \$(\d+)$/.exec(clause);
    if (match) {
      const key = snakeToCamel(match[1]);
      const value = params[Number(match[2]) - 1];
      return (row) => row[key] === value;
    }
    match = /^"\w+"\."(\w+)" > \$(\d+)$/.exec(clause);
    if (match) {
      const key = snakeToCamel(match[1]);
      const value = params[Number(match[2]) - 1];
      return (row) => toTime(row[key]) > toTime(value);
    }
    match = /^"\w+"\."(\w+)" is null$/.exec(clause);
    if (match) {
      const key = snakeToCamel(match[1]);
      return (row) => row[key] === null || row[key] === undefined;
    }
    throw new Error(`Unsupported where clause in stub: ${clause}`);
  });

  return (row) => predicates.every((predicate) => predicate(row));
}

/** Minimal in-memory stand-in for ControlDbService's drizzle handle. */
class FakeControlDb {
  constructor(readonly state: StubState) {}

  get db(): unknown {
    return this.makeDb();
  }

  private makeDb(): unknown {
    return {
      select: () => ({
        from: (table: unknown) => {
          const rows = this.rowsFor(table);
          let filtered = rows;
          const builder = {
            where: (cond?: SQL) => {
              filtered = rows.filter(compileWhere(cond));
              return builder;
            },
            orderBy: () => builder,
            limit: (n: number) =>
              Promise.resolve(filtered.slice(0, n).map((row) => ({ ...row }))),
          };
          return builder;
        },
      }),
      update: (table: unknown) => ({
        set: (values: Row) => ({
          where: (cond?: SQL) => {
            const matched = this.rowsFor(table).filter(compileWhere(cond));
            for (const row of matched) {
              Object.assign(row, values);
            }
            const promise = Promise.resolve(matched.map((row) => ({ ...row })));
            return {
              returning: () => promise,
              then: (
                onFulfilled?: (value: Row[]) => unknown,
                onRejected?: (reason: unknown) => unknown,
              ) => promise.then(onFulfilled, onRejected),
            };
          },
        }),
      }),
      insert: (table: unknown) => ({
        values: (vals: Row | Row[]) => {
          const inserted = (Array.isArray(vals) ? vals : [vals]).map((v) => ({
            id: randomUUID(),
            createdAt: new Date(),
            revokedAt: null,
            lastUsedAt: null,
            lastLoginAt: null,
            ...v,
          }));
          this.rowsFor(table).push(...inserted);
          const promise = Promise.resolve(inserted.map((row) => ({ ...row })));
          return {
            returning: () => promise,
            then: (
              onFulfilled?: (value: Row[]) => unknown,
              onRejected?: (reason: unknown) => unknown,
            ) => promise.then(onFulfilled, onRejected),
          };
        },
      }),
      transaction: <T>(fn: (tx: unknown) => Promise<T>): Promise<T> =>
        fn(this.makeDb()),
    };
  }

  private rowsFor(table: unknown): Row[] {
    if (table === users) return this.state.users;
    if (table === sessions) return this.state.sessions;
    if (table === tenants) return this.state.tenants;
    if (table === invites) return this.state.invites;
    throw new Error('Unsupported table in stub');
  }
}

async function expectHttpError(fn: () => Promise<unknown>): Promise<HttpException> {
  try {
    await fn();
  } catch (error) {
    if (error instanceof HttpException) {
      return error;
    }
    throw error;
  }
  throw new Error('Expected the call to throw an HttpException');
}

describe('AuthService', () => {
  let state: StubState;
  let service: AuthService;

  const envStub = {
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'unit-test-secret-that-is-long-enough!',
      JWT_ACCESS_TTL: '15m',
      JWT_REFRESH_TTL: '30d',
    },
  } as EnvService;

  const tokenService = new TokenService(new JwtService({}), envStub);

  function seedUser(overrides: Row = {}): Row {
    const user: Row = {
      id: randomUUID(),
      tenantId: randomUUID(),
      email: 'known@example.com',
      name: 'Known User',
      passwordHash: 'not-a-real-hash',
      role: 'member',
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...overrides,
    };
    state.users.push(user);
    return user;
  }

  function seedSession(
    userId: string,
    overrides: Row = {},
  ): { token: string; session: Row } {
    const pair = tokenService.newRefreshToken();
    const session: Row = {
      id: randomUUID(),
      userId,
      refreshTokenHash: pair.hash,
      familyId: randomUUID(),
      userAgent: null,
      ip: null,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      lastUsedAt: null,
      createdAt: new Date(),
      ...overrides,
    };
    state.sessions.push(session);
    return { token: pair.token, session };
  }

  beforeEach(() => {
    state = { users: [], sessions: [], tenants: [], invites: [] };
    const controlDb = new FakeControlDb(state) as unknown as ControlDbService;
    service = new AuthService(controlDb, tokenService);
  });

  describe('login', () => {
    it('returns an identical 401 for unknown email and wrong password', async () => {
      seedUser({
        passwordHash: await argon2.hash('correct-password', {
          type: argon2.argon2id,
        }),
      });

      const unknownEmail = await expectHttpError(() =>
        service.login(
          { email: 'nobody@example.com', password: 'whatever-pw' },
          {},
        ),
      );
      const wrongPassword = await expectHttpError(() =>
        service.login(
          { email: 'known@example.com', password: 'wrong-password' },
          {},
        ),
      );

      expect(unknownEmail.getStatus()).toBe(401);
      expect(wrongPassword.getStatus()).toBe(401);
      expect(unknownEmail.getResponse()).toEqual(wrongPassword.getResponse());
      expect(unknownEmail.getResponse()).toMatchObject({
        code: 'INVALID_CREDENTIALS',
      });
    });

    it('issues an access token and a refresh session on success', async () => {
      const user = seedUser({
        passwordHash: await argon2.hash('correct-password', {
          type: argon2.argon2id,
        }),
      });

      const result = await service.login(
        { email: 'Known@Example.com', password: 'correct-password' },
        { userAgent: 'jest', ip: '127.0.0.1' },
      );

      expect(result.body.accessToken).toBeTruthy();
      expect(result.body.user).toMatchObject({
        id: user.id,
        email: 'known@example.com',
        role: 'member',
      });
      expect(state.sessions).toHaveLength(1);
      expect(state.sessions[0]).toMatchObject({
        userId: user.id,
        refreshTokenHash: sha256Hex(result.refreshToken),
        userAgent: 'jest',
        ip: '127.0.0.1',
        revokedAt: null,
      });
      expect(user.lastLoginAt).toBeInstanceOf(Date);
    });
  });

  describe('refresh', () => {
    it('rotates the refresh token within the same family', async () => {
      const user = seedUser();
      const { token, session } = seedSession(user.id as string);

      const result = await service.refresh(token, {});

      expect(result.body.accessToken).toBeTruthy();
      expect(result.refreshToken).not.toBe(token);
      // The presented session is retired…
      expect(session.revokedAt).toBeInstanceOf(Date);
      // …and replaced by a new one in the same rotation family.
      expect(state.sessions).toHaveLength(2);
      const rotated = state.sessions.find(
        (row) => row.refreshTokenHash === sha256Hex(result.refreshToken),
      );
      expect(rotated).toBeDefined();
      expect(rotated?.familyId).toBe(session.familyId);
      expect(rotated?.revokedAt).toBeNull();
    });

    it('revokes the whole family when a rotated token is reused', async () => {
      const user = seedUser();
      const { token, session } = seedSession(user.id as string);

      const first = await service.refresh(token, {});
      // Age the rotation past the concurrency grace window so the reuse
      // reads as theft rather than a racing tab.
      session.revokedAt = new Date(Date.now() - 60_000);

      const reuse = await expectHttpError(() => service.refresh(token, {}));
      expect(reuse.getStatus()).toBe(401);
      expect(reuse.getResponse()).toMatchObject({ code: 'SESSION_REVOKED' });

      const family = state.sessions.filter(
        (row) => row.familyId === session.familyId,
      );
      expect(family.length).toBeGreaterThanOrEqual(2);
      for (const member of family) {
        expect(member.revokedAt).toBeInstanceOf(Date);
      }

      // The legitimately rotated token was collaterally revoked too.
      const rotated = state.sessions.find(
        (row) => row.refreshTokenHash === sha256Hex(first.refreshToken),
      );
      rotated!.revokedAt = new Date(Date.now() - 60_000);
      const rotatedReuse = await expectHttpError(() =>
        service.refresh(first.refreshToken, {}),
      );
      expect(rotatedReuse.getResponse()).toMatchObject({
        code: 'SESSION_REVOKED',
      });
    });

    it('treats immediate reuse of a just-rotated token as a benign race', async () => {
      const user = seedUser();
      const { token, session } = seedSession(user.id as string);

      const first = await service.refresh(token, {});

      const raced = await expectHttpError(() => service.refresh(token, {}));
      expect(raced.getStatus()).toBe(401);
      expect(raced.getResponse()).toMatchObject({ code: 'SESSION_EXPIRED' });

      // The family survives: the winner's rotated token still refreshes.
      const rotated = state.sessions.find(
        (row) => row.refreshTokenHash === sha256Hex(first.refreshToken),
      );
      expect(rotated?.familyId).toBe(session.familyId);
      expect(rotated?.revokedAt).toBeNull();
      const second = await service.refresh(first.refreshToken, {});
      expect(second.body.accessToken).toBeTruthy();
    });

    it('rejects an unknown refresh token', async () => {
      const error = await expectHttpError(() =>
        service.refresh('never-issued-token', {}),
      );
      expect(error.getStatus()).toBe(401);
      expect(error.getResponse()).toMatchObject({
        code: 'INVALID_REFRESH_TOKEN',
      });
    });

    it('rejects an expired session', async () => {
      const user = seedUser();
      const { token } = seedSession(user.id as string, {
        expiresAt: new Date(Date.now() - 1_000),
      });

      const error = await expectHttpError(() => service.refresh(token, {}));
      expect(error.getStatus()).toBe(401);
      expect(error.getResponse()).toMatchObject({ code: 'SESSION_EXPIRED' });
    });

    it('rejects a missing refresh token', async () => {
      const error = await expectHttpError(() => service.refresh(undefined, {}));
      expect(error.getStatus()).toBe(401);
    });
  });
});
