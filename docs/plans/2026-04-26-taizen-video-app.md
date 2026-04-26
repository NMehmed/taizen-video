# Taizen Video Streaming App — Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** Build a video streaming platform with admin-controlled access for kids on Samsung Tizen TVs.

**Architecture:** NestJS backend API + static admin panel + Tizen TV web app. Backend serves videos as HLS, manages profiles and access control. Admin manages everything via browser. Kids watch on TV.

**Tech Stack:** Node.js, TypeScript, NestJS, SQLite (better-sqlite3), Drizzle ORM, FFmpeg (HLS transcoding), Tizen Web API (AVPlay), JWT auth

---

## Project Structure
```
/root/taizen-video/
├── src/                      # NestJS backend
│   ├── main.ts
│   ├── app.module.ts
│   ├── db/
│   │   ├── schema.ts         # Drizzle schema
│   │   ├── connection.ts     # SQLite connection
│   │   └── db.module.ts
│   ├── auth/
│   │   ├── auth.module.ts
│   │   ├── auth.service.ts
│   │   ├── auth.controller.ts
│   │   └── jwt.guard.ts
│   ├── profiles/
│   │   ├── profiles.module.ts
│   │   ├── profiles.service.ts
│   │   └── profiles.controller.ts
│   ├── videos/
│   │   ├── videos.module.ts
│   │   ├── videos.service.ts
│   │   ├── videos.controller.ts
│   │   └── transcoder.ts     # FFmpeg HLS transcoding
│   └── access/
│       ├── access.module.ts
│       ├── access.service.ts
│       └── access.controller.ts
├── admin/                    # Admin web panel (static HTML SPA)
│   └── index.html
├── tizen/                    # Tizen TV app
│   ├── index.html
│   ├── css/
│   ├── js/
│   └── config.xml
├── data/                     # SQLite DB + video storage
│   ├── taizen.db
│   └── videos/
├── package.json
├── tsconfig.json
├── tsconfig.build.json
└── nest-cli.json
```

## Database Schema

```sql
-- Admin user (single admin, seeded)
-- Stored in auth, email + password hash

-- profiles table
id TEXT PK (uuid)
name TEXT NOT NULL
avatar TEXT (emoji or color)
pin TEXT NOT NULL (4-digit PIN hash)
type TEXT NOT NULL DEFAULT 'child' -- 'admin' | 'child'
createdAt TEXT

-- videos table
id TEXT PK (uuid)
title TEXT NOT NULL
description TEXT
thumbnailPath TEXT
hlsPath TEXT NOT NULL        -- path to .m3u8
duration INTEGER
status TEXT DEFAULT 'processing' -- 'processing' | 'ready' | 'error'
createdAt TEXT

-- video_access table (many-to-many)
id TEXT PK (uuid)
videoId TEXT FK -> videos.id
profileId TEXT FK -> profiles.id
UNIQUE(videoId, profileId)
```

## API Endpoints

### Auth
- POST /api/auth/login — admin login (email + password)
- POST /api/auth/validate — validate JWT token

### Profiles
- GET /api/profiles — list all profiles
- POST /api/profiles — create child profile (admin only)
- PUT /api/profiles/:id — update profile
- DELETE /api/profiles/:id — delete profile
- POST /api/profiles/:id/login — child PIN login (returns JWT)

### Videos
- POST /api/videos/upload — upload video file (admin, multipart)
- GET /api/videos — list all videos (admin sees all)
- GET /api/videos/:id — get video details
- DELETE /api/videos/:id — delete video

### Access Control
- GET /api/access/:profileId — get videos accessible to a profile
- POST /api/access — grant video access to profile(s)
- DELETE /api/access/:videoId/:profileId — revoke access
- PUT /api/access/:videoId — replace all access for a video

### Streaming
- GET /api/stream/:videoId/:profileId/index.m3u8 — HLS manifest (checks access)
- GET /api/stream/:videoId/:profileId/:segment.ts — HLS segments

## Phases

### Phase 1: Backend Foundation
1. Scaffold NestJS project
2. Create DB schema + connection module
3. Seed admin user
4. Auth module (login, JWT guard)

### Phase 2: Core Features
5. Profiles module (CRUD + PIN login)
6. Videos module (upload + HLS transcoding)
7. Access control module

### Phase 3: Frontends
8. Admin web panel
9. Tizen TV app

### Phase 4: Deploy
10. PM2 + nginx setup
