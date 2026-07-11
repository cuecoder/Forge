import { Global, Module } from '@nestjs/common';
import { EnvService } from './env.service';
import { CryptoService } from '../crypto/crypto.service';

@Global()
@Module({
  providers: [EnvService, CryptoService],
  exports: [EnvService, CryptoService],
})
export class EnvModule {}
