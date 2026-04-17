'use client';

import { useState } from 'react';
import { useForm } from '@tanstack/react-form';
import { useSearchParams } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { FormFieldWrapper } from '@/components/common/form/form-field';
import { FormSubmit } from '@/components/common/form/form-submit';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useRouter } from '@/i18n/navigation';
import { LoginSchema } from '@/schemas/auth.schema';
import { z } from 'zod';

function getSafeCallbackPath(raw: string | null): string {
  if (!raw) return '/dashboard';
  // Relative path — must start with / but not // (protocol-relative)
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
  // Full URL — only allow same origin, extract pathname
  try {
    const parsed = new URL(raw);
    if (parsed.origin === window.location.origin) {
      return parsed.pathname + parsed.search + parsed.hash;
    }
  } catch {
    // ignore malformed URLs
  }
  return '/dashboard';
}

const TotpSchema = z.object({ totpCode: z.string().min(6).max(10) });

// ── Step 1: email + password form ────────────────────────────────────────────

function LoginForm({
  onTwoFactorRequired,
  callbackUrl,
}: {
  onTwoFactorRequired: (twoFactorToken: string) => void;
  callbackUrl: string;
}) {
  const t = useTranslations('auth');
  const router = useRouter();

  const form = useForm({
    defaultValues: { email: '', password: '' },
    validators: { onSubmit: LoginSchema },
    onSubmit: async ({ value }) => {
      try {
        const result = await signIn('credentials', {
          email: value.email,
          password: value.password,
          redirect: false,
        });

        // 2FA required — récupérer le token depuis le cookie HTTPOnly (jamais exposé dans result.code)
        if (result?.code === '2fa_pending') {
          const res = await fetch('/api/auth/2fa-pending');
          if (!res.ok) {
            toast.error('Session 2FA expirée. Veuillez vous reconnecter.');
            return;
          }
          const { token } = (await res.json()) as { token: string };
          onTwoFactorRequired(token);
          return;
        }

        // Admin account without 2FA configured
        if (result?.code === 'admin_2fa_required') {
          toast.error(
            'Le 2FA est obligatoire pour les comptes admin. Configurez-le via les paramètres de votre compte.',
          );
          return;
        }

        if (result?.error) {
          toast.error(t('loginError'));
          return;
        }

        router.push(callbackUrl);
      } catch {
        toast.error(t('loginError'));
      }
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
      className="space-y-4"
    >
      <form.Field name="email">
        {(field) => (
          <FormFieldWrapper
            field={field}
            label={t('email')}
            type="email"
            placeholder="nom@exemple.com"
          />
        )}
      </form.Field>

      <form.Field name="password">
        {(field) => (
          <FormFieldWrapper
            field={field}
            label={t('password')}
            type="password"
            placeholder="••••••••"
          />
        )}
      </form.Field>

      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => (
          <FormSubmit isLoading={isSubmitting} className="w-full">
            {t('login')}
          </FormSubmit>
        )}
      </form.Subscribe>
    </form>
  );
}

// ── Step 2: TOTP code form ────────────────────────────────────────────────────

function TwoFactorForm({
  twoFactorToken,
  callbackUrl,
  onBack,
}: {
  twoFactorToken: string;
  callbackUrl: string;
  onBack: () => void;
}) {
  const router = useRouter();

  const form = useForm({
    defaultValues: { totpCode: '' },
    validators: { onSubmit: TotpSchema },
    onSubmit: async ({ value }) => {
      try {
        const result = await signIn('credentials', {
          twoFactorToken,
          totpCode: value.totpCode,
          redirect: false,
        });

        if (result?.error) {
          toast.error('Code invalide. Vérifiez votre application authenticator.');
          return;
        }

        router.push(callbackUrl);
      } catch {
        toast.error('Une erreur est survenue. Veuillez réessayer.');
      }
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
      className="space-y-4"
    >
      <form.Field name="totpCode">
        {(field) => (
          <FormFieldWrapper
            field={field}
            label="Code de vérification"
            type="text"
            placeholder="000000"
          />
        )}
      </form.Field>

      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => (
          <FormSubmit isLoading={isSubmitting} className="w-full">
            Vérifier
          </FormSubmit>
        )}
      </form.Subscribe>

      <button
        type="button"
        onClick={onBack}
        className="w-full text-sm text-muted-foreground hover:underline"
      >
        Retour à la connexion
      </button>
    </form>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function LoginPage() {
  const t = useTranslations('auth');
  const searchParams = useSearchParams();
  const callbackUrl = getSafeCallbackPath(searchParams.get('callbackUrl'));

  const [twoFactorToken, setTwoFactorToken] = useState<string | null>(null);

  const isTwoFactorStep = twoFactorToken !== null;

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="space-y-1 text-center">
        <div className="mb-4 flex justify-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold text-xl">
            N
          </div>
        </div>
        <CardTitle className="text-2xl">
          {isTwoFactorStep ? 'Vérification en deux étapes' : t('login')}
        </CardTitle>
        <CardDescription>
          {isTwoFactorStep
            ? 'Saisissez le code de votre application authenticator ou un code de secours.'
            : 'Entrez vos identifiants pour accéder à votre compte'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isTwoFactorStep ? (
          <TwoFactorForm
            twoFactorToken={twoFactorToken}
            callbackUrl={callbackUrl}
            onBack={() => setTwoFactorToken(null)}
          />
        ) : (
          <LoginForm
            onTwoFactorRequired={(token) => setTwoFactorToken(token)}
            callbackUrl={callbackUrl}
          />
        )}
      </CardContent>
    </Card>
  );
}
