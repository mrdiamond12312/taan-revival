import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddItemDyes1767400000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE owned_items ADD COLUMN dyes integer[] NOT NULL DEFAULT '{}'`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE owned_items DROP COLUMN dyes');
  }
}
