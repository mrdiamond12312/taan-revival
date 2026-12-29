import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  canDye,
  drawAbilities,
  getBotAbilities,
  getLevel,
  getSetAbilities,
  getTerms,
  isFitting,
  isSameDye,
  type TAbility,
  type TBotGear,
  type TDyes,
  type TGoods,
  type TOutfit,
} from '@taan/game';
import { Subject } from 'rxjs';

import type { TPlayer, UserDto } from '@/modules/user/domains/dtos/response/user.dto';
import { UserService } from '@/modules/user/services/user.service';
import { BuyDto } from '@/modules/wardrobe/domains/dtos/request/buy.dto';
import { CreateCharacterDto } from '@/modules/wardrobe/domains/dtos/request/create-character.dto';
import { GiveDto } from '@/modules/wardrobe/domains/dtos/request/give.dto';
import { WardrobeDto } from '@/modules/wardrobe/domains/dtos/response/wardrobe.dto';
import type { TPrice } from '@/modules/wardrobe/repositories/helpers/change-user';
import {
  type TSale,
  WardrobeRepository,
} from '@/modules/wardrobe/repositories/wardrobe.repository';
import { CatalogService } from '@/modules/wardrobe/services/catalog.service';

/** What others see of what someone wears, and what it does in a match. */
export type TLook = { outfit: number[]; dyes: TDyes; abilities: TAbility[] };

const NOT_FITTING = 'This does not fit your character';

/** Refuses what is not for sale, not for so many days, or not yet. Without `days` it is for good. */
export const checkSale = (
  goods: TGoods | undefined,
  exp: number,
  days?: number,
): Omit<TSale, 'itemId'> => {
  const term = goods && getTerms(goods).find((o) => o.days === days);
  if (!term) throw new NotFoundException('This is not for sale');
  if (getLevel(exp) < goods.level) throw new ForbiddenException('Your level is too low');
  const { price, isSilver = false, rubies = 0 } = term;
  return { price, isSilver, rubies, days };
};

export const getPoverty = ({ isSilver }: TPrice): string =>
  isSilver ? 'Not enough silver' : 'Not enough gold';

@Injectable()
export class WardrobeService {
  /** Whenever someone looks different, or is stronger. */
  readonly changes = new Subject<{ userId: string; look: TLook }>();
  /** Whenever someone got something from someone else. */
  readonly gifts = new Subject<{ userId: string; from: string; item: string }>();

  constructor(
    private readonly catalog: CatalogService,
    private readonly wardrobeRepository: WardrobeRepository,
    private readonly userService: UserService,
  ) {}

  async listShop(): Promise<TOutfit[]> {
    return (await this.catalog.list()).filter(({ price }) => price !== undefined);
  }

  /** Whoever asks: nothing that has run out is in it, and everyone sees when it was worn. */
  async getWardrobe(userId: string): Promise<WardrobeDto> {
    const isChanged = await this.wardrobeRepository.removeExpired(userId);
    const wardrobe = await this.readWardrobe(userId);
    if (isChanged) this.changes.next({ userId, look: await this.toLook(wardrobe) });
    return wardrobe;
  }

  private async readWardrobe(userId: string): Promise<WardrobeDto> {
    const [items, jewelry] = await Promise.all([
      this.wardrobeRepository.list(userId),
      this.wardrobeRepository.listJewelry(userId),
    ]);
    return {
      owned: items.map(({ itemId }) => itemId),
      worn: items.filter(({ isWorn }) => isWorn).map(({ itemId }) => itemId),
      dyes: Object.fromEntries(
        items.filter(({ dyes }) => dyes.length > 0).map(({ itemId, dyes }) => [itemId, dyes]),
      ),
      expires: Object.fromEntries(
        items.flatMap(({ itemId, expiresAt }) => (expiresAt ? [[itemId, expiresAt]] : [])),
      ),
      jewelry: jewelry.map(({ id, itemId, abilities, isWorn, expiresAt }) => ({
        id,
        itemId,
        abilities,
        isWorn,
        expiresAt,
      })),
    };
  }

