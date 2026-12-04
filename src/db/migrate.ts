import Database from 'better-sqlite3';
import * as path from 'path';

const dbPath = path.join(process.cwd(), 'data', 'taizen.db');
const sqlite = new Database(dbPath);

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS profiles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    avatar TEXT,
    pin TEXT,
    type TEXT NOT NULL DEFAULT 'child',
    email TEXT,
    password_hash TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS videos (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    thumbnail_path TEXT,
    hls_path TEXT,
    original_path TEXT,
    duration INTEGER,
    status TEXT NOT NULL DEFAULT 'processing',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS video_access (
    id TEXT PRIMARY KEY,
    video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    UNIQUE(video_id, profile_id)
  );

  CREATE TABLE IF NOT EXISTS dubs (
    id TEXT PRIMARY KEY,
    source_video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    dubbed_video_id TEXT REFERENCES videos(id) ON DELETE SET NULL,
    target_lang TEXT NOT NULL,
    source_lang TEXT,
    status TEXT NOT NULL DEFAULT 'queued',
    dubbing_id TEXT,
    progress INTEGER DEFAULT 0,
    error_message TEXT,
    hls_path TEXT,
    original_path TEXT,
    duration INTEGER,
    options TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

console.log('Tables created successfully');
sqlite.close();
