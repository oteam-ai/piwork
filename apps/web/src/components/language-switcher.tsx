'use client';

import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';

export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, setLocale, t } = useI18n();
  const next = locale === 'zh' ? 'en' : 'zh';

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => setLocale(next)}
      title={t('language.label')}
      className={cn('rounded-full', className)}
    >
      {locale === 'zh' ? t('language.en') : t('language.zh')}
    </Button>
  );
}
