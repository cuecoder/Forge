import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@app/common';
import type { DashboardStats } from '@forge/contracts';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('stats')
  stats(): Promise<DashboardStats> {
    return this.dashboard.stats();
  }
}
