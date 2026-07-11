import {
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { EnvService } from '@app/common';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as controlSchema from './control/schema';
import { runControlMigrations } from './migrate';

/**
 * Owns the connection pool to the global control database and runs pending
 * control migrations at boot. Exposes a typed drizzle handle plus the raw
 * pool for the rare cases that need direct SQL.
 */
@Injectable()
export class ControlDbService implements OnModuleInit, OnModuleDestroy {
  private _pool: Pool | undefined;
  private _db: NodePgDatabase<typeof controlSchema> | undefined;

  constructor(private readonly envService: EnvService) {}

  async onModuleInit(): Promise<void> {
    this._pool = new Pool({
      connectionString: this.envService.env.CONTROL_DATABASE_URL,
      max: 10,
    });
    this._db = drizzle(this._pool, { schema: controlSchema });
    await runControlMigrations(this._pool);
  }

  get db(): NodePgDatabase<typeof controlSchema> {
    if (!this._db) {
      throw new Error('ControlDbService has not been initialized yet');
    }
    return this._db;
  }

  get pool(): Pool {
    if (!this._pool) {
      throw new Error('ControlDbService has not been initialized yet');
    }
    return this._pool;
  }

  async onModuleDestroy(): Promise<void> {
    if (this._pool) {
      await this._pool.end();
    }
  }
}
