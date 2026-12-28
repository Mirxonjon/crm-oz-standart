import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, timingSafeEqual } from 'crypto';

/**
 * Maintenance (xizmat ko'rsatish) endpointlari uchun guard.
 *
 * Oddiy admin JWT'ga tayanmaydi: hujum paytida har kim o'zini `admin` qilib
 * ro'yxatdan o'tkaza olgan, shuning uchun bazadagi rollarga ishonib bo'lmaydi.
 * Buning o'rniga faqat serverda, `.env` ichida turadigan va qo'lda
 * generatsiya qilinadigan maxfiy token talab qilinadi.
 */
@Injectable()
export class MaintenanceGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const expected = process.env.MAINTENANCE_TOKEN;

    // Token sozlanmagan bo'lsa — endpoint butunlay yopiq (fail closed).
    if (!expected || expected.trim().length < 32) {
      throw new UnauthorizedException('Maintenance API is disabled');
    }

    const request = context.switchToHttp().getRequest();
    const header: string = request.headers?.authorization ?? '';
    const provided = header.startsWith('Bearer ') ? header.slice(7) : '';

    if (!provided) {
      throw new UnauthorizedException('Maintenance token required');
    }

    // Uzunlik farqi orqali ma'lumot sizib chiqmasligi uchun avval hash,
    // keyin doimiy vaqtda solishtirish.
    const a = createHash('sha256').update(provided).digest();
    const b = createHash('sha256').update(expected.trim()).digest();

    if (!timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Invalid maintenance token');
    }

    return true;
  }
}
