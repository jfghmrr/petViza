import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { CurrentUser } from './jwt.guard';

export const ROLES_KEY = 'roles';

// @Roles('MANAGER') просто вешает пометку на маршрут. Проверяет её guard ниже.
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

// Отвечает на вопрос "ты в нужной роли?" -> 403.
// Работает только после JwtGuard: без req.user проверять нечего.
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);

    // на маршруте нет пометки @Roles - ограничений по роли нет
    if (!required?.length) return true;

    const user: CurrentUser | undefined = ctx.switchToHttp().getRequest().user;
    if (!user || !required.includes(user.role)) {
      throw new ForbiddenException('Недостаточно прав');
    }
    return true;
  }
}
