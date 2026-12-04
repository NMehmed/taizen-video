import { Module } from '@nestjs/common';
import { DbModule } from './db/db.module';
import { AuthModule } from './auth/auth.module';
import { ProfilesModule } from './profiles/profiles.module';
import { VideosModule } from './videos/videos.module';
import { AccessModule } from './access/access.module';
import { DubbingModule } from './dubbing/dubbing.module';

@Module({
  imports: [DbModule, AuthModule, ProfilesModule, VideosModule, AccessModule, DubbingModule],
})
export class AppModule {}
