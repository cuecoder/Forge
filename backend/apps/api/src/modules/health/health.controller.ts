import { Controller, Get } from '@nestjs/common';

@Controller()
export class HealthController {
  /** Liveness probe; excluded from the global `api/v1` prefix. */
  @Get('healthz')
  check(): { status: string } {
    return { status: 'ok' };
  }
}
