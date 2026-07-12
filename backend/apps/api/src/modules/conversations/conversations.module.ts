import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConversationsController } from './conversations.controller';
import { ConversationsService } from './conversations.service';

@Module({
  imports: [JwtModule.register({})],
  controllers: [ConversationsController],
  providers: [ConversationsService],
})
export class ConversationsModule {}
