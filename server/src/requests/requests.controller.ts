import {
  Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { CurrentUser, JwtGuard, User } from '../auth/jwt.guard';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { CreateRequestDto, DecideDto, ListQueryDto, UpdateRequestDto } from './dto';
import { RequestsService } from './requests.service';

// Контроллер тонкий: разобрать HTTP и позвать сервис. Никаких if по ролям и статусам здесь нет.
@Controller('requests')
@UseGuards(JwtGuard) // без токена сюда не попасть ни на один маршрут
export class RequestsController {
  constructor(private service: RequestsService) {}

  @Get()
  list(@User() user: CurrentUser, @Query() query: ListQueryDto) {
    return this.service.findAll(user, query);
  }

  // ParseUUIDPipe отсекает мусорный id ещё до похода в базу -> 400
  @Get(':id')
  one(@Param('id', ParseUUIDPipe) id: string, @User() user: CurrentUser) {
    return this.service.findOne(id, user);
  }

  @Post()
  create(@User() user: CurrentUser, @Body() dto: CreateRequestDto) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @User() user: CurrentUser, @Body() dto: UpdateRequestDto) {
    return this.service.update(id, user, dto);
  }

  @Delete(':id')
  @HttpCode(204) // удалили, отдавать нечего
  remove(@Param('id', ParseUUIDPipe) id: string, @User() user: CurrentUser) {
    return this.service.remove(id, user);
  }

  @Post(':id/submit')
  @HttpCode(200)
  submit(@Param('id', ParseUUIDPipe) id: string, @User() user: CurrentUser) {
    return this.service.submit(id, user);
  }

  // Роль проверяется дважды: здесь guard-ом (быстрый отказ 403 до похода в БД)
  // и внутри сервиса. Guard - удобство, сервис - настоящая защита.
  @Post(':id/decision')
  @HttpCode(200)
  @UseGuards(RolesGuard)
  @Roles('MANAGER')
  decide(@Param('id', ParseUUIDPipe) id: string, @User() user: CurrentUser, @Body() dto: DecideDto) {
    return this.service.decide(id, user, dto);
  }
}
