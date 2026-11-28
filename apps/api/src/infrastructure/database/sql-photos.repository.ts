import type { PhotoRepository, StoredPhoto } from '../../application/ports/repositories.port';

export class SqlPhotoRepository implements PhotoRepository {
  constructor(private readonly db: D1Database) {}

  async save(token: string, photo: StoredPhoto, createdAt: string) {
    await this.db.prepare('INSERT INTO photos (token, mime_type, data, created_at) VALUES (?, ?, ?, ?)').bind(token, photo.mimeType, photo.data, createdAt).run();
  }

  async find(token: string) {
    const row = await this.db.prepare('SELECT mime_type, data FROM photos WHERE token = ?').bind(token).first<{ mime_type: string; data: string }>();
    return row ? { mimeType: row.mime_type, data: row.data } : null;
  }

  async delete(token: string) {
    await this.db.prepare('DELETE FROM photos WHERE token = ?').bind(token).run();
  }
}
