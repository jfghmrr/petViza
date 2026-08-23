import { CanActivate, ExecutionContext, Injectable, UnauthorizedException, createParamDecorator } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';

export type CurrentUser = { id: string; role: Role; department: string };

// Guard - "вышибала" перед маршрутом: пускает дальше или отказывает.
// Этот отвечает только на вопрос "ты вообще залогинен?" -> 401.
@Injectable()
export class JwtGuard implements CanActivate {
  constructor(private jwt: JwtService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const header: string | undefined = req.headers.authorization;

    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Требуется токен');
    }

    try {
      const payload = await this.jwt.verifyAsync(header.slice(7));
      // кладём пользователя в запрос, дальше его достанет декоратор @User()
      req.user = { id: payload.sub, role: payload.role, department: payload.department } as CurrentUser;
      return true;
    } catch {
      throw new UnauthorizedException('Токен недействителен или истёк');
    }
  }
}

// Чтобы в контроллере писать @User() user, а не лезть в req руками
export const User = createParamDecorator((_data, ctx: ExecutionContext): CurrentUser => {
  return ctx.switchToHttp().getRequest().user;
});
