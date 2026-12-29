import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { CreateUserDto } from './dto/create_user.dto';
import { UsersEntity } from 'src/entities/users.entity';
import { SingInUserDto } from './dto/sign_in-user.dto';
// import { ControlUsersEntity } from 'src/entities/control_users.entity';
import { UpdateControlUserDto } from './dto/update-conrolUser.dto';
import {
  CreateControlUserDto,
} from './dto/create_controlUser.dto';
import { ILike, In } from 'typeorm';
import { generatePassword } from './password.util';

/**
 * Tashqariga chiqariladigan ustunlar. `password` bu ro'yxatda YO'Q va
 * hech qachon bo'lmasligi kerak.
 */
const PUBLIC_USER_FIELDS: (keyof UsersEntity)[] = [
  'id',
  'full_name',
  'operator_number',
  'username',
  'role',
  'create_data',
];

/**
 * Hujumchi qoldirgan akkauntlarni aniqlash qoidalari.
 *
 * DIQQAT: apostrof (`'`) bo'yicha tekshirilmaydi — o'zbekcha ismlarda
 * (`Eshmat o'g'li`) u normal holat, aks holda real xodimlar shubhali
 * deb belgilanib ketardi.
 */
const SUSPICIOUS_RULES: { name: string; pattern: RegExp }[] = [
  { name: 'sql:select', pattern: /\bselect\b[\s\S]*\(|\(\s*select\b/i },
  { name: 'sql:sleep', pattern: /\b(pg_sleep|sleep\s*\(|benchmark\s*\()/i },
  { name: 'sql:waitfor', pattern: /waitfor\s+delay/i },
  { name: 'sql:dbms_pipe', pattern: /dbms_pipe/i },
  { name: 'sql:union', pattern: /\bunion\b[\s\S]*\bselect\b/i },
  { name: 'sql:xor', pattern: /\bxor\b/i },
  { name: 'sql:sysdate', pattern: /\b(sysdate|from\s+dual)\b/i },
  { name: 'sql:chr', pattern: /\bchr\s*\(/i },
  { name: 'sql:comment', pattern: /--\s|#$|\/\*/ },
  { name: 'sql:tautology', pattern: /\b(or|and)\b\s*[\d'"(]+\s*[*=<>]/i },
  {
    name: 'sql:ddl',
    pattern: /\b(drop|truncate|insert\s+into|delete\s+from)\b/i,
  },
  { name: 'sql:sysvar', pattern: /@@/ },
  { name: 'sql:timefn', pattern: /\bif\s*\(\s*now\s*\(\s*\)/i },
  { name: 'encoded', pattern: /%2[0-9a-f]|%3[0-9a-f]/i },
  { name: 'xss', pattern: /<\s*(script|img|svg|iframe)\b|javascript:/i },
  { name: 'path-traversal', pattern: /\.\.[\\/]/ },
  { name: 'broken-encoding', pattern: /�/ },
  { name: 'backslash-escape', pattern: /\\{2,}|\\"/ },
];

const KNOWN_ROLES = ['operator', 'admin'];

@Injectable()
export class AuthServise {
  constructor(private readonly jwtServise: JwtService) {}
  async createUser(createUser: CreateUserDto) {
    const findUser = await UsersEntity.findOne({
      where: {
        username: createUser.username,
      },
    }).catch((e) => {
      throw new HttpException('Bad Request ', HttpStatus.BAD_REQUEST);
    });

    if (findUser) {
      throw new HttpException('username alredy registered', HttpStatus.FOUND);
    }


    const addedUser = await UsersEntity.createQueryBuilder()
      .insert()
      .into(UsersEntity)
      .values({
        full_name : createUser.full_name  ,
        operator_number: createUser.operator_number ,
        username: createUser.username,
        password: createUser.password,
        role: createUser.role,
      })
      .returning(['id', 'role', 'password'])
      .execute()
      .catch((e) => {

        throw new HttpException('Bad Request ', HttpStatus.BAD_REQUEST);
      });

    return {
      message: 'You have successfully registered',
      role :  addedUser.raw.at(-1).role,
      token: this.sign(
        addedUser.raw.at(-1).id,
        addedUser.raw.at(-1).role,
        addedUser.raw.at(-1).password,
      ),
    };
  }
  async signIn(signInDto: SingInUserDto) {
    console.log(signInDto);
    
    const finduser = await UsersEntity.findOne({
      where: {
        username: signInDto.username,
        password: signInDto.password,
      },
    }).catch((e) => {
      
      throw new HttpException('Bad Request ', HttpStatus.BAD_REQUEST);
    });

    if (!finduser) {
      throw new HttpException('Not found', HttpStatus.NOT_FOUND);
    }
    return {
      message: 'successfully sing In',
      role : finduser.role,
      token: this.sign(finduser.id, finduser.role, finduser.password),
    };
  }

  // async signInControlUser(body: ControlUserDto) {
  //   const finduser = await UsersEntity.findOne({
  //     where: {
  //       username: body.username.trim().toLowerCase(),
  //       password: body.password.trim(),
  //     },
  //   }).catch((e) => {
  //     throw new HttpException('Bad Request ', HttpStatus.BAD_REQUEST);
  //   });

  //   if (!finduser) {
  //     throw new HttpException('Not found user', HttpStatus.NOT_FOUND);
  //   }
  //   return {
  //     message: 'successfully sing In',
  //     token: this.sign(finduser.id, finduser.role, finduser.password),
  //   };
  // }

  async findOne(id: string) {
    const finduser = await UsersEntity.findOne({
      where: {
       id: id
      },
    }).catch(() => {
      throw new HttpException('Bad Request ', HttpStatus.BAD_REQUEST);
    });
    if (!finduser) {
      throw new HttpException('user not fount', HttpStatus.NOT_FOUND);
    }

return finduser
  }

  /**
   * Login sahifasidagi ro'yxat uchun eng minimal ma'lumot: faqat kimligini
   * tanlash uchun kerak bo'lgani. Parol ham, rol ham, yaratilgan sana ham
   * qaytarilmaydi — rol chiqsa, hujumchiga qaysi akkaunt admin ekani
   * ko'rinib qolardi.
   */
  async getLoginList() {
    const users = await UsersEntity.find({
      select: ['id', 'full_name', 'username'],
      order: { full_name: 'asc' },
    }).catch(() => {
      throw new HttpException('Bad Request ', HttpStatus.BAD_REQUEST);
    });

    return users;
  }

  async getAllControlUsers( username : string , role: string, pageNumber = 1,
    pageSize = 10) {

      const offset = (pageNumber - 1) * pageSize;
      if(username == 'null') {
        const [results, total] = await UsersEntity.findAndCount({
          where:
          {
            role: role == 'null' ? null : role,
          },
          select: PUBLIC_USER_FIELDS,
          order: {
            create_data: 'desc',
          },
          skip: offset,
          take: pageSize,
        }).catch((e) => {
          console.log(e);
          
          throw new HttpException('Bad Request ', HttpStatus.BAD_REQUEST);
        });
        const totalPages = Math.ceil(total / pageSize);
    
        return {
          results ,
          pagination: {
            currentPage: pageNumber,
            totalPages,
            pageSize,
            totalItems: total,
          },
        };
      } else {
        const [results, total] = await UsersEntity.findAndCount({
          where: [{
            username : username == 'null' ? null: ILike(`%${username}%`),
            role: role == 'null' ? null : role,
          },
          {
            full_name : username == 'null' ? null: ILike(`%${username}%`),
            role: role == 'null' ? null : role,
          },
        ],
          select: PUBLIC_USER_FIELDS,
          order: {
            create_data: 'desc',
          },
          skip: offset,
          take: pageSize,
        }).catch((e) => {
          console.log(e);
          
          throw new HttpException('Bad Request ', HttpStatus.BAD_REQUEST);
        });
        const totalPages = Math.ceil(total / pageSize);
    
        return {
          results ,
          pagination: {
            currentPage: pageNumber,
            totalPages,
            pageSize,
            totalItems: total,
          },
        };
      }

  }

  async createControlUser(body: CreateControlUserDto) {
    const findControlUser = await UsersEntity.findOne({
      where: {
        username: body.username.toLowerCase(),
      },
    }).catch((e) => {
      throw new HttpException('Bad Request ', HttpStatus.BAD_REQUEST);
    });

    if (findControlUser) {
      throw new HttpException('username alredy exist', HttpStatus.FOUND);
    }

    await UsersEntity.createQueryBuilder()
      .insert()
      .into(UsersEntity)
      .values({
        username: body.username.trim().toLowerCase(),
        password: body.password.trim(),
        role: body.role.toLowerCase(),
      })
      .execute()
      .catch((e) => {
        console.log(e);
        throw new HttpException('Bad Request ', HttpStatus.BAD_REQUEST);
      });
  }

  async updateControlUser(id: string, body: UpdateControlUserDto) {
    const findControlUser = await UsersEntity.findOne({
      where: { id },
    });

    if (!findControlUser) {
      throw new HttpException('Control USER not found', HttpStatus.NOT_FOUND);
    }

    const updatedVideo = await UsersEntity.update(id, {
      full_name : body.full_name || findControlUser.full_name,
      operator_number: body.operator_number || findControlUser.operator_number,
      username: body.username.trim().toLowerCase() || findControlUser.username,
      password: body.password.trim() || findControlUser.password,
      role: body.role || findControlUser.role,
    });

    return updatedVideo;
  }

  async deleteControlUser(id: string) {
    const findControlUser = await UsersEntity.findOne({
      where: { id },
    }).catch(() => {
      throw new HttpException('Bad request', HttpStatus.BAD_REQUEST);
    });

    if (!findControlUser) {
      throw new HttpException('Control user not found', HttpStatus.NOT_FOUND);
    }

    await UsersEntity.delete({ id });
  }

  // ---------------------------------------------------------------------
  // Maintenance: faqat `.env` dagi MAINTENANCE_TOKEN bilan chaqiriladi
  // ---------------------------------------------------------------------

  private inspect(user: UsersEntity) {
    const haystack = [user.username, user.full_name, user.operator_number]
      .filter(Boolean)
      .join('  ');

    const reasons = SUSPICIOUS_RULES.filter((rule) =>
      rule.pattern.test(haystack),
    ).map((rule) => rule.name);

    if (user.role && !KNOWN_ROLES.includes(user.role)) {
      reasons.push('unknown-role');
    }

    return reasons;
  }

  /**
   * Shubhali akkauntlar ro'yxati. HECH NARSANI O'CHIRMAYDI —
   * faqat ko'rib chiqish uchun hisobot qaytaradi.
   */
  async listSuspiciousUsers() {
    const users = await UsersEntity.find({
      select: [...PUBLIC_USER_FIELDS],
      order: { create_data: 'desc' },
    });

    const suspicious: any[] = [];
    const clean: any[] = [];

    for (const user of users) {
      const reasons = this.inspect(user);
      const row = {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        operator_number: user.operator_number,
        role: user.role,
        created_at: user.create_data,
      };
      if (reasons.length) suspicious.push({ ...row, reasons });
      else clean.push(row);
    }

    // Naqsh bo'yicha tekshiruvning o'zi yetarli emas: skaner `username` ni
    // fuzz qiladi, lekin `full_name` va `operator_number` ni Swagger'dagi
    // namuna qiymatida qoldiradi. Shu sababli 2026-12-25 dagi hujumda
    // yaratilgan hisoblarning qariyb uchdan ikkisi yuqoridagi qoidalarga
    // tushmaydi (`aTXEsmII`, `bxss.me`, `)` kabi zararsiz ko'rinadiganlar).
    //
    // Ishonchliroq belgi — bir xil (full_name, operator_number) juftligi
    // bilan ommaviy yaratilgan partiya. Uni shu yerda to'plab ko'rsatamiz:
    // `ids` ni to'g'ridan-to'g'ri delete-users ga berish mumkin.
    const bySignature = new Map<string, any>();

    for (const user of users) {
      const key = `${user.full_name ?? ''} ${user.operator_number ?? ''}`;
      let group = bySignature.get(key);

      if (!group) {
        group = {
          full_name: user.full_name,
          operator_number: user.operator_number,
          count: 0,
          first_created: user.create_data,
          last_created: user.create_data,
          ids: [] as string[],
        };
        bySignature.set(key, group);
      }

      group.count++;
      group.ids.push(user.id);
      if (user.create_data < group.first_created) {
        group.first_created = user.create_data;
      }
      if (user.create_data > group.last_created) {
        group.last_created = user.create_data;
      }
    }

    // Yakka hisoblar partiya emas — faqat takrorlanganlari qiziq.
    const groups = [...bySignature.values()]
      .filter((group) => group.count > 1)
      .sort((a, b) => b.count - a.count);

    return {
      totals: {
        all: users.length,
        suspicious: suspicious.length,
        clean: clean.length,
      },
      groups,
      suspicious,
      clean,
    };
  }

  /**
   * Berilgan ID'lar bo'yicha akkauntlarni o'chiradi.
   * Arizasi yoki tarixi bor akkaunt o'chirilmaydi (FK) — u `skipped` ga tushadi.
   */
  async deleteUsersByIds(ids: string[]) {
    if (!Array.isArray(ids) || ids.length === 0) {
      throw new HttpException('ids is required', HttpStatus.BAD_REQUEST);
    }

    const deleted: string[] = [];
    const skipped: { id: string; reason: string }[] = [];

    for (const id of ids) {
      const user = await UsersEntity.findOne({ where: { id } }).catch(
        () => null,
      );
      if (!user) {
        skipped.push({ id, reason: 'not found' });
        continue;
      }
      try {
        await UsersEntity.delete({ id });
        deleted.push(id);
      } catch (e: any) {
        // Odatda: bog'liq ariza/tarix yozuvlari bor (foreign key).
        skipped.push({ id, reason: e?.message ?? 'delete failed' });
      }
    }

    return { deletedCount: deleted.length, deleted, skipped };
  }

  /**
   * Parolni (va ixtiyoriy ravishda username'ni) qayta generatsiya qiladi.
   * Yangi parollar FAQAT shu javobda qaytariladi — saqlab qoling.
   *
   * DIQQAT: parol bazaga ochiq matnda yoziladi, chunki `signIn` uni
   * to'g'ridan-to'g'ri solishtiradi. Hashlash joriy qilinsa, shu yer ham
   * `signIn` bilan birga o'zgarishi kerak.
   */
  async resetCredentials(options: {
    userIds?: string[];
    includeSuspicious?: boolean;
    rotateUsername?: boolean;
    passwordLength?: number;
  }) {
    const {
      userIds,
      includeSuspicious = false,
      rotateUsername = false,
      passwordLength = 14,
    } = options ?? {};

    const users = await UsersEntity.find({
      where: userIds?.length ? { id: In(userIds) } : {},
      order: { create_data: 'asc' },
    });

    if (!users.length) {
      throw new HttpException('no users matched', HttpStatus.NOT_FOUND);
    }

    const credentials: any[] = [];
    const skipped: any[] = [];

    for (const user of users) {
      // Shubhali akkauntga yangi parol berib qo'ymaslik uchun: uni o'chirish
      // kerakmi yoki yo'qmi — avval odam hal qilsin.
      if (!includeSuspicious && this.inspect(user).length) {
        skipped.push({
          id: user.id,
          username: user.username,
          reason: 'suspicious — avval ko‘rib chiqing',
        });
        continue;
      }

      const newPassword = generatePassword(passwordLength);
      const patch: Partial<UsersEntity> = { password: newPassword };

      let newUsername = user.username;
      if (rotateUsername) {
        const suffix = generatePassword(5).toLowerCase();
        const base = (user.operator_number || 'user').replace(
          /[^a-zA-Z0-9]/g,
          '',
        );
        newUsername = `${base || 'user'}_${suffix}`;
        patch.username = newUsername;
      }

      await UsersEntity.update(user.id, patch);

      credentials.push({
        id: user.id,
        full_name: user.full_name,
        operator_number: user.operator_number,
        username: newUsername,
        password: newPassword,
      });
    }

    return {
      message:
        'Parollar yangilandi. Bu javobni saqlab qoling — API orqali boshqa ko‘rsatilmaydi.',
      updatedCount: credentials.length,
      credentials,
      skipped,
    };
  }

  /**
   * Bitta userga aniq username/parol o'rnatish (qo'lda tanlangan qiymatlar).
   */
  async setCredentials(id: string, username?: string, password?: string) {
    const user = await UsersEntity.findOne({ where: { id } });
    if (!user) {
      throw new HttpException('user not found', HttpStatus.NOT_FOUND);
    }
    if (!username && !password) {
      throw new HttpException(
        'username or password required',
        HttpStatus.BAD_REQUEST,
      );
    }

    const patch: Partial<UsersEntity> = {};

    if (username) {
      const normalized = username.trim().toLowerCase();
      const clash = await UsersEntity.findOne({
        where: { username: normalized },
      });
      if (clash && clash.id !== id) {
        throw new HttpException('username already taken', HttpStatus.CONFLICT);
      }
      patch.username = normalized;
    }

    if (password) {
      if (password.trim().length < 10) {
        throw new HttpException(
          'password must be at least 10 characters',
          HttpStatus.BAD_REQUEST,
        );
      }
      patch.password = password.trim();
    }

    await UsersEntity.update(id, patch);

    return { id, username: patch.username ?? user.username, updated: true };
  }

  async validateUser(id: string, pass: string): Promise<any> {

    const user = await UsersEntity.findOne({
      where: { id },
    }).catch(() => {
      throw new HttpException('Bad request', HttpStatus.BAD_REQUEST);
    });
    if (user && user.password === pass) {
      const { password, ...result } = user;
      return result;
    }
    return null;
  }

  sign(id: string, role: string, password: string) {
    return this.jwtServise.sign({ id, role, password });
  }

  async verify(token: string) {
    try {
      const verifytoken = await this.jwtServise
        .verifyAsync(token)
        .catch((e) => {
          // throw new UnauthorizedException(e);
          throw new HttpException(e.message, HttpStatus.BAD_REQUEST);
        });
      return verifytoken;
    } catch (error) {
      throw new HttpException(error.message, HttpStatus.BAD_REQUEST);
    }
  }
}
