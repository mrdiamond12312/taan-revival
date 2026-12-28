import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateOwnedItems1767000000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE owned_items (
        user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        item_id integer NOT NULL,
        is_worn boolean NOT NULL DEFAULT false,
        bought_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, item_id)
      )`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE owned_items');
  }
}
