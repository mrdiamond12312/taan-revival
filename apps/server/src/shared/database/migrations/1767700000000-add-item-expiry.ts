import { MigrationInterface, QueryRunner } from 'typeorm';

/** What is owned already stays for good. */
export class AddItemExpiry1767700000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE owned_items ADD COLUMN expires_at timestamptz');
    await queryRunner.query('ALTER TABLE owned_jewelry ADD COLUMN expires_at timestamptz');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE owned_jewelry DROP COLUMN expires_at');
    await queryRunner.query('ALTER TABLE owned_items DROP COLUMN expires_at');
  }
}
