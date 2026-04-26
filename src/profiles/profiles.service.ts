import { Injectable, NotFoundException } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { v4 as uuid } from 'uuid';
import * as bcrypt from 'bcryptjs';
import { profiles } from '../db/schema';
import type { DatabaseType } from '../db/connection';

@Injectable()
export class ProfilesService {
  constructor(@Inject('DATABASE') private readonly db: DatabaseType) {}

  findAll() {
    return this.db.select({
      id: profiles.id,
      name: profiles.name,
      avatar: profiles.avatar,
      type: profiles.type,
      createdAt: profiles.createdAt,
    }).from(profiles).all();
  }

  findChildren() {
    return this.db.select({
      id: profiles.id,
      name: profiles.name,
      avatar: profiles.avatar,
      type: profiles.type,
    }).from(profiles).where(eq(profiles.type, 'child')).all();
  }

  findOne(id: string) {
    const profile = this.db.select({
      id: profiles.id,
      name: profiles.name,
      avatar: profiles.avatar,
      type: profiles.type,
      createdAt: profiles.createdAt,
    }).from(profiles).where(eq(profiles.id, id)).get();
    if (!profile) throw new NotFoundException('Profile not found');
    return profile;
  }

  async create(data: { name: string; avatar?: string; pin: string }) {
    const id = uuid();
    const pinHash = await bcrypt.hash(data.pin, 10);
    this.db.insert(profiles).values({
      id,
      name: data.name,
      avatar: data.avatar || '👶',
      pin: pinHash,
      type: 'child',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }).run();
    return this.findOne(id);
  }

  async update(id: string, data: { name?: string; avatar?: string; pin?: string }) {
    const profile = this.findOne(id);
    const updates: Record<string, any> = { updatedAt: new Date().toISOString() };
    if (data.name) updates.name = data.name;
    if (data.avatar) updates.avatar = data.avatar;
    if (data.pin) updates.pin = await bcrypt.hash(data.pin, 10);

    this.db.update(profiles).set(updates).where(eq(profiles.id, id)).run();
    return this.findOne(id);
  }

  remove(id: string) {
    this.findOne(id); // verify exists
    this.db.delete(profiles).where(eq(profiles.id, id)).run();
    return { deleted: true };
  }
}
