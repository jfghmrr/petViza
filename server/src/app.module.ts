import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { PrismaService } from './prisma.service';
import { RequestsModule } from './requests/requests.module';

@Module({
  // ConfigModule читает .env в process.env. isGlobal - чтобы не подключать в каждом модуле
  imports: [ConfigModule.forRoot({ isGlobal: true }), AuthModule, RequestsModule],
  providers: [PrismaService],
})
export class AppModule {}
