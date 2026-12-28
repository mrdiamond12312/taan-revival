import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Raw, Repository } from 'typeorm';

import { UserEntity } from '@/modules/user/domains/entities/user.entity';
import { isUniqueViolation } from '@/shared/database/is-unique-violation';

@Injectable()
export class UserRepository {
  constructor(@InjectRepository(UserEntity) private readonly users: Repository<UserEntity>) {}

  findById(id: string): Promise<UserEntity | null> {
    return this.users.findOneBy({ id });
  }

  findByUserName(userName: string): Promise<UserEntity | null> {
    return this.users.findOneBy({
      userName: Raw((column) => `lower(${column}) = lower(:userName)`, { userName }),
    });
  }

  findByIds(ids: string[]): Promise<UserEntity[]> {
    return this.users.find({ where: { id: In(ids) }, order: { name: 'ASC' } });
  }

  /** By the name of the character. */
  findByName(name: string): Promise<UserEntity | null> {
    return this.users.findOneBy({
      name: Raw((column) => `lower(${column}) = lower(:name)`, { name }),
    });
  }

  /** Null when the name is taken. */
  async create(userName: string, passwordHash: string): Promise<UserEntity | null> {
    try {
      return await this.users.save(this.users.create({ userName, passwordHash }));
    } catch (error) {
      if (isUniqueViolation(error)) return null;
      throw error;
    }
  }
}
