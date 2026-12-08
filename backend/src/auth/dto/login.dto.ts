import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin' })
  @IsNotEmpty({ message: 'El usuario es obligatorio' })
  @IsString({ message: 'El usuario debe ser texto' })
  @MaxLength(50, { message: 'El usuario admite hasta 50 caracteres' })
  nombreUsuario!: string;

  @ApiProperty({ example: 'cambia-esta-clave' })
  @IsNotEmpty({ message: 'La contraseña es obligatoria' })
  @IsString({ message: 'La contraseña debe ser texto' })
  // Límite de bytes que Bcrypt considera.
  @MaxLength(72, { message: 'La contraseña admite hasta 72 caracteres' })
  password!: string;
}
