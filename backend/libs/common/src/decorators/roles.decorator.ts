import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '@forge/contracts';

export const ROLES_KEY = 'roles';

/**
 * Restricts a route to the given roles. Higher roles in the hierarchy
 * (owner > admin > member) always satisfy lower requirements.
 */
export const Roles = (...roles: Array<'owner' | 'admin' | 'member'>) =>
  SetMetadata(ROLES_KEY, roles satisfies UserRole[]);
