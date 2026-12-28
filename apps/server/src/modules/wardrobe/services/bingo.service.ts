import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  drawAbilities,
  drawReward,
  isCardComplete,
  isCellFull,
  isFitting,
  MAX_BINGO_CARDS,
  type TBingoCard,
  type TBingoReward,
} from '@taan/game';

import { UserDto } from '@/modules/user/domains/dtos/response/user.dto';
import { BingoDto } from '@/modules/wardrobe/domains/dtos/response/bingo.dto';
import {
  BingoRepository,
  type TFilling,
  type TPrize,
} from '@/modules/wardrobe/repositories/bingo.repository';
import { CatalogService } from '@/modules/wardrobe/services/catalog.service';
import { checkSale, getPoverty } from '@/modules/wardrobe/services/wardrobe.service';

const NO_CARD = 'You do not own this';

@Injectable()
export class BingoService {
  constructor(
    private readonly catalog: CatalogService,
    private readonly bingoRepository: BingoRepository,
  ) {}

  async get(userId: string): Promise<BingoDto> {
    const [cards, gems] = await Promise.all([
      this.bingoRepository.listCards(userId),
      this.bingoRepository.listGems(userId),
    ]);
    return {
      cards: cards.map(({ id, cardId, reward, filled }) => ({ id, cardId, reward, filled })),
      gems: gems.filter(({ count }) => count > 0).map(({ itemId, count }) => ({ itemId, count })),
    };
  }

  async buyCard({ id: userId, exp, sex }: UserDto, cardId: number): Promise<BingoDto> {
    const card = (await this.catalog.getBingo()).cards.find(({ id }) => id === cardId);
    const price = checkSale(card, exp);
    if (card && !isFitting(card, sex)) {
      throw new ForbiddenException('This does not fit your character');
    }
    const reward = drawReward(card?.rewards ?? [], Math.random);
    if (!reward) throw new NotFoundException('This is not for sale');
    const outcome = await this.bingoRepository.buyCard(
      userId,
      { cardId, reward },
      price,
      MAX_BINGO_CARDS,
    );
    if (outcome === 'full') throw new ConflictException('You have as many cards as you can');
    if (outcome === 'poor') throw new ForbiddenException(getPoverty(price));
    return this.get(userId);
  }

  async buyGems({ id: userId, exp }: UserDto, itemId: number, count: number): Promise<BingoDto> {
    const gem = (await this.catalog.getBingo()).gems.find(({ id }) => id === itemId);
    const { price, isSilver } = checkSale(gem, exp);
    const total = { price: price * count, isSilver };
    if (!(await this.bingoRepository.buyGems(userId, itemId, count, total))) {
      throw new ForbiddenException(getPoverty(total));
    }
    return this.get(userId);
  }

  async deleteCard(userId: string, id: number): Promise<BingoDto> {
    if (!(await this.bingoRepository.deleteCard(userId, id))) {
      throw new NotFoundException(NO_CARD);
    }
    return this.get(userId);
  }

  async fill(userId: string, id: number, index: number, jewelryId?: number): Promise<BingoDto> {
    const { cards } = await this.catalog.getBingo();
    const getFilling = ({ cardId, filled }: { cardId: number; filled: number[] }): TFilling => {
      const card = this.findCard(cards, cardId);
      const cell = card.cells[index];
      if (!cell || cell.kind === 'free' || isCellFull(card, filled, index)) {
        throw new BadRequestException('Nothing goes there');
      }
      return { kind: cell.kind, itemId: cell.itemId, jewelryId };
    };
    if ((await this.bingoRepository.fill(userId, id, index, getFilling)) === 'missing') {
      throw new ForbiddenException('You do not have what goes there');
    }
    return this.get(userId);
  }

  /** Gives away what is on a card that is complete. */
  async claim(userId: string, id: number): Promise<BingoDto> {
    const [{ cards, gems }, { jewelry }] = await Promise.all([
      this.catalog.getBingo(),
      this.catalog.getEquipment(),
    ]);
    const getPrize = (owned: {
      cardId: number;
      filled: number[];
      reward: TBingoReward;
    }): TPrize => {
      if (!isCardComplete(this.findCard(cards, owned.cardId), owned.filled)) {
        throw new ForbiddenException('This card is not complete');
      }
      const { itemId } = owned.reward;
      if (gems.some((gem) => gem.id === itemId)) return { kind: 'gem' };
      const piece = jewelry.find((o) => o.id === itemId);
      if (!piece) return { kind: 'outfit' };
      return { kind: 'jewelry', abilities: drawAbilities(piece.abilities, Math.random) };
    };
    const outcome = await this.bingoRepository.claim(userId, id, getPrize);
    if (outcome === 'missing') throw new NotFoundException(NO_CARD);
    if (outcome === 'owned') throw new ConflictException('You own this already');
    return this.get(userId);
  }

  private findCard(cards: TBingoCard[], cardId: number): TBingoCard {
    const card = cards.find(({ id }) => id === cardId);
    if (!card) throw new NotFoundException(NO_CARD);
    return card;
  }
}
