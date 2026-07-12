import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  JwtAuthGuard,
  Roles,
  RolesGuard,
  ZodValidationPipe,
} from '@app/common';
import {
  CreateTenantRequestSchema,
  UpdateTenantRequestSchema,
  zUuid,
  type CreateTenantRequest,
  type OkResponse,
  type Tenant,
  type UpdateTenantRequest,
} from '@forge/contracts';
import { TenantsService } from './tenants.service';

@Controller('tenants')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Get(':id')
  async getTenant(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
  ): Promise<Tenant> {
    return this.tenantsService.getTenant(id);
  }

  @Patch(':id')
  @Roles('owner')
  async updateTenant(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
    @Body(new ZodValidationPipe(UpdateTenantRequestSchema))
    body: UpdateTenantRequest,
  ): Promise<Tenant> {
    return this.tenantsService.updateTenant(id, body);
  }

  @Post()
  @Roles('owner')
  async createTenant(
    @Body(new ZodValidationPipe(CreateTenantRequestSchema))
    body: CreateTenantRequest,
  ): Promise<Tenant> {
    return this.tenantsService.createTenant(body);
  }

  @Delete(':id')
  @Roles('owner')
  async deleteTenant(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
  ): Promise<OkResponse> {
    return this.tenantsService.deleteTenant(id);
  }
}
