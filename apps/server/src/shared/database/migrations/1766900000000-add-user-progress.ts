import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserProgress1766900000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE users
        ADD exp integer NOT NULL DEFAULT 0,
        ADD gold integer NOT NULL DEFAULT 0`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE users DROP exp, DROP gold');
  }
}
