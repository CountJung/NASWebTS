import { IsString, Length } from 'class-validator';

export class ExchangeCodeDto {
  @IsString()
  @Length(16, 128)
  code!: string;
}
