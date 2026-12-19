import { IsOptional, IsString, MaxLength } from 'class-validator';

/** What the browser may send about its own errors. Anything else is stripped by the validation pipe. */
export class FrontendLogDto {
  @IsString()
  @MaxLength(2000)
  message!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  stack?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  url?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  userAgent?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  user?: string;
}
