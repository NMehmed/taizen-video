import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import * as path from 'path';

async function bootstrap() {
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
