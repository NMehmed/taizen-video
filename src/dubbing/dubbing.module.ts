import { Module } from '@nestjs/common';
import { DubbingService } from './dubbing.service';
import { DubbingController } from './dubbing.controller';
import { DbModule } from '../db/db.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [DbModule, AuthModule],
  controllers: [DubbingController],
  providers: [DubbingService],
  exports: [DubbingService],
})
export class DubbingModule {}
