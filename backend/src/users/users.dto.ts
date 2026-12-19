import { IsEnum } from 'class-validator';
import { UserRole } from './user.interface';

export class UpdateRoleDto {
  @IsEnum(UserRole)
  role!: UserRole;
}
