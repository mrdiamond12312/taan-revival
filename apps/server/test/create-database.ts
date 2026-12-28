import { Client } from 'pg';

/** Starts every run from an empty database, next to the one used in development. */
export default async function createDatabase(): Promise<void> {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  await client.query('DROP DATABASE IF EXISTS taan_test WITH (FORCE)');
  await client.query('CREATE DATABASE taan_test');
  await client.end();
}
