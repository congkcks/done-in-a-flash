import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class RegisterDto {
  @IsEmail({}, { message: "Email không hợp lệ." })
  email!: string;

  @IsString()
  @MinLength(6, { message: "Mật khẩu cần có ít nhất 6 ký tự." })
  @MaxLength(128)
  password!: string;

  @IsString()
  @MinLength(1, { message: "Vui lòng nhập tên hiển thị." })
  @MaxLength(100)
  displayName!: string;

  @IsOptional()
  @IsIn(["A1", "A2", "B1", "TOEIC"])
  preferredLevel?: "A1" | "A2" | "B1" | "TOEIC";
}

export class LoginDto {
  @IsEmail({}, { message: "Email không hợp lệ." })
  email!: string;

  @IsString()
  @MinLength(1, { message: "Vui lòng nhập mật khẩu." })
  @MaxLength(128)
  password!: string;
}

export class RequestPasswordResetDto {
  @IsEmail({}, { message: "Email không hợp lệ." })
  email!: string;
}

export class ConfirmPasswordResetDto {
  @IsString()
  @MinLength(16)
  token!: string;

  @IsString()
  @MinLength(6, { message: "Mật khẩu mới phải có ít nhất 6 ký tự." })
  @MaxLength(128)
  newPassword!: string;
}

export class ChangePasswordDto {
  @IsString()
  @MinLength(6, { message: "Mật khẩu mới phải có ít nhất 6 ký tự." })
  @MaxLength(128)
  newPassword!: string;

  @IsOptional()
  @IsString()
  currentPassword?: string;
}
