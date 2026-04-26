import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Inject } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import * as bcrypt from 'bcryptjs';
import { profiles } from '../db/schema';
import type { DatabaseType } from '../db/connection';

@Injectable()
export class AuthService {
  constructor(
    @Inject('DATABASE') private readonly db: DatabaseType,
    private readonly jwtService: JwtService,
  ) {
    this.seedAdmin();
  }

  private async seedAdmin() {
    const admin = this.db.select().from(profiles).where(eq(profiles.type, 'admin')).get();
    if (!admin) {
      const { v4: uuid } = require('uuid');
      const hash = await bcrypt.hash('admin123', 10);
      this.db.insert(profiles).values({
        id: uuid(),
        name: 'Admin',
        avatar: '👑',
        type: 'admin',
        email: 'admin@taizen.local',
        passwordHash: hash,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }).run();
      console.log('✅ Admin seeded: admin@taizen.local / admin123');
    }
  }

  async loginAdmin(email: string, password: string) {
    const admin = this.db.select().from(profiles).where(eq(profiles.type, 'admin')).get();
    if (!admin || admin.email !== email) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const valid = await bcrypt.compare(password, admin.passwordHash!);
    if (!valid) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const token = this.jwtService.sign({ profileId: admin.id, type: 'admin' });
    return { token, profile: { id: admin.id, name: admin.name, avatar: admin.avatar, type: admin.type } };
  }

  async loginProfile(profileId: string, pin: string) {
    const profile = this.db.select().from(profiles).where(eq(profiles.id, profileId)).get();
    if (!profile) throw new UnauthorizedException('Profile not found');
    const valid = await bcrypt.compare(pin, profile.pin || '');
    if (!valid) throw new UnauthorizedException('Invalid PIN');
    const token = this.jwtService.sign({ profileId: profile.id, type: profile.type });
    return { token, profile: { id: profile.id, name: profile.name, avatar: profile.avatar, type: profile.type } };
  }

  async validateToken(token: string) {
    try {
      const payload = this.jwtService.verify(token);
      return payload;
    } catch {
      throw new UnauthorizedException('Invalid token');
    }
  }
}
