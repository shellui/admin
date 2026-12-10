import { useMemo } from 'react';
import { getAuthBackendBaseUrl } from '@/lib/backendUrl';
import { useShelluiAuthBackendBaseUrl } from '@/hooks/useShelluiAuthBackendBaseUrl';
import { useShelluiHosting } from '@/hooks/useShelluiHosting';
import { useShelluiStorage } from '@/hooks/useShelluiStorage';
import { useShelluiEmail } from '@/hooks/useShelluiEmail';
import {
  listConfiguredWebhookServices,
  resolveWebhookServiceBaseUrl,
  type WebhookServiceDefinition,
  type RuleServiceKey,
} from '@/lib/webhookServices';

export function useWebhookServices(): {
  services: WebhookServiceDefinition[];
  getBaseUrl: (key: RuleServiceKey) => string | null;
} {
  const identityBaseUrl = useShelluiAuthBackendBaseUrl();
  const hosting = useShelluiHosting();
  const storage = useShelluiStorage();
  const email = useShelluiEmail();

  const options = useMemo(
    () => ({
      identityBaseUrl: identityBaseUrl ?? getAuthBackendBaseUrl(),
      hosting,
      storage,
      email,
    }),
    [email, hosting, identityBaseUrl, storage],
  );

  const services = useMemo(() => listConfiguredWebhookServices(options), [options]);

  const getBaseUrl = useMemo(
    () => (key: RuleServiceKey) => resolveWebhookServiceBaseUrl(key, options),
    [options],
  );

  return { services, getBaseUrl };
}
