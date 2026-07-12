import { AsyncLocalStorage } from 'node:async_hooks';

export interface TenantContext {
  tenantId: string;
  userId?: string;
  role?: string;
}

const storage = new AsyncLocalStorage<TenantContext>();

export const tenantContext = {
  run<T>(ctx: TenantContext, fn: () => T): T {
    return storage.run(ctx, fn);
  },
  get(): TenantContext | undefined {
    return storage.getStore();
  },
  /** Throws when called outside a tenant-scoped request or job. */
  require(): TenantContext {
    const ctx = storage.getStore();
    if (!ctx) {
      throw new Error('Tenant context is not set for this execution scope');
    }
    return ctx;
  },
};
