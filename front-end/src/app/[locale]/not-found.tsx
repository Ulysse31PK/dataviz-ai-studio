import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';

export default function NotFound() {
  const t = useTranslations('errors');

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-4">
      <h1 className="text-4xl font-bold">404</h1>
      <h2 className="text-xl font-semibold">{t('notFound')}</h2>
      <p className="text-muted-foreground">{t('notFoundDescription')}</p>
      <Link
        href="/dashboard"
        className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground"
      >
        {t('backToHome')}
      </Link>
    </div>
  );
}
