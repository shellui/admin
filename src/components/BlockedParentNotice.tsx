import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/** Shown inside a frame whose parent is not on the allowlist. `origin` is null when unknown. */
export function BlockedParentNotice({ origin }: { origin: string | null }) {
  const { t } = useTranslation();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-2xl">
        <CardHeader>
          <CardTitle className="font-heading">{t('blockedParentTitle')}</CardTitle>
          <CardDescription className="break-words">
            {origin
              ? t('blockedParentDescription', { origin, interpolation: { escapeValue: false } })
              : t('blockedParentUnknown')}
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          <p>{t('blockedParentHelp')}</p>
        </CardContent>
      </Card>
    </div>
  );
}
