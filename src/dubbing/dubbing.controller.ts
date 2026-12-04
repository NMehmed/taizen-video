import { Controller, Get, Post, Delete, Param, Body, UseGuards } from '@nestjs/common';
import { DubbingService, type DubbingOptions } from './dubbing.service';
import { AdminGuard } from '../auth/jwt.guard';

@Controller('api/dubbing')
export class DubbingController {
  constructor(private readonly dubbingService: DubbingService) {}

  @Get()
  @UseGuards(AdminGuard)
  findAll() {
    return this.dubbingService.findAll();
  }

  @Get(':id')
  @UseGuards(AdminGuard)
  findOne(@Param('id') id: string) {
    return this.dubbingService.findOne(id);
  }

  @Post()
  @UseGuards(AdminGuard)
  async create(
    @Body('videoId') videoId: string,
    @Body('targetLang') targetLang: string,
    @Body('options') options?: DubbingOptions,
  ) {
    if (!videoId || !targetLang) {
      return { error: 'videoId and targetLang are required' };
    }
    return this.dubbingService.createDub(videoId, targetLang, options || {});
  }

  @Post('bulk')
  @UseGuards(AdminGuard)
  async createBulk(
    @Body('videoIds') videoIds: string[],
    @Body('targetLangs') targetLangs: string[],
    @Body('options') options?: DubbingOptions,
  ) {
    if (!Array.isArray(videoIds) || videoIds.length === 0) {
      return { error: 'videoIds must be a non-empty array' };
    }
    if (!Array.isArray(targetLangs) || targetLangs.length === 0) {
      return { error: 'targetLangs must be a non-empty array' };
    }
    return this.dubbingService.createBulkDubs(videoIds, targetLangs, options || {});
  }

  @Delete(':id')
  @UseGuards(AdminGuard)
  remove(@Param('id') id: string) {
    return this.dubbingService.remove(id);
  }
}
