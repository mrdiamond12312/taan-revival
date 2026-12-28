import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { FriendshipEntity } from '@/modules/friend/domains/entities/friendship.entity';
import { FriendRepository } from '@/modules/friend/repositories/friend.repository';
import { FriendService } from '@/modules/friend/services/friend.service';
import { UserModule } from '@/modules/user/user.module';

@Module({
  imports: [TypeOrmModule.forFeature([FriendshipEntity]), UserModule],
  providers: [FriendRepository, FriendService],
  exports: [FriendService],
})
export class FriendModule {}
