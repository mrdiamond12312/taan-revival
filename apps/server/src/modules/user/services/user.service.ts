import { Injectable } from '@nestjs/common';
import type { TMedalCounts } from '@taan/game';
import bcrypt from 'bcrypt';

import { hasCharacter, type TPlayer, UserDto } from '@/modules/user/domains/dtos/response/user.dto';
import { UserEntity } from '@/modules/user/domains/entities/user.entity';
import { UserRepository } from '@/modules/user/repositories/user.repository';

const HASH_ROUNDS = 12;

const toDto = ({ id, userName, name, sex, exp, gold, silver }: UserEntity): UserDto => ({
  id,
  userName,
  name,
  sex,
  exp,
  gold,
  silver,
});

@Injectable()
export class UserService {
  constructor(private readonly userRepository: UserRepository) {}

  async findById(id: string): Promise<UserDto | null> {
    const user = await this.userRepository.findById(id);
    return user && toDto(user);
  }

  async findPlayers(ids: string[]): Promise<TPlayer[]> {
    return (await this.userRepository.findByIds(ids)).map(toDto).filter(hasCharacter);
  }

  async findPlayerByName(name: string): Promise<TPlayer | undefined> {
    const user = await this.userRepository.findByName(name);
    return [user].flatMap((found) => (found ? [toDto(found)] : [])).find(hasCharacter);
  }

  async findMedals(id: string): Promise<TMedalCounts> {
    const user = await this.userRepository.findById(id);
    return {
      damage: user?.medalsDamage ?? 0,
      kills: user?.medalsKills ?? 0,
      assists: user?.medalsAssists ?? 0,
    };
  }

  /** Makes the account when nobody has the name. Null when the password is wrong. */
  async findOrCreate(userName: string, password: string): Promise<UserDto | null> {
    const known = await this.userRepository.findByUserName(userName);
    if (known) return (await bcrypt.compare(password, known.passwordHash)) ? toDto(known) : null;
    const hash = await bcrypt.hash(password, HASH_ROUNDS);
    // Null when somebody took the name in the meantime.
    const user = await this.userRepository.create(userName, hash);
    return user && toDto(user);
  }
}
