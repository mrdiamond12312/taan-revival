import { Module } from '@nestjs/common';

import { MapService } from '@/modules/room/services/map.service';
import { RoomService } from '@/modules/room/services/room.service';

@Module({ providers: [MapService, RoomService], exports: [MapService, RoomService] })
export class RoomModule {}
