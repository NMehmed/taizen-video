import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import * as path from 'path';
import * as fs from 'fs';

async function bootstrap() {
  // Load secrets from .env (git-ignored). Variables already set in the environment win.
  const envFile = path.join(__dirname, '..', '.env');
  if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // CORS for admin panel and Tizen app
  app.enableCors({
    origin: '*',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
  });

  // Serve admin panel as static files
  app.useStaticAssets(path.join(__dirname, '..', 'admin'), { prefix: '/admin' });

  const port = process.env.PORT || 3210;
  await app.listen(port);
  console.log('Taizen Video API running on port ' + port);
  console.log('Admin panel: http://localhost:' + port + '/admin');
}
bootstrap();
