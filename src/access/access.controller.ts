import { Controller, Get, Post, Delete, Put, Param, Body, UseGuards, Res, Query } from '@nestjs/common';
import type { Response } from 'express';
import { AccessService } from './access.service';
import { VideosService } from '../videos/videos.service';
import { AdminGuard, JwtGuard } from '../auth/jwt.guard';
import * as fs from 'fs';

@Controller('api')
export class AccessController {
  constructor(
    private readonly accessService: AccessService,
    private readonly videosService: VideosService,
  ) {}

  // Get videos for a profile (used by Tizen app)
  @Get('profile/:profileId/videos')
  @UseGuards(JwtGuard)
  getVideosForProfile(@Param('profileId') profileId: string) {
    return this.accessService.getVideosForProfile(profileId);
  }

  // Grant access (admin)
  @Post('access/grant')
  @UseGuards(AdminGuard)
  grantAccess(@Body() body: { videoId: string; profileIds: string[] }) {
    return this.accessService.grantAccess(body.videoId, body.profileIds);
  }

  // Revoke access (admin)
  @Delete('access/:videoId/:profileId')
  @UseGuards(AdminGuard)
  revokeAccess(@Param('videoId') videoId: string, @Param('profileId') profileId: string) {
    return this.accessService.revokeAccess(videoId, profileId);
  }

  // Replace all access for a video (admin)
  @Put('access/:videoId')
  @UseGuards(AdminGuard)
  replaceAccess(@Param('videoId') videoId: string, @Body() body: { profileIds: string[] }) {
    return this.accessService.replaceAccess(videoId, body.profileIds);
  }

  // Get profiles with access to a video (admin)
  @Get('access/:videoId/profiles')
  @UseGuards(AdminGuard)
  getProfilesForVideo(@Param('videoId') videoId: string) {
    return this.accessService.getProfilesForVideo(videoId);
  }

  // ====== HLS Streaming Endpoints (used by Tizen app) ======

  // Serve HLS manifest
  @Get('stream/:videoId/:profileId/index.m3u8')
  async streamManifest(
    @Param('videoId') videoId: string,
    @Param('profileId') profileId: string,
    @Res() res: Response,
  ) {
    if (!this.accessService.checkAccess(videoId, profileId)) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    const hlsPath = this.videosService.getHlsPath(videoId);
    const manifest = fs.readFileSync(hlsPath, 'utf-8');
    // Replace relative segment paths with absolute API paths
    const fixed = manifest.replace(/segment_(\d+\.ts)/g, `/api/stream/${videoId}/${profileId}/segment_$1`);
    res.set('Content-Type', 'application/vnd.apple.mpegurl');
    res.send(fixed);
  }

  // Serve HLS segments
  @Get('stream/:videoId/:profileId/:segment')
  async streamSegment(
    @Param('videoId') videoId: string,
    @Param('profileId') profileId: string,
    @Param('segment') segment: string,
    @Res() res: Response,
  ) {
    if (!this.accessService.checkAccess(videoId, profileId)) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    const segPath = this.videosService.getSegmentPath(videoId, segment);
    if (!fs.existsSync(segPath)) {
      res.status(404).json({ error: 'Segment not found' });
      return;
    }
    res.set('Content-Type', 'video/mp2t');
    res.sendFile(segPath);
  }
}
