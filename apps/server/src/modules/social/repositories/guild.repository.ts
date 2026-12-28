import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { GUILD_PRICE, MAX_GUILD_MEMBERS, type TGuildRole } from '@taan/game';
import { In, MoreThan, Repository } from 'typeorm';

import { GuildMemberEntity } from '@/modules/social/domains/entities/guild-member.entity';
import { GuildEntity } from '@/modules/social/domains/entities/guild.entity';
import { UserEntity } from '@/modules/user/domains/entities/user.entity';
import { changeAlone, pay } from '@/modules/wardrobe/repositories/helpers/change-user';
import { isUniqueViolation } from '@/shared/database/is-unique-violation';

@Injectable()
export class GuildRepository {
  constructor(
    @InjectRepository(GuildEntity) private readonly guilds: Repository<GuildEntity>,
    @InjectRepository(GuildMemberEntity) private readonly members: Repository<GuildMemberEntity>,
  ) {}

  findMember(userId: string): Promise<GuildMemberEntity | null> {
    return this.members.findOneBy({ userId });
  }

  findGuild(id: number): Promise<GuildEntity | null> {
    return this.guilds.findOneBy({ id });
  }

  listMembers(guildId: number): Promise<GuildMemberEntity[]> {
    return this.members.findBy({ guildId });
  }

  async findRank(points: number): Promise<number> {
    return 1 + (await this.guilds.countBy({ points: MoreThan(points) }));
  }

  async findLeftAt(userId: string): Promise<Date | null> {
    const user = await this.guilds.manager.findOne(UserEntity, {
      select: { id: true, leftGuildAt: true },
      where: { id: userId },
    });
    return user?.leftGuildAt ?? null;
  }

  async create(userId: string, name: string): Promise<'made' | 'taken' | 'member' | 'poor'> {
    try {
      return await changeAlone(this.guilds.manager, userId, async (manager) => {
        if (await manager.existsBy(GuildMemberEntity, { userId })) return 'member';
        if (!(await pay(manager, userId, { price: GUILD_PRICE, isSilver: false }))) return 'poor';
        const { id: guildId } = await manager.save(GuildEntity, { name });
        await manager.insert(GuildMemberEntity, { userId, guildId, role: 'master' });
        return 'made';
      });
    } catch (error) {
      // Nothing was paid.
      if (isUniqueViolation(error)) return 'taken';
      throw error;
    }
  }

  async join(userId: string, guildId: number): Promise<'joined' | 'member' | 'full' | 'gone'> {
    try {
      return await this.changeGuild(guildId, async (members) => {
        const all = await members.findBy({ guildId });
        // The last member may have left since.
        if (all.length === 0) return 'gone';
        if (all.length >= MAX_GUILD_MEMBERS) return 'full';
        await members.insert({ userId, guildId, role: 'member' });
        return 'joined';
      });
    } catch (error) {
      if (isUniqueViolation(error)) return 'member';
      throw error;
    }
  }

  /** The guild goes with its last member. False for a master with others, who has to pass it on first. */
  leave(userId: string, guildId: number): Promise<boolean> {
    return this.changeGuild(guildId, async (members) => {
      const all = await members.findBy({ guildId });
      const own = all.find((member) => member.userId === userId);
      if (!own) return true;
      if (own.role === 'master' && all.length > 1) return false;
      if (all.length === 1) await members.manager.delete(GuildEntity, { id: guildId });
      else await members.delete({ userId, guildId });
      await members.manager.update(UserEntity, { id: userId }, { leftGuildAt: new Date() });
      return true;
    });
  }

  /** Only while they still have the role they were seen with. */
  async expel({ userId, guildId, role }: GuildMemberEntity): Promise<boolean> {
    return Boolean((await this.members.delete({ userId, guildId, role })).affected);
  }

  /** By the master. Whoever makes another one the master becomes a member. */
  setRole(masterId: string, guildId: number, userId: string, role: TGuildRole): Promise<boolean> {
    return this.changeGuild(guildId, async (members) => {
      if (!(await members.existsBy({ userId: masterId, guildId, role: 'master' }))) return false;
      const changed = await members.update({ userId, guildId }, { role });
      if (!changed.affected) return false;
      if (role === 'master') {
        await members.update({ userId: masterId, guildId }, { role: 'member' });
      }
      return true;
    });
  }

  async setNotice(id: number, notice: string): Promise<void> {
    await this.guilds.update({ id }, { notice });
  }

  /** For each of these players who is in a guild. Returns the ids of the guilds. */
  async addPoints(userIds: string[], points: number): Promise<number[]> {
    const members = await this.members.findBy({ userId: In(userIds) });
    const guildIds = [...new Set(members.map(({ guildId }) => guildId))];
    for (const id of guildIds) {
      const count = members.filter(({ guildId }) => guildId === id).length;
      await this.guilds.increment({ id }, 'points', count * points);
    }
    return guildIds;
  }

  /** One change at a time for each guild. */
  private changeGuild<T>(
    id: number,
    change: (members: Repository<GuildMemberEntity>) => Promise<T>,
  ): Promise<T> {
    return this.guilds.manager.transaction(async (manager) => {
      await manager.findOne(GuildEntity, { where: { id }, lock: { mode: 'pessimistic_write' } });
      return change(manager.getRepository(GuildMemberEntity));
    });
  }
}
