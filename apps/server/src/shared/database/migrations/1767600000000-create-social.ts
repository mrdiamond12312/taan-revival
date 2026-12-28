import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSocial1767600000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE users
        ADD COLUMN medals_damage integer NOT NULL DEFAULT 0,
        ADD COLUMN medals_kills integer NOT NULL DEFAULT 0,
        ADD COLUMN medals_assists integer NOT NULL DEFAULT 0,
        ADD COLUMN soul_points integer NOT NULL DEFAULT 0 CHECK (soul_points >= 0),
        ADD COLUMN has_soul_exp boolean NOT NULL DEFAULT false,
        ADD COLUMN has_soul_gold boolean NOT NULL DEFAULT false,
        ADD COLUMN left_guild_at timestamptz`);
    await queryRunner.query(`
      CREATE TABLE rankings (
        user_id uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
        rank integer NOT NULL,
        change integer NOT NULL,
        exp integer NOT NULL,
        updated_at timestamptz NOT NULL
      )`);
    await queryRunner.query('CREATE INDEX ON rankings (rank)');
    await queryRunner.query(`
      CREATE TABLE letters (
        id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        sender_name varchar(12) NOT NULL,
        kind varchar(6) NOT NULL,
        title varchar(20) NOT NULL,
        text varchar(256) NOT NULL,
        is_read boolean NOT NULL DEFAULT false,
        sent_at timestamptz NOT NULL DEFAULT now()
      )`);
    await queryRunner.query('CREATE INDEX ON letters (user_id, id)');
    // One row for two people, the lower id first.
    await queryRunner.query(`
      CREATE TABLE soul_mates (
        user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        mate_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        since timestamptz NOT NULL DEFAULT now(),
        total integer NOT NULL DEFAULT 0,
        week integer NOT NULL DEFAULT 0,
        week_start date NOT NULL DEFAULT date_trunc('week', now() AT TIME ZONE 'UTC'),
        PRIMARY KEY (user_id, mate_id),
        CHECK (user_id < mate_id)
      )`);
    await queryRunner.query('CREATE INDEX ON soul_mates (mate_id)');
    await queryRunner.query(`
      CREATE TABLE guilds (
        id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        name varchar(12) NOT NULL,
        notice varchar(100) NOT NULL DEFAULT '',
        points integer NOT NULL DEFAULT 0,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await queryRunner.query('CREATE UNIQUE INDEX guilds_name_key ON guilds (lower(name))');
    await queryRunner.query(`
      CREATE TABLE guild_members (
        user_id uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
        guild_id integer NOT NULL REFERENCES guilds (id) ON DELETE CASCADE,
        role varchar(6) NOT NULL
      )`);
    await queryRunner.query('CREATE INDEX ON guild_members (guild_id)');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE guild_members, guilds, soul_mates, letters, rankings');
    await queryRunner.query(`
      ALTER TABLE users
        DROP COLUMN medals_damage,
        DROP COLUMN medals_kills,
        DROP COLUMN medals_assists,
        DROP COLUMN soul_points,
        DROP COLUMN has_soul_exp,
        DROP COLUMN has_soul_gold,
        DROP COLUMN left_guild_at`);
  }
}
