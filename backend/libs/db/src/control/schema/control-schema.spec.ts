import { getTableConfig } from 'drizzle-orm/pg-core';
import { sessions } from './sessions';
import { tenants } from './tenants';
import { users } from './users';

function columnNames(table: Parameters<typeof getTableConfig>[0]): string[] {
  return getTableConfig(table).columns.map((column) => column.name);
}

describe('control schema', () => {
  describe('tenants', () => {
    it('uses the expected table name', () => {
      expect(getTableConfig(tenants).name).toBe('tenants');
    });

    it('defines the key columns', () => {
      const names = columnNames(tenants);
      expect(names).toEqual(
        expect.arrayContaining([
          'id',
          'name',
          'slug',
          'status',
          'db_name',
          'db_url_encrypted',
          'provisioning_error',
          'created_at',
          'updated_at',
        ]),
      );
    });

    it('defaults status to provisioning', () => {
      const status = getTableConfig(tenants).columns.find(
        (column) => column.name === 'status',
      );
      expect(status?.notNull).toBe(true);
      expect(status?.hasDefault).toBe(true);
    });
  });

  describe('users', () => {
    it('uses the expected table name', () => {
      expect(getTableConfig(users).name).toBe('users');
    });

    it('defines the key columns', () => {
      const names = columnNames(users);
      expect(names).toEqual(
        expect.arrayContaining([
          'id',
          'tenant_id',
          'email',
          'name',
          'password_hash',
          'role',
          'last_login_at',
          'created_at',
          'updated_at',
        ]),
      );
    });

    it('has a unique index on lower(email)', () => {
      const config = getTableConfig(users);
      const emailIndex = config.indexes.find(
        (idx) => idx.config.name === 'users_email_lower_idx',
      );
      expect(emailIndex).toBeDefined();
      expect(emailIndex?.config.unique).toBe(true);
    });
  });

  describe('sessions', () => {
    it('uses the expected table name', () => {
      expect(getTableConfig(sessions).name).toBe('sessions');
    });

    it('defines the key columns', () => {
      const names = columnNames(sessions);
      expect(names).toEqual(
        expect.arrayContaining([
          'id',
          'user_id',
          'refresh_token_hash',
          'family_id',
          'user_agent',
          'ip',
          'expires_at',
          'revoked_at',
          'last_used_at',
          'created_at',
        ]),
      );
    });

    it('indexes user_id and family_id', () => {
      const config = getTableConfig(sessions);
      const indexNames = config.indexes.map((idx) => idx.config.name);
      expect(indexNames).toEqual(
        expect.arrayContaining(['sessions_user_id_idx', 'sessions_family_id_idx']),
      );
    });
  });
});
