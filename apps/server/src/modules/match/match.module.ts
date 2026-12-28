import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '@/modules/auth/auth.module';
import { FriendModule } from '@/modules/friend/friend.module';
import { MatchEntity } from '@/modules/match/domains/entities/match.entity';
import { MatchGateway } from '@/modules/match/gateways/match.gateway';
import { MatchRepository } from '@/modules/match/repositories/match.repository';
import { BotBrainService } from '@/modules/match/services/bot-brain.service';
import { MatchService } from '@/modules/match/services/match.service';
import { ResultCardService } from '@/modules/match/services/result-card.service';
import { RoomModule } from '@/modules/room/room.module';
import { SocialModule } from '@/modules/social/social.module';
import { UserModule } from '@/modules/user/user.module';
import { WardrobeModule } from '@/modules/wardrobe/wardrobe.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([MatchEntity]),
    AuthModule,
    FriendModule,
    RoomModule,
    SocialModule,
    UserModule,
    WardrobeModule,
  ],
  providers: [MatchRepository, ResultCardService, BotBrainService, MatchService, MatchGateway],
})
export class MatchModule {}
