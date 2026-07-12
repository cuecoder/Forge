import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { CryptoService } from '@app/common';
import { ConnectorsController } from './connectors.controller';
import { ConnectorsService } from './connectors.service';

@Module({
  imports: [JwtModule.register({})],
  controllers: [ConnectorsController],
  providers: [ConnectorsService, CryptoService],
})
export class ConnectorsModule {}
