import { Transform } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const toOptionalString = ({ value }: { value: unknown }): unknown => {
  if (value === undefined || value === null || value === '') return undefined;
  return typeof value === 'number' || typeof value === 'string'
    ? String(value).trim()
    : value;
};

export class UpdateSystemConfigDto {
  @IsOptional()
  @Transform(toOptionalString)
  @Matches(/^\d{1,5}$/, { message: 'backendPort must be a port number' })
  backendPort?: string;

  @IsOptional()
  @Transform(toOptionalString)
  @Matches(/^\d{1,5}$/, { message: 'frontendPort must be a port number' })
  frontendPort?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === '' || value == null ? undefined : Number(value),
  )
  @IsInt()
  @Min(1)
  @Max(168)
  logCleanupIntervalHours?: number;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === '' || value == null ? undefined : Number(value),
  )
  @IsInt()
  @Min(1)
  @Max(365)
  logRetentionDays?: number;
}

export class LogContentQueryDto {
  @IsString()
  @MaxLength(512)
  path!: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === '' || value == null ? undefined : Number(value),
  )
  @IsInt()
  @Min(10)
  @Max(5000)
  lines?: number;
}
