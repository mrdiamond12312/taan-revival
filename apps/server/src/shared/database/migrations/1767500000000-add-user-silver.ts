import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserSilver1767500000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE users ADD COLUMN silver integer NOT NULL DEFAULT 0 CHECK (silver >= 0)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE users DROP COLUMN silver');
  }
}
