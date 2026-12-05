import { randomUUID } from 'node:crypto';
import { StoreError } from './errors.mjs';
import { MAX_WARDROBE_BLOBS, MAX_WARDROBE_BYTES } from './app.mjs';

export class PostgresStore {
  constructor(pool, { maxWardrobes = 4, maxWardrobeBytes = MAX_WARDROBE_BYTES } = {}) {
    if (!Number.isInteger(maxWardrobes) || maxWardrobes < 1 || maxWardrobes > 100) throw new Error('Invalid MAX_WARDROBES');
    if (!Number.isSafeInteger(maxWardrobeBytes) || maxWardrobeBytes < 29 || maxWardrobeBytes > MAX_WARDROBE_BYTES) throw new Error('Invalid wardrobe byte quota');
    this.pool = pool;
    this.maxWardrobes = maxWardrobes;
    this.maxWardrobeBytes = maxWardrobeBytes;
  }

  async initialize() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS wardrobe_cloud (
        id uuid PRIMARY KEY,
        token_hash char(64) NOT NULL UNIQUE,
        revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
        manifest bytea,
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS wardrobe_cloud_blobs (
        wardrobe_id uuid NOT NULL REFERENCES wardrobe_cloud(id) ON DELETE CASCADE,
        blob_id char(64) NOT NULL,
        size integer NOT NULL CHECK (size >= 29 AND size <= 25165824),
        bytes bytea NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (wardrobe_id, blob_id),
        CHECK (octet_length(bytes) = size)
      );
    `);
  }

  async health() { await this.pool.query('SELECT 1'); }

  async createWardrobe(hash) {
    return this.transaction(async client => {
      // A database-scoped lock protects the total cap across concurrent requests
      // and multiple service processes, not just this Node process.
      await client.query('SELECT pg_advisory_xact_lock(97482031)');
      const existing = await client.query('SELECT id, revision FROM wardrobe_cloud WHERE token_hash = $1', [hash]);
      if (existing.rowCount) return { ...existing.rows[0], created: false };
      const total = await client.query('SELECT count(*) AS count FROM wardrobe_cloud');
      if (Number(total.rows[0].count) >= this.maxWardrobes) throw new StoreError('SERVICE_CAPACITY');
      const result = await client.query('INSERT INTO wardrobe_cloud (id, token_hash) VALUES ($1, $2) RETURNING id, revision', [randomUUID(), hash]);
      return { ...result.rows[0], created: true };
    });
  }

  async isAuthorized(id, hash) {
    const result = await this.pool.query('SELECT 1 FROM wardrobe_cloud WHERE id = $1 AND token_hash = $2', [id, hash]);
    return result.rowCount === 1;
  }

  async getManifest(id) {
    const result = await this.pool.query('SELECT revision, manifest, updated_at AS "updatedAt" FROM wardrobe_cloud WHERE id = $1', [id]);
    return result.rows[0];
  }

  async transaction(action) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SET LOCAL lock_timeout = '5s'");
      const result = await action(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally { client.release(); }
  }

  async putManifest(id, revision, manifest) {
    return this.transaction(async client => {
      const current = await client.query('SELECT revision FROM wardrobe_cloud WHERE id = $1 FOR UPDATE', [id]);
      if (!current.rowCount || current.rows[0].revision !== revision) {
        throw new StoreError('CONFLICT', { revision: current.rows[0]?.revision ?? 0 });
      }
      const result = await client.query(
        'UPDATE wardrobe_cloud SET revision = revision + 1, manifest = $2, updated_at = now() WHERE id = $1 RETURNING revision, updated_at AS "updatedAt"',
        [id, manifest],
      );
      return result.rows[0];
    });
  }

  async getBlob(id, blobId, { metadataOnly = false } = {}) {
    const fields = metadataOnly ? 'size' : 'size, bytes';
    const result = await this.pool.query(`SELECT ${fields} FROM wardrobe_cloud_blobs WHERE wardrobe_id = $1 AND blob_id = $2`, [id, blobId]);
    return result.rows[0] || null;
  }

  async putBlob(id, blobId, bytes) {
    return this.transaction(async client => {
      // Every insertion in this wardrobe holds the same row lock, so the
      // count/size quota cannot be bypassed with simultaneous upload requests.
      await client.query('SELECT id FROM wardrobe_cloud WHERE id = $1 FOR UPDATE', [id]);
      const existing = await client.query('SELECT size FROM wardrobe_cloud_blobs WHERE wardrobe_id = $1 AND blob_id = $2', [id, blobId]);
      if (existing.rowCount) return { created: false, size: existing.rows[0].size };
      const totals = await client.query('SELECT count(*) AS count, COALESCE(sum(size), 0) AS bytes FROM wardrobe_cloud_blobs WHERE wardrobe_id = $1', [id]);
      if (Number(totals.rows[0].count) >= MAX_WARDROBE_BLOBS || Number(totals.rows[0].bytes) + bytes.length > this.maxWardrobeBytes) {
        throw new StoreError('QUOTA_EXCEEDED');
      }
      await client.query('INSERT INTO wardrobe_cloud_blobs (wardrobe_id, blob_id, size, bytes) VALUES ($1, $2, $3, $4)', [id, blobId, bytes.length, bytes]);
      return { created: true, size: bytes.length };
    });
  }
}
