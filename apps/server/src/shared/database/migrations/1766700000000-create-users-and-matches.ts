import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUsersAndMatches1766700000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_name varchar(16) NOT NULL,
        password_hash varchar(60) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    // Names differ by more than case, so that nobody can pass for another player.
    await queryRunner.query('CREATE UNIQUE INDEX users_user_name_key ON users (lower(user_name))');
    await queryRunner.query(`
      CREATE TABLE matches (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        map_id varchar(64) NOT NULL,
        winner varchar(4) NOT NULL,
        players jsonb NOT NULL,
        started_at timestamptz NOT NULL,
        ended_at timestamptz NOT NULL
      )`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE matches');
    await queryRunner.query('DROP TABLE users');
  }
}
