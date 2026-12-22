'use strict';

/**
 * scripts/backup-db.js
 * Standalone hot backup + rotation utility for Cardinal's node:sqlite database.
 * Safe to run while Cardinal is running (uses SQLite VACUUM INTO).
 *
 * Usage:
 *   npm run backup
 *   CARDINAL_BACKUP_KEEP=7 npm run backup
 */

const path = require('node:path');
const { openDatabase } = require('../Cardinal/db');

const keep = Number(process.env.CARDINAL_BACKUP_KEEP) || 14;
const backupDir = process.env.CARDINAL_BACKUP_DIR || path.join(process.cwd(), 'data', 'backups');

const db = openDatabase();
try {
  const result = db.backup(backupDir, keep);
  console.log(`[Backup] Saved: ${result.file}`);
  console.log(`[Backup] Kept: ${result.kept} file(s), rotated out: ${result.removed.length}`);
} finally {
  db.close();
}
