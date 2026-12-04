import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { eq, notInArray } from 'drizzle-orm';
import { v4 as uuid } from 'uuid';
import * as path from 'path';
import * as fs from 'fs';
import { dubs, videos } from '../db/schema';
import type { DatabaseType } from '../db/connection';
import { transcodeToHLS } from '../videos/transcoder';

const ELEVENLABS_BASE_URL = 'https://api.elevenlabs.io/v1';
const VIDEOS_DIR = path.join(process.cwd(), 'data', 'videos');
const DUBS_DIR = path.join(process.cwd(), 'data', 'dubs');

export interface DubbingOptions {
  sourceLang?: string;
  numSpeakers?: number;
  watermark?: boolean;
  startTime?: number;
  endTime?: number;
  highestResolution?: boolean;
  dropBackgroundAudio?: boolean;
  useProfanityFilter?: boolean;
  dubbingStudio?: boolean;
  disableVoiceCloning?: boolean;
  mode?: 'automatic' | 'manual';
}

function elevenLabsKey(): string {
  return process.env.ELEVENLABS_API_KEY || '';
}

@Injectable()
export class DubbingService implements OnModuleInit {
  constructor(@Inject('DATABASE') private readonly db: DatabaseType) {}

  // Dubs run in the background inside this process, so a restart used to leave
  // them stuck in 'dubbing' forever. Pick them back up on startup; jobs that
  // already reached ElevenLabs resume polling instead of being paid for again.
  onModuleInit() {
    const unfinished = this.db.select().from(dubs)
      .where(notInArray(dubs.status, ['ready', 'error'])).all();
    for (const dub of unfinished) {
      console.log(`[Dubbing] Resuming interrupted dub ${dub.id} (was ${dub.status})`);
      this.runDub(dub.id);
    }
  }

  private runDub(id: string) {
    this.processDub(id).catch((err: any) => {
      console.error(`[Dubbing] Error for dub ${id}:`, err.message);
      this.db.update(dubs).set({
        status: 'error',
        errorMessage: err.message,
        updatedAt: new Date().toISOString(),
      }).where(eq(dubs.id, id)).run();
    });
  }

  findAll() {
    return this.db.select().from(dubs).all();
  }

  findOne(id: string) {
    const dub = this.db.select().from(dubs).where(eq(dubs.id, id)).get();
    if (!dub) throw new NotFoundException('Dub not found');
    return dub;
  }

  async createDub(sourceVideoId: string, targetLang: string, options: DubbingOptions = {}) {
    const sourceVideo = this.db.select().from(videos).where(eq(videos.id, sourceVideoId)).get();
    if (!sourceVideo) throw new NotFoundException('Source video not found');
    if (!sourceVideo.originalPath || !fs.existsSync(sourceVideo.originalPath)) {
      throw new NotFoundException('Source video original file not found. Only videos with preserved originals can be dubbed.');
    }

    const id = uuid();
    const now = new Date().toISOString();

    this.db.insert(dubs).values({
      id,
      sourceVideoId,
      targetLang,
      sourceLang: options.sourceLang || 'auto',
      status: 'queued',
      progress: 0,
      options: JSON.stringify(options),
      createdAt: now,
      updatedAt: now,
    }).run();

    // Fire and forget background processing
    this.runDub(id);

    return { id, status: 'queued' };
  }

  async createBulkDubs(sourceVideoIds: string[], targetLangs: string[], options: DubbingOptions = {}) {
    const results: any[] = [];
    for (const videoId of sourceVideoIds) {
      for (const lang of targetLangs) {
        try {
          const result = await this.createDub(videoId, lang, options);
          results.push({ videoId, lang, ...result });
        } catch (err: any) {
          results.push({ videoId, lang, error: err.message });
        }
      }
    }
    return { created: results };
  }

  remove(id: string) {
    const dub = this.findOne(id);
    // Clean up dubbed files
    const dubDir = path.join(DUBS_DIR, id);
    try { fs.rmSync(dubDir, { recursive: true }); } catch {}
    // If there's a dubbed video entry, delete it too
    if (dub.dubbedVideoId) {
      const dubbedDir = path.join(VIDEOS_DIR, dub.dubbedVideoId);
      try { fs.rmSync(dubbedDir, { recursive: true }); } catch {}
      this.db.delete(videos).where(eq(videos.id, dub.dubbedVideoId)).run();
    }
    this.db.delete(dubs).where(eq(dubs.id, id)).run();
    return { deleted: true };
  }

