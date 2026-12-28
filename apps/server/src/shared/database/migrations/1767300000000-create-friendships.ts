import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateFriendships1767300000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE friendships (
        user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        friend_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        is_accepted boolean NOT NULL DEFAULT false,
        PRIMARY KEY (user_id, friend_id),
        CHECK (user_id <> friend_id)
      )`);
    // One row for two people, whoever asked.
    await queryRunner.query(`
      CREATE UNIQUE INDEX friendships_pair_key
        ON friendships (least(user_id, friend_id), greatest(user_id, friend_id))`);
    await queryRunner.query('CREATE INDEX ON friendships (friend_id)');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE friendships');
  }
}
