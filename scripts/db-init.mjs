// Usage: npm run db:init   |   npm run db:seed (schema + sample data)
import { readFileSync } from 'node:fs';
import pg from 'pg';

const url = process.env.DATABASE_URL || process.env.NETLIFY_DB_URL || process.env.NETLIFY_DATABASE_URL;
if (!url) {
  console.error('Set DATABASE_URL in .env first (any Postgres). For Netlify Database use `netlify database migrations apply` instead.');
  process.exit(1);
}
const local = /localhost|127\.0\.0\.1/.test(url);
const client = new pg.Client({ connectionString: url, ssl: local ? false : { rejectUnauthorized: false } });
await client.connect();
try {
  await client.query(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  console.log('Schema ready.');
  if (process.argv.includes('--seed')) {
    await client.query(readFileSync(new URL('../seed.sql', import.meta.url), 'utf8'));
    console.log('Sample data loaded. Demo PINs: Owner 1234, Amina 1111, Grace 2222.');
  }
} finally {
  await client.end();
}
