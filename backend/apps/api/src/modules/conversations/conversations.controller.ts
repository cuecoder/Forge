import {
  Controller,
  Delete,
  Get,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  JwtAuthGuard,
  Roles,
  RolesGuard,
  ZodValidationPipe,
  type Page,
} from '@app/common';
import {
  ConversationListQuerySchema,
  zUuid,
  type Conversation,
  type ConversationListQuery,
  type Message,
  type OkResponse,
} from '@forge/contracts';
import { ConversationsService } from './conversations.service';

@Controller('conversations')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(ConversationListQuerySchema))
    query: ConversationListQuery,
  ): Promise<Page<Conversation>> {
    return this.conversations.list(query);
  }

  @Get(':id')
  get(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
  ): Promise<Conversation> {
    return this.conversations.get(id);
  }

  @Get(':id/messages')
  listMessages(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
  ): Promise<Message[]> {
    return this.conversations.listMessages(id);
  }

  @Delete(':id')
  @Roles('owner', 'admin')
  remove(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
  ): Promise<OkResponse> {
    return this.conversations.remove(id);
  }
}
