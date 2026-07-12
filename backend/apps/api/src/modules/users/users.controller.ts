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
  CreateInviteRequestSchema,
  UpdateUserRequestSchema,
  zUuid,
  type CreateInviteRequest,
  type Invite,
  type InviteResponse,
  type OkResponse,
  type TeamMember,
  type UpdateUserRequest,
} from '@forge/contracts';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  async listMembers(): Promise<TeamMember[]> {
    return this.usersService.listMembers();
  }

  @Get('invites')
  @Roles('admin')
  async listInvites(): Promise<Invite[]> {
    return this.usersService.listInvites();
  }

  @Post('invites')
  @Roles('admin')
  async createInvite(
    @Body(new ZodValidationPipe(CreateInviteRequestSchema))
    body: CreateInviteRequest,
  ): Promise<InviteResponse> {
    return this.usersService.createInvite(body);
  }

  @Delete('invites/:id')
  @Roles('admin')
  async deleteInvite(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
  ): Promise<OkResponse> {
    return this.usersService.deleteInvite(id);
  }

  @Patch(':id')
  @Roles('admin')
  async updateUser(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
    @Body(new ZodValidationPipe(UpdateUserRequestSchema))
    body: UpdateUserRequest,
  ): Promise<TeamMember> {
    return this.usersService.updateUser(id, body);
  }

  @Delete(':id')
  @Roles('admin')
  async deleteUser(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
  ): Promise<OkResponse> {
    return this.usersService.deleteUser(id);
  }
}