  private async processDub(dubId: string) {
    const dub = this.db.select().from(dubs).where(eq(dubs.id, dubId)).get();
    if (!dub) return;

    // Update status to dubbing
    this.db.update(dubs).set({
      status: 'dubbing',
      progress: 5,
      updatedAt: new Date().toISOString(),
    }).where(eq(dubs.id, dubId)).run();

    // Submit to ElevenLabs, unless a previous run already did
    let dubbingId = dub.dubbingId;
    if (!dubbingId) {
      dubbingId = await this.submitToElevenLabs(dub);
      this.db.update(dubs).set({
        dubbingId,
        progress: 20,
        updatedAt: new Date().toISOString(),
      }).where(eq(dubs.id, dubId)).run();
    }

    // Poll until ready
    const pollResult = await this.pollElevenLabs(dubbingId);
    if (pollResult.error) {
      throw new Error(pollResult.error);
    }

    this.db.update(dubs).set({
      status: 'downloading',
      progress: 70,
      updatedAt: new Date().toISOString(),
    }).where(eq(dubs.id, dubId)).run();

    // Download dubbed file
    const dubDir = path.join(DUBS_DIR, dubId);
    if (!fs.existsSync(dubDir)) fs.mkdirSync(dubDir, { recursive: true });
    const dubbedFilePath = path.join(dubDir, `dubbed_${dub.targetLang}.mp4`);
    await this.downloadDubbedVideo(dubbingId, dub.targetLang, dubbedFilePath);

    this.db.update(dubs).set({
      status: 'transcoding',
      progress: 85,
      originalPath: dubbedFilePath,
      updatedAt: new Date().toISOString(),
    }).where(eq(dubs.id, dubId)).run();

    // Transcode to HLS
    const dubbedVideoId = uuid();
    const dubbedVideoDir = path.join(VIDEOS_DIR, dubbedVideoId);
    if (!fs.existsSync(dubbedVideoDir)) fs.mkdirSync(dubbedVideoDir, { recursive: true });

    const hlsOutputDir = path.join(dubbedVideoDir, 'hls');
    const { duration } = await transcodeToHLS(dubbedFilePath, hlsOutputDir);

    // Also save original dubbed MP4 in video dir for future re-dubs
    const dubbedOriginalPath = path.join(dubbedVideoDir, 'original.mp4');
    try {
      fs.copyFileSync(dubbedFilePath, dubbedOriginalPath);
    } catch {}

    const hlsPath = path.join(hlsOutputDir, 'index.m3u8');

    // Get source video title for the new dubbed video
    const sourceVideo = this.db.select().from(videos).where(eq(videos.id, dub.sourceVideoId)).get();
    const dubbedTitle = sourceVideo
      ? `${sourceVideo.title} (${dub.targetLang.toUpperCase()})`
      : `Dubbed Video (${dub.targetLang.toUpperCase()})`;

    this.db.insert(videos).values({
      id: dubbedVideoId,
      title: dubbedTitle,
      description: sourceVideo?.description || null,
      status: 'ready',
      hlsPath,
      originalPath: dubbedOriginalPath,
      duration,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }).run();

    this.db.update(dubs).set({
      dubbedVideoId,
      status: 'ready',
      progress: 100,
      hlsPath,
      duration,
      updatedAt: new Date().toISOString(),
    }).where(eq(dubs.id, dubId)).run();

    console.log(`Dubbing ${dubId} complete -> video ${dubbedVideoId} (${dub.targetLang})`);
  }

  private async submitToElevenLabs(dub: typeof dubs.$inferSelect): Promise<string> {
    if (!elevenLabsKey()) {
      throw new Error('ELEVENLABS_API_KEY is not configured');
    }

    const options: DubbingOptions = dub.options ? JSON.parse(dub.options) : {};
    const sourceVideo = this.db.select().from(videos).where(eq(videos.id, dub.sourceVideoId)).get();
    if (!sourceVideo?.originalPath) {
      throw new Error('Source video original file missing');
    }

    const formData = new FormData();
    const fileBuffer = fs.readFileSync(sourceVideo.originalPath);
    const blob = new Blob([fileBuffer], { type: 'video/mp4' });
    formData.append('file', blob, 'video.mp4');
    formData.append('name', `Taizen Dub: ${sourceVideo.title} -> ${dub.targetLang}`);
    formData.append('source_lang', options.sourceLang || 'auto');
    formData.append('target_lang', dub.targetLang);
    formData.append('num_speakers', String(options.numSpeakers ?? 0));
    formData.append('watermark', String(options.watermark ?? false));
    if (options.startTime !== undefined) formData.append('start_time', String(options.startTime));
    if (options.endTime !== undefined) formData.append('end_time', String(options.endTime));
    formData.append('highest_resolution', String(options.highestResolution ?? false));
    formData.append('drop_background_audio', String(options.dropBackgroundAudio ?? false));
    formData.append('use_profanity_filter', String(options.useProfanityFilter ?? false));
    formData.append('dubbing_studio', String(options.dubbingStudio ?? false));
    formData.append('disable_voice_cloning', String(options.disableVoiceCloning ?? false));
    if (options.mode) formData.append('mode', options.mode);

    const res = await fetch(`${ELEVENLABS_BASE_URL}/dubbing`, {
      method: 'POST',
      headers: {
        'xi-api-key': elevenLabsKey(),
      },
      body: formData as any,
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`ElevenLabs dubbing failed: ${res.status} ${text}`);
    }

    const data = await res.json() as { dubbing_id: string; expected_duration_sec: number };
    return data.dubbing_id;
  }

  private async pollElevenLabs(dubbingId: string): Promise<{ status: string; error?: string }> {
    const maxAttempts = 360; // 30 minutes at 5s intervals
    const intervalMs = 5000;

    for (let i = 0; i < maxAttempts; i++) {
      const res = await fetch(`${ELEVENLABS_BASE_URL}/dubbing/${dubbingId}`, {
        headers: { 'xi-api-key': elevenLabsKey() },
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(`ElevenLabs status check failed: ${res.status} ${text}`);
      }

      const data = await res.json() as { status: string; error?: string };

      if (data.status === 'dubbed') {
        return { status: 'dubbed' };
      }

      if (data.error || data.status === 'failed') {
        return { status: 'error', error: data.error || 'ElevenLabs reported the dub as failed' };
      }

      // Wait before next poll
      await new Promise((r) => setTimeout(r, intervalMs));
    }

    throw new Error('Dubbing timed out after 30 minutes');
  }

  private async downloadDubbedVideo(dubbingId: string, languageCode: string, outputPath: string): Promise<void> {
    const res = await fetch(`${ELEVENLABS_BASE_URL}/dubbing/${dubbingId}/audio/${languageCode}`, {
      headers: { 'xi-api-key': elevenLabsKey() },
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`ElevenLabs download failed: ${res.status} ${text}`);
    }

    const arrayBuffer = await res.arrayBuffer();
    fs.writeFileSync(outputPath, Buffer.from(arrayBuffer));
  }
}
