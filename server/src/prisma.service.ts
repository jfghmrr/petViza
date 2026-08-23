import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

// Одно подключение к БД на всё приложение. Nest создаст этот объект один раз
// и сам передаст его туда, где он объявлен в конструкторе.
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  async onModuleInit() {
    await this.$connect();
  }
}
