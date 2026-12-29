import {
  Post,
  Body,
  HttpCode,
  HttpStatus,
  Patch,
  Param,
  Get,
  Query,
  Delete,
  UseGuards,
} from '@nestjs/common';
import { AuthServise } from './auth.service';
import { Controller } from '@nestjs/common';
import { CreateUserDto } from './dto/create_user.dto';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiHeader,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { SingInUserDto } from './dto/sign_in-user.dto';
import { UpdateControlUserDto } from './dto/update-conrolUser.dto';
import { RequiredRoles } from './guards/roles.decorator';
import { MaintenanceGuard } from './guards/maintenance.guard';
import {
  DeleteUsersDto,
  ResetCredentialsDto,
  SetCredentialsDto,
} from './dto/maintenance.dto';
import { RolesEnum } from 'src/types';


@Controller('Auth')
@ApiTags('Auth')
export class AuthController {
  constructor(private readonly service: AuthServise) {}

  /**
   * Yangi user yaratish. Admin JWT'ga EMAS, `.env` dagi MAINTENANCE_TOKEN ga
   * tayanadi: hujum paytida bu endpoint ochiq edi va `"role":"admin"` ni
   * qabul qilardi, shuning uchun bazadagi `admin` rollariga ishonib
   * bo'lmaydi — ular orasida hujumchi yaratgani ham bor.
   */
  @Post('/user/register')
  @UseGuards(MaintenanceGuard)
  @HttpCode(HttpStatus.CREATED)
  @ApiHeader({
    name: 'Authorization',
    description: 'Bearer <MAINTENANCE_TOKEN>',
  })
  @ApiOperation({ summary: 'Faqat .env dagi MAINTENANCE_TOKEN bilan' })
  @ApiBody({
    schema: {
      type: 'object',
      required: [ 'username','role' ,'password'],
      properties: {
        full_name: {
          type: 'string',
          default: `Eshmat Eshmatov Eshmat o'g'li`,
        },
        operator_number: {
          type: 'string',
          default: `1233`,
        },
        username: {
          type: 'string',
          default: `Eshmat Eshmatov Eshmat o'g'li`,
        },
        role: {
          type: 'string',
          default: 'operator',
        },
        password: {
          type: 'string',
          default: '123',
        },
      },
    },
  })
  register(@Body() body: CreateUserDto) {
    return this.service.createUser(body);
  }

  @Post('user/signIn')
  @HttpCode(HttpStatus.OK)
  @ApiBody({
    schema: {
      type: 'object',
      required: ['username', 'password'],
      properties: {
      
        username: {
          type: 'string',
          default: `Eshmat Eshmatov Eshmat o'g'li`,
        },
        password: {
          type: 'string',
          default: '123',
        },
      },
    },
  })
  signIn(@Body() body: SingInUserDto) {
    return this.service.signIn(body);
  }

  /**
   * Login sahifasidagi "Выберите пользователя" ro'yxati uchun.
   * Faqat `{id, full_name, username}` qaytaradi.
   *
   * TODO(xavfsizlik): frontend shu endpointga ko'chgach, `getUser/all` ga
   * `@RequiredRoles(RolesEnum.ADMIN)` qo'yilsin.
   */
  @Get('loginList')
  @ApiOkResponse()
  @ApiOperation({ summary: 'Login sahifasi uchun minimal ro‘yxat' })
  async loginList() {
    return await this.service.getLoginList();
  }

  @Get('getUser/all')
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  @ApiOkResponse()
  @ApiOperation({ summary: 'write role or null' })
  async findall(
    @Query('search') search: string,
    @Query('role') role: string,
    @Query('page') page: string,
    @Query('pageSize') pageSize: string,) {
    return await this.service.getAllControlUsers(search, role , +page , +pageSize);
  }


