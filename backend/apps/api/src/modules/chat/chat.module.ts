import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AgentModule } from '@app/agent';
import { SettingsModule } from '../settings/settings.module';
import { ChatController } from './chat.controller';

@Module({
  imports: [JwtModule.register({}), AgentModule, SettingsModule],
  controllers: [ChatController],
})
export class ChatModule {}
