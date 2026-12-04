import { Injectable, NotFoundException } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { v4 as uuid } from 'uuid';
import * as path from 'path';
import * as fs from 'fs';
import { videos } from '../db/schema';
import type { DatabaseType } from '../db/connection';
import { transcodeToHLS } from './transcoder';

const VIDEOS_DIR = path.join(process.cwd(), 'data', 'videos');

@Injectable()
export class VideosService {
  constructor(@Inject('DATABASE') private readonly db: DatabaseType) {}

  findAll() {
    return this.db.select().from(videos).all();
  }

  findOne(id: string) {
    const video = this.db.select().from(videos).where(eq(videos.id, id)).get();
    if (!video) throw new NotFoundException('Video not found');
    return video;
  }

  async upload(file: Express.Multer.File, title: string, description?: string) {
    const id = uuid();
    const videoDir = path.join(VIDEOS_DIR, id);
    if (!fs.existsSync(videoDir)) fs.mkdirSync(videoDir, { recursive: true });

    // Save uploaded file as original
    const originalPath = path.join(videoDir, 'original.mp4');
    fs.writeFileSync(originalPath, file.buffer);

    // Create DB entry as 'processing'
    this.db.insert(videos).values({
      id,
      title,
      description: description || null,
      status: 'processing',
      originalPath,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }).run();

    // Transcode in background
    const hlsOutputDir = path.join(videoDir, 'hls');
    transcodeToHLS(originalPath, hlsOutputDir)
      .then(({ duration }) => {
        this.db.update(videos).set({
          hlsPath: path.join(hlsOutputDir, 'index.m3u8'),
          duration,
          status: 'ready',
          updatedAt: new Date().toISOString(),
        }).where(eq(videos.id, id)).run();
        console.log(`✅ Video ${id} transcoded (${duration}s)`);
      })
      .catch((err) => {
        console.error(`❌ Video ${id} transcoding failed:`, err.message);
        this.db.update(videos).set({
          status: 'error',
          updatedAt: new Date().toISOString(),
        }).where(eq(videos.id, id)).run();
      });

    return { id, title, status: 'processing' };
  }

  async importFromPath(sourcePath: string, title: string, description?: string) {
    if (!fs.existsSync(sourcePath)) {
      throw new NotFoundException('Source video file not found');
    }

    const id = uuid();
    const videoDir = path.join(VIDEOS_DIR, id);
    if (!fs.existsSync(videoDir)) fs.mkdirSync(videoDir, { recursive: true });

    // Copy/hardlink source file into our storage as original.mp4
    const originalPath = path.join(videoDir, 'original.mp4');
    try {
      // Try hardlink first to save disk space (same filesystem required)
      fs.linkSync(sourcePath, originalPath);
    } catch {
      // Fallback to copy if hardlink fails (different fs or permission issue)
      fs.copyFileSync(sourcePath, originalPath);
    }

    // Create DB entry as 'processing'
    this.db.insert(videos).values({
      id,
      title,
      description: description || null,
      status: 'processing',
      originalPath,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }).run();

    // Transcode in background
    const hlsOutputDir = path.join(videoDir, 'hls');
    transcodeToHLS(originalPath, hlsOutputDir)
      .then(({ duration }) => {
        this.db.update(videos).set({
          hlsPath: path.join(hlsOutputDir, 'index.m3u8'),
          duration,
          status: 'ready',
          updatedAt: new Date().toISOString(),
        }).where(eq(videos.id, id)).run();
        console.log(`✅ Imported video ${id} transcoded (${duration}s)`);
      })
      .catch((err) => {
        console.error(`❌ Imported video ${id} transcoding failed:`, err.message);
        this.db.update(videos).set({
          status: 'error',
          updatedAt: new Date().toISOString(),
        }).where(eq(videos.id, id)).run();
      });

    return { id, title, status: 'processing' };
  }

  remove(id: string) {
    // Delete video files
    const videoDir = path.join(VIDEOS_DIR, id);
    try { fs.rmSync(videoDir, { recursive: true }); } catch {}
    this.db.delete(videos).where(eq(videos.id, id)).run();
    return { deleted: true };
  }

  getHlsPath(videoId: string): string {
    const video = this.findOne(videoId);
    if (video.status !== 'ready') throw new NotFoundException('Video not ready');
    return video.hlsPath!;
  }

  getSegmentPath(videoId: string, segment: string): string {
    const video = this.findOne(videoId);
    if (video.status !== 'ready') throw new NotFoundException('Video not ready');
    return path.join(path.dirname(video.hlsPath!), segment);
  }
}
