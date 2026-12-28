import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  MinLength,
} from 'class-validator';

export class DeleteUsersDto {
  @ApiProperty({
    description:
      'O‘chiriladigan akkauntlar ID‘si. Ro‘yxatni /maintenance/suspicious dan oling.',
    type: [String],
    example: [
      '24c5014d-c2a0-4590-b4b9-175ad3da582b',
      '1707953d-1ad3-4cb7-8627-dda33fcac112',
    ],
  })
  @IsArray()
  @IsUUID('4', { each: true })
  ids: string[];
}

export class ResetCredentialsDto {
  @ApiPropertyOptional({
    description:
      'Faqat shu ID‘lar uchun. Bo‘sh qoldirilsa — barcha toza akkauntlar.',
    type: [String],
    example: [],
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  userIds?: string[];

  @ApiPropertyOptional({
    description:
      'true bo‘lsa, shubhali akkauntlar ham qayta tiklanadi. Odatda kerak emas.',
    default: false,
    example: false,
  })
  @IsOptional()
  @IsBoolean()
  includeSuspicious?: boolean;

  @ApiPropertyOptional({
    description: 'true bo‘lsa, username ham yangilanadi.',
    default: false,
    example: false,
  })
  @IsOptional()
  @IsBoolean()
  rotateUsername?: boolean;

  @ApiPropertyOptional({
    description: 'Yangi parol uzunligi (10–64).',
    minimum: 10,
    maximum: 64,
    default: 14,
    example: 14,
  })
  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(64)
  passwordLength?: number;
}

export class SetCredentialsDto {
  @ApiPropertyOptional({
    description: 'Yangi username (kichik harfga keltiriladi).',
    example: 'operator1',
    minLength: 3,
  })
  @IsOptional()
  @IsString()
  @MinLength(3)
  username?: string;

  @ApiPropertyOptional({
    description: 'Yangi parol, kamida 10 belgi.',
    example: 'juda-kuchli-parol',
    minLength: 10,
  })
  @IsOptional()
  @IsString()
  @MinLength(10)
  password?: string;
}
