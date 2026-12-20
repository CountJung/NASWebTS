import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

const MAX_PATH_LENGTH = 4096;
const MAX_NAME_LENGTH = 255;
export const MAX_BULK_ITEMS = 1000;

export class PathQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(MAX_PATH_LENGTH)
  path?: string;
}

export class RequiredPathQueryDto {
  @IsString()
  @MaxLength(MAX_PATH_LENGTH)
  path!: string;
}

export class PathsBodyDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_BULK_ITEMS)
  @IsString({ each: true })
  @MaxLength(MAX_PATH_LENGTH, { each: true })
  paths!: string[];
}

export class CreateDirectoryDto {
  @IsOptional()
  @IsString()
  @MaxLength(MAX_PATH_LENGTH)
  path?: string;

  @IsString()
  @MaxLength(MAX_NAME_LENGTH)
  name!: string;
}

export class RenameDto {
  @IsString()
  @MaxLength(MAX_PATH_LENGTH)
  path!: string;

  @IsString()
  @MaxLength(MAX_NAME_LENGTH)
  newName!: string;
}

export class RestoreDto {
  @IsString()
  @MaxLength(MAX_NAME_LENGTH)
  fileName!: string;
}

export class RestoreMultipleDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_BULK_ITEMS)
  @IsString({ each: true })
  @MaxLength(MAX_NAME_LENGTH, { each: true })
  fileNames!: string[];
}

export class UploadBodyDto {
  @IsOptional()
  @IsString()
  @MaxLength(MAX_PATH_LENGTH)
  @Transform(({ value }: { value: unknown }) =>
    value === undefined ? '/' : value,
  )
  path?: string;
}

export class TicketQueryDto {
  @IsString()
  @MaxLength(128)
  ticket!: string;
}
