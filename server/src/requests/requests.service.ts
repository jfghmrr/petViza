import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException,
} from '@nestjs/common';
import { Prisma, Request as RequestModel } from '@prisma/client';
import { CurrentUser } from '../auth/jwt.guard';
import { PrismaService } from '../prisma.service';
import { CreateRequestDto, DecideDto, ListQueryDto, UpdateRequestDto } from './dto';

/**
 * ЗДЕСЬ ЖИВУТ ВСЕ СЕМЬ БИЗНЕС-ПРАВИЛ.
 *
 * 1. Редактировать заявку может только автор и только в статусе DRAFT.
 * 2. Отправить на согласование может только автор: DRAFT -> PENDING.
 * 3. Согласовать/отклонить может только MANAGER и только из PENDING.
 * 4. Нельзя согласовать собственную заявку, даже будучи MANAGER.
 * 5. EMPLOYEE видит только свои заявки, MANAGER - заявки своего подразделения.
 * 6. При отклонении комментарий обязателен, при согласовании - нет.
 * 7. Любой другой переход статуса запрещён -> 409.
 *
 * Контроллер не принимает решений: он только принимает HTTP-запрос и зовёт этот сервис.
 * Правила намеренно не размазаны по контроллеру и не продублированы на фронте.
 */
@Injectable()
export class RequestsService {
  constructor(private prisma: PrismaService) {}

  // ПРАВИЛО 5 - видимость. Единственное место, где решается, чьи заявки человек вправе увидеть.
  private visibilityFilter(user: CurrentUser): Prisma.RequestWhereInput {
    return user.role === 'MANAGER'
      ? { author: { department: user.department } }
      : { authorId: user.id };
  }

  async findAll(user: CurrentUser, query: ListQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.RequestWhereInput = {
      AND: [
        this.visibilityFilter(user), // фильтр прав нельзя обойти параметрами запроса
        query.status ? { status: query.status } : {},
        query.type ? { type: query.type } : {},
        query.search ? { title: { contains: query.search, mode: 'insensitive' } } : {},
      ],
    };

    // два запроса в одной транзакции: сами записи и общее количество для пагинации
    const [items, total] = await this.prisma.$transaction([
      this.prisma.request.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { author: { select: { id: true, fullName: true, department: true } } },
      }),
      this.prisma.request.count({ where }),
    ]);

    return { items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) };
  }

  async findOne(id: string, user: CurrentUser) {
    const request = await this.prisma.request.findFirst({
      // ПРАВИЛО 5: фильтр видимости прямо в запросе к БД.
      // Чужая заявка не "найдена и скрыта", а не найдена вовсе.
      where: { AND: [{ id }, this.visibilityFilter(user)] },
      include: {
        author: { select: { id: true, fullName: true, department: true } },
        decisions: {
          orderBy: { createdAt: 'asc' },
          include: { actor: { select: { id: true, fullName: true } } },
        },
      },
    });

    // 404, а не 403: иначе по разнице ответов можно узнать, что заявка с таким id существует
    if (!request) throw new NotFoundException('Заявка не найдена');
    return request;
  }

  async create(user: CurrentUser, dto: CreateRequestDto) {
    // новая заявка всегда рождается черновиком, статус снаружи задать нельзя
    return this.prisma.request.create({
      data: { ...dto, status: 'DRAFT', authorId: user.id },
    });
  }

  async update(id: string, user: CurrentUser, dto: UpdateRequestDto) {
    const request = await this.getVisibleOrThrow(id, user);

    // ПРАВИЛО 1, часть первая: только автор
    if (request.authorId !== user.id) {
      throw new ForbiddenException('Редактировать заявку может только её автор');
    }
    // ПРАВИЛО 1, часть вторая: только черновик
    if (request.status !== 'DRAFT') {
      throw new ConflictException('Редактировать можно только заявку в статусе DRAFT');
    }

    return this.prisma.request.update({ where: { id }, data: dto });
  }

  async remove(id: string, user: CurrentUser) {
    const request = await this.getVisibleOrThrow(id, user);

    if (request.authorId !== user.id) {
      throw new ForbiddenException('Удалить заявку может только её автор');
    }
    if (request.status !== 'DRAFT') {
      throw new ConflictException('Удалить можно только заявку в статусе DRAFT');
    }

    await this.prisma.request.delete({ where: { id } });
  }

  async submit(id: string, user: CurrentUser) {
    const request = await this.getVisibleOrThrow(id, user);

    // ПРАВИЛО 2: отправляет только автор
    if (request.authorId !== user.id) {
      throw new ForbiddenException('Отправить на согласование может только автор');
    }
    // ПРАВИЛО 2 + ПРАВИЛО 7: разрешён единственный переход DRAFT -> PENDING
    if (request.status !== 'DRAFT') {
      throw new ConflictException(
        `Отправить можно только черновик. Текущий статус: ${request.status}`,
      );
    }

    return this.prisma.request.update({ where: { id }, data: { status: 'PENDING' } });
  }

  async decide(id: string, user: CurrentUser, dto: DecideDto) {
    // ПРАВИЛО 3, часть первая: роль. На маршруте стоит RolesGuard, но проверяем и здесь:
    // сервис обязан быть безопасным сам по себе, даже если guard забудут повесить.
    if (user.role !== 'MANAGER') {
      throw new ForbiddenException('Согласовывать заявки может только руководитель');
    }

    const request = await this.getVisibleOrThrow(id, user);

    // ПРАВИЛО 4: нельзя согласовать собственную заявку, даже будучи руководителем
    if (request.authorId === user.id) {
      throw new ForbiddenException('Нельзя принимать решение по собственной заявке');
    }

    // ПРАВИЛО 3, часть вторая + ПРАВИЛО 7: решение принимается только из PENDING
    if (request.status !== 'PENDING') {
      throw new ConflictException(
        `Решение принимается только по заявке на согласовании. Текущий статус: ${request.status}`,
      );
    }

    // ПРАВИЛО 6: при отклонении комментарий обязателен, при согласовании - нет
    const comment = dto.comment?.trim();
    if (dto.action === 'REJECT' && !comment) {
      throw new BadRequestException('При отклонении комментарий обязателен');
    }

    const nextStatus = dto.action === 'APPROVE' ? 'APPROVED' : 'REJECTED';

    // Транзакция: либо записалось и решение, и новый статус, либо ничего.
    // Иначе можно получить заявку со статусом APPROVED без записи в истории.
    const [, updated] = await this.prisma.$transaction([
      this.prisma.decision.create({
        data: { requestId: id, actorId: user.id, action: dto.action, comment: comment || null },
      }),
      this.prisma.request.update({ where: { id }, data: { status: nextStatus } }),
    ]);

    return updated;
  }

  // Достаёт заявку с учётом ПРАВИЛА 5. Невидимая заявка = несуществующая.
  private async getVisibleOrThrow(id: string, user: CurrentUser): Promise<RequestModel> {
    const request = await this.prisma.request.findFirst({
      where: { AND: [{ id }, this.visibilityFilter(user)] },
    });
    if (!request) throw new NotFoundException('Заявка не найдена');
    return request;
  }
}
