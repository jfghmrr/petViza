import { Type } from 'class-transformer';
import {
  IsEnum, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength,
} from 'class-validator';
import { DecisionAction, RequestStatus, RequestType } from '@prisma/client';

// DTO описывают форму входящих данных. ValidationPipe из main.ts проверяет
// каждый запрос по этим правилам и сам возвращает 400 - до того, как
// данные дойдут до сервиса. В сервисе можно считать вход уже корректным.

export class CreateRequestDto {
  @IsString()
  @MinLength(3, { message: 'название короче 3 символов' })
  @MaxLength(200)
  title!: string;

  @IsEnum(RequestType, { message: 'тип должен быть PURCHASE, TRIP или VACATION' })
  type!: RequestType;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'сумма - число максимум с двумя знаками после запятой' })
  @Min(0)
  amount?: number;

  @IsString()
  @MaxLength(2000)
  description!: string;
}

export class UpdateRequestDto {
  @IsOptional() @IsString() @MinLength(3) @MaxLength(200)
  title?: string;

  @IsOptional() @IsEnum(RequestType)
  type?: RequestType;

  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0)
  amount?: number;

  @IsOptional() @IsString() @MaxLength(2000)
  description?: string;
}

export class DecideDto {
  @IsEnum(DecisionAction, { message: 'действие должно быть APPROVE или REJECT' })
  action!: DecisionAction;

  // обязательность комментария при отклонении - бизнес-правило 6,
  // оно проверяется в сервисе, а не здесь: правила живут в одном месте
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;
}

export class ListQueryDto {
  @IsOptional() @IsEnum(RequestStatus)
  status?: RequestStatus;

  @IsOptional() @IsEnum(RequestType)
  type?: RequestType;

  @IsOptional() @IsString() @MaxLength(200)
  search?: string;

  // из query-строки всё приходит строкой, @Type превращает "2" в число 2
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  limit?: number;
}