  /** Once for each user. The clothes are a gift, whatever they cost: one of each type. */
  async createCharacter(
    user: UserDto,
    { name, sex, outfit, spare }: CreateCharacterDto,
  ): Promise<void> {
    const ids = [...outfit, ...spare];
    const items = (await this.listShop()).filter(({ id }) => ids.includes(id));
    if (items.length !== ids.length) throw new NotFoundException('This is not for sale');
    if (!items.every((item) => isFitting(item, sex))) throw new ForbiddenException(NOT_FITTING);
    if (new Set(items.map(({ type }) => type)).size !== items.length) {
      throw new BadRequestException('Only one of each kind');
    }
    const outcome = await this.wardrobeRepository.createCharacter(
      user.id,
      { name, sex },
      outfit,
      spare,
    );
    if (outcome === 'taken') throw new ConflictException('Somebody else has this name');
    if (outcome === 'exists') throw new ConflictException('You have a character already');
  }

  async getLook(userId: string): Promise<TLook> {
    return this.toLook(await this.getWardrobe(userId));
  }

  /** Works out what bots get from what they wear. */
  async getBotDresser(): Promise<(bot: TBotGear) => TAbility[]> {
    // Without the tables, which may not be converted, their clothes do nothing.
    const [outfits, { grades }] = await Promise.all([
      this.catalog.list(),
      this.catalog.getEquipment(),
    ]).catch(() => [[], { grades: {} }] as const);
    return (bot) => getBotAbilities(bot, outfits, grades);
  }

  /** Someone who owns it already may pay for it again, for more days or other colors. */
  async buy(user: UserDto, { itemId, days, dyes }: BuyDto): Promise<WardrobeDto> {
    const sale = await this.checkOutfit(user, user.sex, { itemId, days, dyes });
    this.checkOutcome(await this.wardrobeRepository.buy(user.id, sale), sale);
    const wardrobe = await this.getWardrobe(user.id);
    if (wardrobe.worn.includes(itemId)) {
      this.changes.next({ userId: user.id, look: await this.toLook(wardrobe) });
    }
    return wardrobe;
  }

  async buyJewelry(user: UserDto, { itemId, days }: BuyDto): Promise<WardrobeDto> {
    const { sale, abilities } = await this.checkJewelry(user, itemId, days);
    this.checkOutcome(await this.wardrobeRepository.buyJewelry(user.id, sale, abilities), sale);
    return this.getWardrobe(user.id);
  }

  /**
   * Buys clothes or jewelry for another player, by name. The level is asked of whoever pays, who
   * also gets the rubies: guesses. Bingo cards and gems cannot be given, as in the original.
   */
  async give(giver: TPlayer, { to, itemId, days, dyes }: GiveDto): Promise<void> {
    const receiver = await this.userService.findPlayerByName(to);
    if (!receiver) throw new NotFoundException('Nobody has this name');
    if (receiver.id === giver.id) throw new BadRequestException('This is you');
    const piece = (await this.catalog.getEquipment()).jewelry.find(({ id }) => id === itemId);
    if (piece) {
      const { sale, abilities } = await this.checkJewelry(giver, itemId, days);
      const outcome = await this.wardrobeRepository.buyJewelry(
        giver.id,
        sale,
        abilities,
        receiver.id,
      );
      this.checkOutcome(outcome, sale, 'They own this already');
    } else {
      const sale = await this.checkOutfit(giver, receiver.sex, { itemId, days, dyes });
      const outcome = await this.wardrobeRepository.buy(giver.id, sale, receiver.id);
      this.checkOutcome(outcome, sale, 'They own this already');
    }
    const item = piece ?? (await this.catalog.list()).find(({ id }) => id === itemId);
    this.gifts.next({ userId: receiver.id, from: giver.name, item: item?.name ?? '' });
  }

