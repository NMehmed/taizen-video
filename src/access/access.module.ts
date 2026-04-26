import { Module } from '@nestjs/common';
import { AccessService } from './access.service';
import { AccessController } from './access.controller';
import { DbModule } from '../db/db.module';
import { AuthModule } from '../auth/auth.module';
import { VideosModule } from '../videos/videos.module';

@Module({
  imports: [DbModule, AuthModule, VideosModule],
  controllers: [AccessController],
  providers: [AccessService],
  exports: [AccessService],
})
export class AccessModule {}
