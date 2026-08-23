import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { IsEmail, IsString, MinLength } from 'class-validator';
import { AuthService } from './auth.service';
import { CurrentUser, JwtGuard, User } from './jwt.guard';

// DTO - описание формы входящих данных. ValidationPipe в main.ts проверяет
// каждый запрос по этим правилам и сам возвращает 400 с понятным текстом.
class LoginDto {
  @IsEmail({}, { message: 'email указан неверно' })
  email!: string;

  @IsString()
  @MinLength(6, { message: 'пароль короче 6 символов' })
  password!: string;
}

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}

  // 200 вместо стандартного для POST 201: мы ничего не создали, а проверили
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto.email, dto.password);
  }

  // кто я. Фронт зовёт этот маршрут после перезагрузки страницы,
  // чтобы восстановить роль и имя по сохранённому токену
  @Get('me')
  @UseGuards(JwtGuard)
  me(@User() user: CurrentUser) {
    return user;
  }
}
