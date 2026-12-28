import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateBingo1767100000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE owned_jewelry (
        id serial PRIMARY KEY,
        user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        item_id integer NOT NULL,
        abilities jsonb NOT NULL,
        is_worn boolean NOT NULL DEFAULT false
      )`);
    await queryRunner.query('CREATE INDEX ON owned_jewelry (user_id)');
    await queryRunner.query(`
      CREATE TABLE owned_gems (
        user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        item_id integer NOT NULL,
        count integer NOT NULL CHECK (count >= 0),
        PRIMARY KEY (user_id, item_id)
      )`);
    await queryRunner.query(`
      CREATE TABLE bingo_cards (
        id serial PRIMARY KEY,
        user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        card_id integer NOT NULL,
        reward jsonb NOT NULL,
        filled integer[] NOT NULL DEFAULT '{}'
      )`);
    await queryRunner.query('CREATE INDEX ON bingo_cards (user_id)');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE bingo_cards');
    await queryRunner.query('DROP TABLE owned_gems');
    await queryRunner.query('DROP TABLE owned_jewelry');
  }
}
