import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  // сид должен запускаться повторно и давать тот же результат, поэтому сначала чистим
  await prisma.decision.deleteMany();
  await prisma.request.deleteMany();
  await prisma.user.deleteMany();

  const DEPARTMENT = 'Департамент ИТ';
  // 10 - "стоимость" хеширования: чем больше, тем дольше подбирать пароль перебором
  const passwordHash = await bcrypt.hash('password123', 10);

  const ivanov = await prisma.user.create({
    data: { email: 'ivanov@corp.ru', passwordHash, fullName: 'Иванов Иван', role: 'EMPLOYEE', department: DEPARTMENT },
  });
  const petrova = await prisma.user.create({
    data: { email: 'petrova@corp.ru', passwordHash, fullName: 'Петрова Анна', role: 'EMPLOYEE', department: DEPARTMENT },
  });
  const sidorov = await prisma.user.create({
    data: { email: 'sidorov@corp.ru', passwordHash, fullName: 'Сидоров Пётр', role: 'MANAGER', department: DEPARTMENT },
  });

  await prisma.request.create({
    data: {
      title: 'Закупка мониторов для отдела разработки',
      type: 'PURCHASE', amount: 185000, status: 'DRAFT', authorId: ivanov.id,
      description: 'Три монитора 27" взамен вышедших из строя.',
    },
  });

  await prisma.request.create({
    data: {
      title: 'Командировка в Казань на внедрение',
      type: 'TRIP', amount: 43500, status: 'PENDING', authorId: ivanov.id,
      description: 'Выезд на площадку заказчика с 5 по 8 сентября.',
    },
  });

  // заявка самого руководителя: на ней проверяется правило "нельзя согласовать свою"
  await prisma.request.create({
    data: {
      title: 'Отпуск с 15 по 28 сентября',
      type: 'VACATION', status: 'PENDING', authorId: sidorov.id,
      description: 'Ежегодный оплачиваемый отпуск, 14 календарных дней.',
    },
  });

  await prisma.request.create({
    data: {
      title: 'Закупка лицензий на IDE',
      type: 'PURCHASE', amount: 96000, status: 'APPROVED', authorId: petrova.id,
      description: 'Продление четырёх рабочих мест на год.',
      decisions: { create: { actorId: sidorov.id, action: 'APPROVE', comment: 'Бюджет на квартал есть.' } },
    },
  });

  await prisma.request.create({
    data: {
      title: 'Командировка на конференцию в Сочи',
      type: 'TRIP', amount: 210000, status: 'REJECTED', authorId: ivanov.id,
      description: 'Участие в отраслевой конференции.',
      decisions: { create: { actorId: sidorov.id, action: 'REJECT', comment: 'Не укладываемся в бюджет, перенесите на следующий год.' } },
    },
  });

  const users = await prisma.user.count();
  const requests = await prisma.request.count();
  const decisions = await prisma.decision.count();
  console.log(`Готово: пользователей ${users}, заявок ${requests}, решений ${decisions}`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
