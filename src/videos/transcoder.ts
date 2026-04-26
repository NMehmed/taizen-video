import { spawn } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';

export function transcodeToHLS(inputPath: string, outputDir: string): Promise<{ hlsPath: string; duration: number }> {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

    const hlsPath = path.join(outputDir, 'index.m3u8');

    // First, get duration
    const probe = spawn('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', inputPath]);
    let durationStr = '';
    probe.stdout.on('data', (d) => (durationStr += d));
    probe.on('close', (code) => {
      if (code !== 0) {
        reject(new Error('ffprobe failed'));
        return;
      }
      const duration = Math.round(parseFloat(durationStr));

      // Transcode to HLS
      const ffmpeg = spawn('ffmpeg', [
        '-i', inputPath,
        '-c:v', 'libx264',
        '-c:a', 'aac',
        '-preset', 'fast',
        '-crf', '23',
        '-hls_time', '10',
        '-hls_list_size', '0',
        '-hls_segment_filename', path.join(outputDir, 'segment_%03d.ts'),
        '-f', 'hls',
        hlsPath,
      ]);

      let stderr = '';
      ffmpeg.stderr.on('data', (d) => (stderr += d));

      ffmpeg.on('close', (code) => {
        if (code !== 0) {
          reject(new Error(`ffmpeg failed: ${stderr.slice(-500)}`));
          return;
        }
        // Remove original file to save space
        try { fs.unlinkSync(inputPath); } catch {}
        resolve({ hlsPath, duration });
      });
    });
  });
}
