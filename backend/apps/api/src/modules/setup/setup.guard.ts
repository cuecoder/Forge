import {
  CanActivate,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { count } from 'drizzle-orm';
import { ControlDbService, users } from '@app/db';

/** Blocks the first-run setup endpoint once any user exists. */
@Injectable()
export class SetupGuard implements CanActivate {
  constructor(private readonly controlDb: ControlDbService) {}

  async canActivate(): Promise<boolean> {
    const [row] = await this.controlDb.db
      .select({ value: count() })
      .from(users);
    if ((row?.value ?? 0) > 0) {
      throw new ForbiddenException({
        code: 'SETUP_ALREADY_COMPLETE',
        message: 'Setup has already been completed',
      });
    }
    return true;
  }
}
