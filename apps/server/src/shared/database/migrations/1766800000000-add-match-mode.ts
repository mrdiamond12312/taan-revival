import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMatchMode1766800000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // Every match so far was played without items.
    await queryRunner.query(`ALTER TABLE matches ADD mode varchar(10) NOT NULL DEFAULT 'notem'`);
    await queryRunner.query('ALTER TABLE matches ALTER mode DROP DEFAULT');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE matches DROP mode');
  }
}