  /**
   * Parol va rolni o'zgartira oladi, shuning uchun register bilan bir xil
   * himoya: `.env` dagi MAINTENANCE_TOKEN. Admin JWT yetarli emas —
   * bazadagi `admin` rollari orasida hujumchi yaratgani ham bor, aks holda
   * u mavjud akkauntni PATCH qilib egallab olaverardi.
   */
  @Patch('/updateUser/:id')
  @UseGuards(MaintenanceGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiHeader({
    name: 'Authorization',
    description: 'Bearer <MAINTENANCE_TOKEN>',
  })
  @ApiOperation({ summary: 'Faqat .env dagi MAINTENANCE_TOKEN bilan' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        full_name: {
          type: 'string',
          default: `Eshmat Eshmatov Eshmat o'g'li`,
        },
        operator_number: {
          type: 'string',
          default: `1233`,
        },
        username: {
          type: 'string',
          default: `operator`,
        },
        role: {
          type: 'string',
          default: 'moderator',
        },
        password: {
          type: 'string',
          default: '123',
        },
      },
    },
  })
  // @ApiOperation({ summary: 'Attendance Punch In' })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  async updateControlUser(
    @Param('id') id: string,
    @Body() updateControlUserDto: UpdateControlUserDto,
  ) {
    await this.service.updateControlUser(id, updateControlUserDto);
  }
  @RequiredRoles(RolesEnum.ADMIN)
  @Delete('/deleteUser/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  @ApiNoContentResponse()
  async deleteControlUser(@Param('id') id: string): Promise<void> {
    await this.service.deleteControlUser(id);
  }

  // ---------------------------------------------------------------------
  // Maintenance — `Authorization: Bearer <MAINTENANCE_TOKEN>` talab qiladi.
  // Bu token `.env` da turadi va oddiy admin JWT'ga tayanmaydi: hujum paytida
  // har kim o'zini admin qilib ro'yxatdan o'tkaza olgan, shuning uchun
  // bazadagi rollarga ishonib bo'lmaydi.
  // ---------------------------------------------------------------------

  @Get('maintenance/suspicious')
  @UseGuards(MaintenanceGuard)
  @ApiHeader({
    name: 'Authorization',
    description: 'Bearer <MAINTENANCE_TOKEN>',
  })
  @ApiOperation({
    summary: 'Shubhali akkauntlar hisoboti (hech narsa o‘chirmaydi)',
  })
  async suspicious() {
    return await this.service.listSuspiciousUsers();
  }

  @Post('maintenance/delete-users')
  @UseGuards(MaintenanceGuard)
  @HttpCode(HttpStatus.OK)
  @ApiHeader({
    name: 'Authorization',
    description: 'Bearer <MAINTENANCE_TOKEN>',
  })
  @ApiOperation({ summary: 'Tanlangan akkauntlarni ommaviy o‘chirish' })
  async deleteUsers(@Body() body: DeleteUsersDto) {
    return await this.service.deleteUsersByIds(body.ids);
  }

  @Post('maintenance/reset-credentials')
  @UseGuards(MaintenanceGuard)
  @HttpCode(HttpStatus.OK)
  @ApiHeader({
    name: 'Authorization',
    description: 'Bearer <MAINTENANCE_TOKEN>',
  })
  @ApiOperation({
    summary: 'Parolni (va ixtiyoriy username) qayta generatsiya qilish',
  })
  async resetCredentials(@Body() body: ResetCredentialsDto) {
    return await this.service.resetCredentials(body);
  }

  @Patch('maintenance/credentials/:id')
  @UseGuards(MaintenanceGuard)
  @HttpCode(HttpStatus.OK)
  @ApiHeader({
    name: 'Authorization',
    description: 'Bearer <MAINTENANCE_TOKEN>',
  })
  @ApiOperation({ summary: 'Bitta userga aniq username/parol o‘rnatish' })
  async setCredentials(
    @Param('id') id: string,
    @Body() body: SetCredentialsDto,
  ) {
    return await this.service.setCredentials(id, body.username, body.password);
  }
}
