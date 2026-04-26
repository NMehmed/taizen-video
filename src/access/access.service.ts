import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { eq, and, inArray } from 'drizzle-orm';
import { v4 as uuid } from 'uuid';
import { videoAccess, videos, profiles } from '../db/schema';
import type { DatabaseType } from '../db/connection';

@Injectable()
export class AccessService {
  constructor(@Inject('DATABASE') private readonly db: DatabaseType) {}

  // Get all videos accessible to a profile
  getVideosForProfile(profileId: string) {
    const profile = this.db.select().from(profiles).where(eq(profiles.id, profileId)).get();
    if (!profile) throw new NotFoundException('Profile not found');

    // Admin sees all videos
    if (profile.type === 'admin') {
      return this.db.select().from(videos).all();
    }

    // Child sees only shared videos
    const accessRecords = this.db.select({ videoId: videoAccess.videoId })
      .from(videoAccess)
      .where(eq(videoAccess.profileId, profileId))
      .all();

    if (accessRecords.length === 0) return [];

    const videoIds = accessRecords.map((r) => r.videoId);
    return this.db.select().from(videos)
      .where(inArray(videos.id, videoIds))
      .all();
  }

  // Grant access to a video for specific profiles
  grantAccess(videoId: string, profileIds: string[]) {
    // Verify video exists
    const video = this.db.select().from(videos).where(eq(videos.id, videoId)).get();
    if (!video) throw new NotFoundException('Video not found');

    for (const profileId of profileIds) {
      const profile = this.db.select().from(profiles).where(eq(profiles.id, profileId)).get();
      if (!profile) throw new NotFoundException(`Profile ${profileId} not found`);

      // Check if access already exists
      const existing = this.db.select().from(videoAccess)
        .where(and(eq(videoAccess.videoId, videoId), eq(videoAccess.profileId, profileId)))
        .get();
      if (!existing) {
        this.db.insert(videoAccess).values({
          id: uuid(),
          videoId,
          profileId,
          createdAt: new Date().toISOString(),
        }).run();
      }
    }
    return { granted: true, videoId, profileIds };
  }

  // Revoke access
  revokeAccess(videoId: string, profileId: string) {
    this.db.delete(videoAccess)
      .where(and(eq(videoAccess.videoId, videoId), eq(videoAccess.profileId, profileId)))
      .run();
    return { revoked: true };
  }

  // Replace all access for a video
  replaceAccess(videoId: string, profileIds: string[]) {
    // Delete all existing access
    this.db.delete(videoAccess).where(eq(videoAccess.videoId, videoId)).run();
    // Grant new access
    if (profileIds.length > 0) {
      return this.grantAccess(videoId, profileIds);
    }
    return { replaced: true, videoId, profileIds: [] };
  }

  // Get all profiles that have access to a video
  getProfilesForVideo(videoId: string) {
    const records = this.db.select({ profileId: videoAccess.profileId })
      .from(videoAccess)
      .where(eq(videoAccess.videoId, videoId))
      .all();

    if (records.length === 0) return [];
    const profileIds = records.map((r) => r.profileId);
    return this.db.select({
      id: profiles.id,
      name: profiles.name,
      avatar: profiles.avatar,
    }).from(profiles)
      .where(inArray(profiles.id, profileIds))
      .all();
  }

  // Check if profile has access to video (for streaming)
  checkAccess(videoId: string, profileId: string): boolean {
    const profile = this.db.select().from(profiles).where(eq(profiles.id, profileId)).get();
    if (!profile) return false;
    if (profile.type === 'admin') return true;

    const access = this.db.select().from(videoAccess)
      .where(and(eq(videoAccess.videoId, videoId), eq(videoAccess.profileId, profileId)))
      .get();
    return !!access;
  }
}
