import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { RoomModule } from '@/modules/room/room.module';
import { GuildMemberEntity } from '@/modules/social/domains/entities/guild-member.entity';
import { GuildEntity } from '@/modules/social/domains/entities/guild.entity';
import { LetterEntity } from '@/modules/social/domains/entities/letter.entity';
import { RankingEntity } from '@/modules/social/domains/entities/ranking.entity';
import { SoulMateEntity } from '@/modules/social/domains/entities/soul-mate.entity';
import { SocialGateway } from '@/modules/social/gateways/social.gateway';
import { GuildRepository } from '@/modules/social/repositories/guild.repository';
import { LetterRepository } from '@/modules/social/repositories/letter.repository';
import { RankingRepository } from '@/modules/social/repositories/ranking.repository';
import { SoulMateRepository } from '@/modules/social/repositories/soul-mate.repository';
import { ChatLimitService } from '@/modules/social/services/chat-limit.service';
import { GuildService } from '@/modules/social/services/guild.service';
import { MailService } from '@/modules/social/services/mail.service';
import { RankingService } from '@/modules/social/services/ranking.service';
import { SoulMateService } from '@/modules/social/services/soul-mate.service';
import { UserModule } from '@/modules/user/user.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      GuildEntity,
      GuildMemberEntity,
      LetterEntity,
      RankingEntity,
      SoulMateEntity,
    ]),
    RoomModule,
    UserModule,
  ],
  providers: [
    GuildRepository,
    LetterRepository,
    RankingRepository,
    SoulMateRepository,
    ChatLimitService,
    GuildService,
    MailService,
    RankingService,
    SoulMateService,
    SocialGateway,
  ],
  exports: [ChatLimitService, GuildService, RankingService, SoulMateService, SocialGateway],
})
export class SocialModule {}
