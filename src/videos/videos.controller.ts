import { Controller, Get, Post, Delete, Param, UseGuards, UseInterceptors, UploadedFile, Body, Res, StreamableFile } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { VideosService } from './videos.service';
import { AdminGuard, JwtGuard } from '../auth/jwt.guard';
import * as fs from 'fs';
import * as path from 'path';
import Database from 'better-sqlite3';

// Videos downloaded by the separate youtube-scraper app on the same server.
function scraperDataDir(): string {
  return process.env.SCRAPER_DATA_DIR || path.join(process.cwd(), '..', 'youtube-scraper', 'data');
}
const scraperDbPath = () => path.join(scraperDataDir(), 'scraper.db');
const scraperVideosDir = () => path.join(scraperDataDir(), 'videos');

@Controller('api/videos')
export class VideosController {
  constructor(private readonly videosService: VideosService) {}

  @Get()
  @UseGuards(JwtGuard)
  findAll() {
    return this.videosService.findAll();
  }

  @Get('scraper-list')
  @UseGuards(AdminGuard)
  getScraperVideos() {
    if (!fs.existsSync(scraperDbPath())) {
      return { videos: [] };
    }
    try {
      const scraperDb = new Database(scraperDbPath(), { readonly: true });
      const rows = scraperDb.prepare(
        `SELECT v.id, v.video_id, v.title, v.description, v.thumbnail, v.duration, v.file_path, v.status, c.title as channel_title
         FROM videos v
         LEFT JOIN channels c ON v.channel_id = c.id
         WHERE v.status = 'completed' AND v.file_path IS NOT NULL AND v.file_path != ''
         ORDER BY v.created_at DESC`
      ).all() as any[];
      scraperDb.close();

      const videos = rows.map((r) => ({
        scraperId: r.id,
        videoId: r.video_id,
        title: r.title,
        description: r.description,
        thumbnail: r.thumbnail,
        duration: r.duration,
        channelTitle: r.channel_title,
        filePath: path.join(scraperVideosDir(), path.basename(r.file_path)),
      }));
      return { videos };
    } catch (err: any) {
      console.error('[ScraperList] Error reading scraper DB:', err.message);
      return { videos: [], error: 'Failed to read scraper database' };
    }
  }

  @Get(':id')
  @UseGuards(JwtGuard)
  findOne(@Param('id') id: string) {
    return this.videosService.findOne(id);
  }

  @Post('upload')
  @UseGuards(AdminGuard)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2 * 1024 * 1024 * 1024 } })) // 2GB
  async upload(
    @UploadedFile() file: Express.Multer.File,
    @Body('title') title: string,
    @Body('description') description?: string,
  ) {
    return this.videosService.upload(file, title, description);
  }

  @Post('import')
  @UseGuards(AdminGuard)
  async importVideo(
    @Body('sourcePath') sourcePath: string,
    @Body('title') title: string,
    @Body('description') description?: string,
  ) {
    // Validate path is within scraper videos dir for security
    if (!sourcePath || !title) {
      return { error: 'sourcePath and title are required' };
    }
    const resolved = path.resolve(sourcePath);
    const resolvedScraperDir = path.resolve(scraperVideosDir());
    // Trailing separator so a sibling like ".../videos-other" doesn't pass.
    if (!resolved.startsWith(resolvedScraperDir + path.sep)) {
      return { error: 'Invalid source path. Must be within scraper videos directory.' };
    }
    return this.videosService.importFromPath(resolved, title, description);
  }

  @Delete(':id')
  @UseGuards(AdminGuard)
  remove(@Param('id') id: string) {
    return this.videosService.remove(id);
  }
}
