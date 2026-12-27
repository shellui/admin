import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import i18n, { i18nInit } from '@/i18n';
import { BlockedParentNotice } from './BlockedParentNotice';

describe('BlockedParentNotice', () => {
  beforeAll(async () => {
    await i18nInit;
    await i18n.changeLanguage('en');
  });

  it('names the site that is not allowed', () => {
    const html = renderToStaticMarkup(<BlockedParentNotice origin="https://app.example.com" />);
    expect(html).toContain('https://app.example.com is not on the list');
    expect(html).not.toContain('browser tab');
  });

  it('says so when the site is unknown', () => {
    const html = renderToStaticMarkup(<BlockedParentNotice origin={null} />);
    expect(html).toContain('could not identify the site');
  });
});
