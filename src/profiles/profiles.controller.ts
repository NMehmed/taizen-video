import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { ProfilesService } from './profiles.service';
import { JwtGuard } from '../auth/jwt.guard';
import { AdminGuard } from '../auth/jwt.guard';

@Controller('api/profiles')
export class ProfilesController {
  constructor(private readonly profilesService: ProfilesService) {}

  @Get()
  @UseGuards(JwtGuard)
  findAll() {
    return this.profilesService.findAll();
  }

  @Get('children')
  @UseGuards(JwtGuard)
  findChildren() {
    return this.profilesService.findChildren();
  }

  @Get(':id')
  @UseGuards(JwtGuard)
  findOne(@Param('id') id: string) {
    return this.profilesService.findOne(id);
  }

  @Post()
  @UseGuards(AdminGuard)
  async create(@Body() body: { name: string; avatar?: string; pin: string }) {
    return this.profilesService.create(body);
  }

  @Put(':id')
  @UseGuards(AdminGuard)
  async update(@Param('id') id: string, @Body() body: { name?: string; avatar?: string; pin?: string }) {
    return this.profilesService.update(id, body);
  }

  @Delete(':id')
  @UseGuards(AdminGuard)
  remove(@Param('id') id: string) {
    return this.profilesService.remove(id);
  }
}
