export type AdminLocalizedString =
  | string
  | {
      en: string;
      fr: string;
      [key: string]: string;
    };

export interface AdminNavigationItem {
  label: AdminLocalizedString;
  path: string;
  url: string;
  requiresDevMode?: boolean;
}

export interface AdminNavigationGroup {
  title: AdminLocalizedString;
  items: AdminNavigationItem[];
}

export interface AdminShellUIConfig {
  layout: 'sidebar';
  navigation: (AdminNavigationItem | AdminNavigationGroup)[];
}

export const adminShellUiConfig: AdminShellUIConfig = {
  layout: 'sidebar',
  navigation: [
    {
      label: { en: 'Dashboard', fr: 'Tableau de bord' },
      path: '',
      url: '#/',
    },
    {
      title: { en: 'Identity', fr: 'Identité' },
      items: [
        { label: { en: 'Company', fr: 'Entreprise' }, path: 'company', url: '#/company' },
        { label: { en: 'Users', fr: 'Utilisateurs' }, path: 'users', url: '#/users' },
        { label: { en: 'Groups', fr: 'Groupes' }, path: 'groups', url: '#/groups' },
        {
          label: { en: 'Log events', fr: 'Journal des événements' },
          path: 'events',
          url: '#/events',
        },
        { label: { en: 'OAuth apps', fr: 'Apps OAuth' }, path: 'oauth', url: '#/oauth' },
        { label: { en: 'SCIM', fr: 'SCIM' }, path: 'scim', url: '#/scim' },
        {
          label: { en: 'Email and webhooks', fr: 'E-mail et webhooks' },
          path: 'identity/webhooks',
          url: '#/identity/webhooks',
        },
        {
          label: { en: 'Access tokens', fr: 'Jetons d’accès' },
          path: 'personal-access-tokens',
          url: '#/personal-access-tokens',
        },
        {
          label: { en: 'Statistics', fr: 'Statistiques' },
          path: 'identity/statistics',
          url: '#/identity/statistics',
        },
        {
          label: { en: 'Swagger', fr: 'Swagger' },
          path: 'swagger',
          url: '#/swagger',
          requiresDevMode: true,
        },
        {
          label: { en: 'ReDoc', fr: 'ReDoc' },
          path: 'redoc',
          url: '#/redoc',
          requiresDevMode: true,
        },
      ],
    },
    {
      title: { en: 'Dashboard events', fr: 'Événements du tableau de bord' },
      items: [
        {
          label: { en: 'Dashboard emails', fr: 'E-mails du tableau de bord' },
          path: 'saas/webhooks',
          url: '#/saas/webhooks',
        },
      ],
    },
    {
      title: { en: 'Email', fr: 'E-mail' },
      items: [
        {
          label: { en: 'Templates', fr: 'Modèles' },
          path: 'email/templates',
          url: '#/email/templates',
        },
        {
          label: { en: 'Broadcasts', fr: 'Diffusions' },
          path: 'email/broadcasts',
          url: '#/email/broadcasts',
        },
        {
          label: { en: 'Newsletters', fr: 'Newsletters' },
          path: 'email/newsletters',
          url: '#/email/newsletters',
        },
        {
          label: { en: 'Email and webhooks', fr: 'E-mail et webhooks' },
          path: 'email/webhooks',
          url: '#/email/webhooks',
        },
        {
          label: { en: 'Provider', fr: 'Fournisseur' },
          path: 'email/provider',
          url: '#/email/provider',
        },
        {
          label: { en: 'Allowed link hosts', fr: 'Hôtes autorisés' },
          path: 'email/link-hosts',
          url: '#/email/link-hosts',
        },
        {
          label: { en: 'Statistics', fr: 'Statistiques' },
          path: 'email/statistics',
          url: '#/email/statistics',
        },
      ],
    },
  ],
};
