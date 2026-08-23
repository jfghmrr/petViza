import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { CurrentUser } from '../auth/jwt.guard';
import { PrismaService } from '../prisma.service';
import { RequestsService } from './requests.service';

// Тесты проверяют БИЗНЕС-ПРАВИЛА, а не работу базы. Поэтому вместо настоящей
// PrismaService подставляем заглушку: тесты идут за миллисекунды, не требуют
// поднятого Postgres и не зависят от того, что сейчас лежит в БД.
// Это и есть практическая польза от внедрения зависимостей (DI).

const DEPARTMENT = 'Департамент ИТ';

const employee: CurrentUser = { id: 'user-employee', role: 'EMPLOYEE', department: DEPARTMENT };
const manager: CurrentUser = { id: 'user-manager', role: 'MANAGER', department: DEPARTMENT };

// заготовка заявки: по умолчанию черновик сотрудника
const makeRequest = (over: Partial<any> = {}) => ({
  id: 'request-1',
  title: 'Закупка мониторов',
  type: 'PURCHASE',
  amount: null,
  description: 'описание',
  status: 'DRAFT',
  authorId: employee.id,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...over,
});

describe('RequestsService - бизнес-правила', () => {
  let service: RequestsService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      request: {
        findFirst: jest.fn(),
        update: jest.fn().mockImplementation(({ data }) => Promise.resolve(makeRequest(data))),
        create: jest.fn(),
        delete: jest.fn(),
      },
      decision: { create: jest.fn() },
      $transaction: jest.fn().mockResolvedValue([null, makeRequest({ status: 'APPROVED' })]),
    };
    service = new RequestsService(prisma as PrismaService);
  });

  describe('Правило 2: отправить на согласование может только автор, только из DRAFT', () => {
    it('автор отправляет черновик -> статус становится PENDING', async () => {
      prisma.request.findFirst.mockResolvedValue(makeRequest({ status: 'DRAFT' }));

      const result = await service.submit('request-1', employee);

      expect(prisma.request.update).toHaveBeenCalledWith({
        where: { id: 'request-1' },
        data: { status: 'PENDING' },
      });
      expect(result.status).toBe('PENDING');
    });

    it('заявка уже на согласовании -> 409, повторно отправить нельзя (правило 7)', async () => {
      prisma.request.findFirst.mockResolvedValue(makeRequest({ status: 'PENDING' }));

      await expect(service.submit('request-1', employee)).rejects.toThrow(ConflictException);
      expect(prisma.request.update).not.toHaveBeenCalled();
    });
  });

  describe('Правило 1: редактировать может только автор и только черновик', () => {
    it('руководитель правит чужой черновик -> 403', async () => {
      prisma.request.findFirst.mockResolvedValue(makeRequest({ authorId: employee.id }));

      await expect(service.update('request-1', manager, { title: 'Подменённое название' }))
        .rejects.toThrow(ForbiddenException);
      expect(prisma.request.update).not.toHaveBeenCalled();
    });

    it('автор правит свою заявку, но она уже на согласовании -> 409', async () => {
      prisma.request.findFirst.mockResolvedValue(makeRequest({ status: 'PENDING' }));

      await expect(service.update('request-1', employee, { title: 'Новое название' }))
        .rejects.toThrow(ConflictException);
    });
  });

  describe('Правила 3 и 4: кто и что может согласовывать', () => {
    it('руководитель согласует чужую заявку из PENDING -> APPROVED', async () => {
      prisma.request.findFirst.mockResolvedValue(makeRequest({ status: 'PENDING' }));

      const result = await service.decide('request-1', manager, { action: 'APPROVE' });

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(result.status).toBe('APPROVED');
    });

    it('сотрудник пытается согласовать -> 403 даже без guard на маршруте', async () => {
      prisma.request.findFirst.mockResolvedValue(makeRequest({ status: 'PENDING' }));

      await expect(service.decide('request-1', employee, { action: 'APPROVE' }))
        .rejects.toThrow(ForbiddenException);
    });

    it('ПРАВИЛО 4: руководитель согласует СВОЮ заявку -> 403', async () => {
      prisma.request.findFirst.mockResolvedValue(
        makeRequest({ status: 'PENDING', authorId: manager.id }),
      );

      await expect(service.decide('request-1', manager, { action: 'APPROVE' }))
        .rejects.toThrow(ForbiddenException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('решение по черновику -> 409 (правило 7: из DRAFT согласовать нельзя)', async () => {
      prisma.request.findFirst.mockResolvedValue(makeRequest({ status: 'DRAFT' }));

      await expect(service.decide('request-1', manager, { action: 'APPROVE' }))
        .rejects.toThrow(ConflictException);
    });
  });

  describe('Правило 6: комментарий обязателен только при отклонении', () => {
    it('отклонение без комментария -> 400', async () => {
      prisma.request.findFirst.mockResolvedValue(makeRequest({ status: 'PENDING' }));

      await expect(service.decide('request-1', manager, { action: 'REJECT' }))
        .rejects.toThrow(BadRequestException);
    });

    it('комментарий из одних пробелов считается пустым -> 400', async () => {
      prisma.request.findFirst.mockResolvedValue(makeRequest({ status: 'PENDING' }));

      await expect(service.decide('request-1', manager, { action: 'REJECT', comment: '   ' }))
        .rejects.toThrow(BadRequestException);
    });

    it('согласование без комментария разрешено', async () => {
      prisma.request.findFirst.mockResolvedValue(makeRequest({ status: 'PENDING' }));

      await expect(service.decide('request-1', manager, { action: 'APPROVE' })).resolves.toBeDefined();
    });
  });

  describe('Правило 5: видимость', () => {
    it('сотрудник открывает чужую заявку -> 404, а не 403', async () => {
      // фильтр видимости встроен в запрос: чужая заявка просто не находится
      prisma.request.findFirst.mockResolvedValue(null);

      await expect(service.findOne('request-1', employee)).rejects.toThrow(NotFoundException);
    });

    it('сотруднику подставляется фильтр по автору, руководителю - по подразделению', async () => {
      prisma.request.findFirst.mockResolvedValue(makeRequest());

      await service.submit('request-1', employee);
      expect(prisma.request.findFirst.mock.calls[0][0].where.AND[1]).toEqual({ authorId: employee.id });

      await service.submit('request-1', manager).catch(() => undefined);
      expect(prisma.request.findFirst.mock.calls[1][0].where.AND[1])
        .toEqual({ author: { department: DEPARTMENT } });
    });
  });
});
