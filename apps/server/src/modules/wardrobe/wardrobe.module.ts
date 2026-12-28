import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '@/modules/auth/auth.module';
import { UserModule } from '@/modules/user/user.module';
import { BingoController } from '@/modules/wardrobe/controllers/bingo.controller';
import { CharacterController } from '@/modules/wardrobe/controllers/character.controller';
import { ShopController } from '@/modules/wardrobe/controllers/shop.controller';
import { WardrobeController } from '@/modules/wardrobe/controllers/wardrobe.controller';
import { BingoCardEntity } from '@/modules/wardrobe/domains/entities/bingo-card.entity';
import { OwnedGemEntity } from '@/modules/wardrobe/domains/entities/owned-gem.entity';
import { OwnedItemEntity } from '@/modules/wardrobe/domains/entities/owned-item.entity';
import { OwnedJewelryEntity } from '@/modules/wardrobe/domains/entities/owned-jewelry.entity';
import { BingoRepository } from '@/modules/wardrobe/repositories/bingo.repository';
import { WardrobeRepository } from '@/modules/wardrobe/repositories/wardrobe.repository';
import { BingoService } from '@/modules/wardrobe/services/bingo.service';
import { CatalogService } from '@/modules/wardrobe/services/catalog.service';
import { WardrobeService } from '@/modules/wardrobe/services/wardrobe.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      OwnedItemEntity,
      OwnedJewelryEntity,
      OwnedGemEntity,
      BingoCardEntity,
    ]),
    AuthModule,
    UserModule,
  ],
  controllers: [CharacterController, ShopController, WardrobeController, BingoController],
  providers: [WardrobeRepository, BingoRepository, CatalogService, WardrobeService, BingoService],
  exports: [WardrobeService],
})
export class WardrobeModule {}
