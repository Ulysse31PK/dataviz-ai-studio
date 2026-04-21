import { passwordSchema } from '@common/schemas/password.schema';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

// NOTE INTENTIONNELLE — L-01 :
// Le loginSchema valide uniquement la longueur du mot de passe (min 8, max 256) et non
// sa complexité (majuscules, chiffres, caractères spéciaux). C'est volontaire :
//   1. La complexité n'est imposée qu'à l'inscription (registerSchema → passwordSchema).
//   2. Si un utilisateur a changé son mot de passe via un autre canal (import, migration),
//      imposer la complexité au login bloquerait son accès de façon invisible.
//   3. La protection contre le brute-force est assurée par le lockout progressif
//      (loginMaxAttempts + lockedUntil) et le throttling IP (@Throttle 5/15 min).
export const loginSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
  password: z.string().min(8).max(256),
});

export class LoginDto extends createZodDto(loginSchema) {}

export const registerSchema = z.object({
  email: z.string().email(),
  password: passwordSchema,
  name: z.string().min(1).max(100),
  tenantId: z.string().uuid(),
});

export class RegisterDto extends createZodDto(registerSchema) {}

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1),
});

export class RefreshTokenDto extends createZodDto(refreshTokenSchema) {}

export const tokenResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
});

export type TokenResponse = z.infer<typeof tokenResponseSchema>;

/** Retourné par POST /auth/register — réponse non-discriminante pour éviter l'énumération d'emails */
export type RegisterResponse = { message: string };

/** Retourné quand le compte a le 2FA activé — l'utilisateur doit valider son TOTP */
export type LoginResponse =
  | (TokenResponse & { requiresTwoFactor?: false })
  | { requiresTwoFactor: true; twoFactorToken: string };

export const meResponseSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string(),
  avatar: z.string().nullable(),
  roles: z.array(z.string()),
  twoFactorEnabled: z.boolean(),
});

export type MeResponse = z.infer<typeof meResponseSchema>;

// ─── Password Reset DTOs ──────────────────────────────────────────────────────

export const forgotPasswordSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
});
export class ForgotPasswordDto extends createZodDto(forgotPasswordSchema) {}

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password: passwordSchema,
});
export class ResetPasswordDto extends createZodDto(resetPasswordSchema) {}

// ─── 2FA DTOs ─────────────────────────────────────────────────────────────────

export const twoFactorEnableSchema = z.object({
  totpCode: z.string().length(6).regex(/^\d+$/, 'TOTP code must be 6 digits'),
});
export class TwoFactorEnableDto extends createZodDto(twoFactorEnableSchema) {}

export const twoFactorAuthenticateSchema = z.object({
  twoFactorToken: z.string().min(1),
  code: z.string().min(6).max(10), // TOTP (6 chiffres) ou backup code
});
export class TwoFactorAuthenticateDto extends createZodDto(twoFactorAuthenticateSchema) {}
