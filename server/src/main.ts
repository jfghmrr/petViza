import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // фронт живёт на другом порту -> для браузера это чужой origin,
  // без этой строки он заблокирует запросы к API
  app.enableCors({ origin: 'http://localhost:5173' });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // выкидывает поля, которых нет в DTO
      forbidNonWhitelisted: true, // и ругается, если их прислали
      transform: true, // "5" из query превращает в число 5
    }),
  );

  await app.listen(process.env.PORT ?? 3000);
  console.log(`API слушает http://localhost:${process.env.PORT ?? 3000}`);
}
bootstrap();
