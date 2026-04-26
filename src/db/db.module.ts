import { Module } from '@nestjs/common';
import { db } from './connection';

const DB_PROVIDER = {
  provide: 'DATABASE',
  useValue: db,
};

@Module({
  providers: [DB_PROVIDER],
  exports: [DB_PROVIDER],
})
export class DbModule {}
