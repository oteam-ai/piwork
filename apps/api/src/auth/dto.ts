import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]{3,32}$/;
const PASSWORD_PATTERN =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{8,128}$/;

export class RegisterDto {
  @IsOptional()
  @IsString()
  @Matches(USERNAME_PATTERN, { message: 'auth.invalidUsername' })
  username?: string;

  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  name?: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(PASSWORD_PATTERN, { message: 'auth.weakPassword' })
  password!: string;
}

export class LoginDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(254)
  identifier?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;
}

export class SendEmailCodeDto {
  @IsEmail()
  email!: string;

  @IsOptional()
  @IsIn(['login', 'register', 'reset'])
  purpose?: 'login' | 'register' | 'reset';

  @IsString()
  @MaxLength(64)
  captchaId!: string;

  @IsString()
  @Matches(/^[A-Za-z0-9]{4}$/, { message: 'auth.captchaInvalid' })
  captchaAnswer!: string;
}

export class EmailCodeLoginDto {
  @IsEmail()
  email!: string;

  @Matches(/^\d{6}$/, { message: 'auth.invalidCodeFormat' })
  code!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  name?: string;
}

export class ResetPasswordDto {
  @IsEmail()
  email!: string;

  @Matches(/^\d{6}$/, { message: 'auth.invalidCodeFormat' })
  code!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(PASSWORD_PATTERN, { message: 'auth.weakPassword' })
  password!: string;
}

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(USERNAME_PATTERN, { message: 'auth.invalidUsername' })
  username?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(PASSWORD_PATTERN, { message: 'auth.weakPassword' })
  password?: string;

  /** Data URL of a square avatar; an empty string clears it. */
  @IsOptional()
  @IsString()
  @MaxLength(150_000)
  @Matches(/^$|^data:image\/(?:png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/)
  avatar?: string;
}
