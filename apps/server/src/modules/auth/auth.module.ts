import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { SESSION_DURATION } from '@/modules/auth/auth.constants';
import { AuthController } from '@/modules/auth/controllers/auth.controller';
import { AuthService } from '@/modules/auth/services/auth.service';
import { UserModule } from '@/modules/user/user.module';
import { ApiConfigService } from '@/shared/services/api-config.service';

@Module({
  imports: [
    UserModule,
    JwtModule.registerAsync({
      inject: [ApiConfigService],
      useFactory: (config: ApiConfigService) => ({
        secret: config.jwtSecret,
        signOptions: { expiresIn: SESSION_DURATION / 1000 },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService],
  exports: [AuthService],
})
export class AuthModule {}
