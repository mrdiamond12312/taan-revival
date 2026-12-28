import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '@/modules/auth/auth.module';
import { HealthModule } from '@/modules/health/health.module';
import { MatchModule } from '@/modules/match/match.module';
import { CreateUsersAndMatches1766700000000 } from '@/shared/database/migrations/1766700000000-create-users-and-matches';
import { AddMatchMode1766800000000 } from '@/shared/database/migrations/1766800000000-add-match-mode';
import { AddUserProgress1766900000000 } from '@/shared/database/migrations/1766900000000-add-user-progress';
import { CreateOwnedItems1767000000000 } from '@/shared/database/migrations/1767000000000-create-owned-items';
import { CreateBingo1767100000000 } from '@/shared/database/migrations/1767100000000-create-bingo';
import { AddUserCharacter1767200000000 } from '@/shared/database/migrations/1767200000000-add-user-character';
import { CreateFriendships1767300000000 } from '@/shared/database/migrations/1767300000000-create-friendships';
import { AddItemDyes1767400000000 } from '@/shared/database/migrations/1767400000000-add-item-dyes';
import { AddUserSilver1767500000000 } from '@/shared/database/migrations/1767500000000-add-user-silver';
import { CreateSocial1767600000000 } from '@/shared/database/migrations/1767600000000-create-social';
import { AddItemExpiry1767700000000 } from '@/shared/database/migrations/1767700000000-add-item-expiry';
import { SnakeNamingStrategy } from '@/shared/database/snake-naming.strategy';
import { ApiConfigService } from '@/shared/services/api-config.service';
import { SharedModule } from '@/shared/shared.module';

@Module({
  imports: [
    SharedModule,
    TypeOrmModule.forRootAsync({
      inject: [ApiConfigService],
      useFactory: (config: ApiConfigService) => ({
        type: 'postgres',
        url: config.databaseUrl,
        autoLoadEntities: true,
        namingStrategy: new SnakeNamingStrategy(),
        migrations: [
          CreateUsersAndMatches1766700000000,
          AddMatchMode1766800000000,
          AddUserProgress1766900000000,
          CreateOwnedItems1767000000000,
          CreateBingo1767100000000,
          AddUserCharacter1767200000000,
          CreateFriendships1767300000000,
          AddItemDyes1767400000000,
          AddUserSilver1767500000000,
          CreateSocial1767600000000,
          AddItemExpiry1767700000000,
        ],
        migrationsRun: true,
      }),
    }),
    HealthModule,
    AuthModule,
    MatchModule,
  ],
})
export class AppModule {}