  /** Changes gold into silver. There is no way back. */
  async exchange(userId: string, silver: number): Promise<void> {
    if (!(await this.wardrobeRepository.exchange(userId, silver))) {
      throw new ForbiddenException('Not enough gold');
    }
  }

  async wear({ id: userId, sex }: UserDto, itemId: number, isWorn: boolean): Promise<WardrobeDto> {
    const outfits = await this.catalog.list();
    const item = outfits.find(({ id }) => id === itemId);
    // Someone from before characters were made may own clothes for the other sex.
    if (isWorn && item && !isFitting(item, sex)) throw new ForbiddenException(NOT_FITTING);
    const sameType = outfits.filter((outfit) => outfit.type === item?.type).map(({ id }) => id);
    return this.finishChange(
      userId,
      await this.wardrobeRepository.wear(userId, itemId, isWorn, sameType),
    );
  }

  /** One necklace, one bracelet and one ring at a time. */
  async wearJewelry(userId: string, id: number, isWorn: boolean): Promise<WardrobeDto> {
    const { jewelry } = await this.catalog.getEquipment();
    const getSameKind = (itemId: number) => {
      const type = jewelry.find((o) => o.id === itemId)?.type;
      return jewelry.filter((o) => o.type === type).map((o) => o.id);
    };
    return this.finishChange(
      userId,
      await this.wardrobeRepository.wearJewelry(userId, id, isWorn, getSameKind),
    );
  }

  /** Whether someone with `exp` may buy it for someone of this sex. */
  private async checkOutfit(
    { exp }: UserDto,
    sex: UserDto['sex'],
    { itemId, days, dyes: chosen }: BuyDto,
  ): Promise<TSale & { dyes: number[] }> {
    const item = (await this.catalog.list()).find((o) => o.id === itemId);
    const sale = checkSale(item, exp, days);
    if (item && !isFitting(item, sex)) throw new ForbiddenException(NOT_FITTING);
    let dyes: number[] = [];
    if (item && !isSameDye(item, chosen)) {
      dyes = chosen ?? [];
      if (!canDye(item, dyes, await this.catalog.getDyes())) {
        throw new BadRequestException('It does not come in this color');
      }
    }
    return { itemId, ...sale, dyes };
  }

  private async checkJewelry(
    { exp }: UserDto,
    itemId: number,
    days?: number,
  ): Promise<{ sale: TSale; abilities: TAbility[] }> {
    const { jewelry } = await this.catalog.getEquipment();
    const item = jewelry.find((o) => o.id === itemId);
    return {
      sale: { itemId, ...checkSale(item, exp, days) },
      abilities: drawAbilities(item?.abilities ?? [], Math.random),
    };
  }

  private checkOutcome(outcome: string, price: TPrice, owned = 'You own this already'): void {
    if (outcome === 'owned') throw new ConflictException(owned);
    if (outcome === 'poor') throw new ForbiddenException(getPoverty(price));
  }

  private async finishChange(userId: string, isOwned: boolean): Promise<WardrobeDto> {
    if (!isOwned) throw new NotFoundException('You do not own this');
    const wardrobe = await this.getWardrobe(userId);
    this.changes.next({ userId, look: await this.toLook(wardrobe) });
    return wardrobe;
  }

  private async toLook({ worn, dyes: all, jewelry }: WardrobeDto): Promise<TLook> {
    const pieces = jewelry.filter(({ isWorn }) => isWorn).flatMap(({ abilities }) => abilities);
    const dyes = Object.fromEntries(worn.flatMap((id) => (all[id] ? [[id, all[id]]] : [])));
    // Without clothes nobody needs the tables, which may not be converted.
    if (worn.length === 0) return { outfit: worn, dyes, abilities: pieces };
    const [outfits, { grades }] = await Promise.all([
      this.catalog.list(),
      this.catalog.getEquipment(),
    ]);
    const clothes = outfits.filter(({ id }) => worn.includes(id)).map(({ id }) => grades[id] ?? 0);
    return { outfit: worn, dyes, abilities: [...getSetAbilities(clothes), ...pieces] };
  }
}
