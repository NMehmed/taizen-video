import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const profiles = sqliteTable('profiles', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  avatar: text('avatar'), // emoji or color
  pin: text('pin'), // hashed PIN for children, null for admin
  type: text('type').notNull().default('child'), // 'admin' | 'child'
  email: text('email'), // only for admin
  passwordHash: text('password_hash'), // only for admin
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const videos = sqliteTable('videos', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description'),
  thumbnailPath: text('thumbnail_path'),
  hlsPath: text('hls_path'),
  originalPath: text('original_path'),
  duration: integer('duration'),
  status: text('status').notNull().default('processing'), // 'processing' | 'ready' | 'error'
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const videoAccess = sqliteTable('video_access', {
  id: text('id').primaryKey(),
  videoId: text('video_id').notNull().references(() => videos.id, { onDelete: 'cascade' }),
  profileId: text('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  createdAt: text('created_at').notNull(),
});

export const dubs = sqliteTable('dubs', {
  id: text('id').primaryKey(),
  sourceVideoId: text('source_video_id').notNull().references(() => videos.id, { onDelete: 'cascade' }),
  dubbedVideoId: text('dubbed_video_id').references(() => videos.id, { onDelete: 'set null' }),
  targetLang: text('target_lang').notNull(),
  sourceLang: text('source_lang'),
  status: text('status').notNull().default('queued'), // queued | dubbing | downloading | transcoding | ready | error
  dubbingId: text('dubbing_id'), // ElevenLabs project ID
  progress: integer('progress').default(0), // 0-100
  errorMessage: text('error_message'),
  hlsPath: text('hls_path'),
  originalPath: text('original_path'),
  duration: integer('duration'),
  options: text('options'), // JSON string of options used
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});
