import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserCharacter1767200000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // Null for whoever has not made a character yet, which is everyone until now.
    await queryRunner.query(`
      ALTER TABLE users
        ADD name varchar(12),
        ADD sex smallint CHECK (sex IN (1, 2))`);
    await queryRunner.query('CREATE UNIQUE INDEX users_name_key ON users (lower(name))');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE users DROP name, DROP sex');
  }
}
