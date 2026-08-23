import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PrismaService } from '../prisma.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

@Module({
  imports: [
    // registerAsync, а не register: секрет читаем в момент запуска приложения,
    // когда ConfigModule уже загрузил .env. При обычном register значение
    // взялось бы слишком рано - ещё до чтения файла - и оказалось бы undefined.
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: process.env.JWT_SECRET,
        // без refresh-токена срок делаем длинным, иначе придётся перелогиниваться
        signOptions: { expiresIn: '1d' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, PrismaService],
  // JwtModule экспортируем, чтобы JwtGuard работал и в модуле заявок
  exports: [JwtModule],
})
export class AuthModule {}
