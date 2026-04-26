import { Controller, Post, Body } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  async login(@Body() body: { email: string; password: string }) {
    return this.authService.loginAdmin(body.email, body.password);
  }

  @Post('profile-login')
  async profileLogin(@Body() body: { profileId: string; pin: string }) {
    return this.authService.loginProfile(body.profileId, body.pin);
  }

  @Post('validate')
  async validate(@Body() body: { token: string }) {
    return this.authService.validateToken(body.token);
  }
}
