// Usage: npm run db:init   |   npm run db:seed (schema + sample data)
// Vercel runs this with --deploy before each build. schema.sql is safe to re-run.
import { readFileSync } from 'node:fs';
import pg from 'pg';

// Schema changes go over the direct (unpooled) connection when Neon provides one.
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
  || process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL;
if (!url) {
  if (process.argv.includes('--deploy')) {
    console.warn('No DATABASE_URL yet: skipping database setup. Connect a database, then redeploy.');
    process.exit(0);
  }
  console.error('Set DATABASE_URL in .env first (or run `vercel env pull .env`).');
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
