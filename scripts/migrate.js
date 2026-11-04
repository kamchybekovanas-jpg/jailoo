import { getPool, closeDb } from '../src/lib/db/index.js';
import { migrate } from '../src/lib/db/migrate.js';

const applied = await migrate(getPool());
console.log(applied.length ? `Applied ${applied.length} migration(s).` : 'Database is up to date.');
await closeDb();
