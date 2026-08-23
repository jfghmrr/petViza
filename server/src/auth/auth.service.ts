import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma.service';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
  ) {}

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });

    // Ошибка намеренно одинаковая и для неизвестного email, и для неверного пароля.
    // Иначе по разнице ответов можно перебором выяснить, кто заведён в системе.
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new UnauthorizedException('Неверный email или пароль');
    }

    // Полезная нагрузка токена. Пароля и хеша здесь быть не должно:
    // содержимое токена не зашифровано, его читает кто угодно.
    const payload = { sub: user.id, role: user.role, department: user.department };

    return {
      accessToken: await this.jwt.signAsync(payload),
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        department: user.department,
      },
    };
  }
}
