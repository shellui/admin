import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearAppStorage,
  deleteAppStorageBucket,
  encodeAppStorageId,
  fetchAppStorageUsage,
  parseAppStorageByApp,
} from '@/lib/appStorageApi';

describe('encodeAppStorageId', () => {
  it('keeps a slash between publisher and slug', () => {
    expect(encodeAppStorageId('acme/notes')).toBe('acme/notes');
  });
});

describe('parseAppStorageByApp', () => {
  it('returns an empty list when by_app is missing', () => {
    expect(parseAppStorageByApp(undefined)).toEqual([]);
    expect(parseAppStorageByApp(null)).toEqual([]);
  });

  it('keeps rows that have an app_id', () => {
    expect(
      parseAppStorageByApp([
        {
          app_id: 'notes',
          app_name: 'Notes',
          company_bytes: 10,
          user_bytes: 4,
          total_bytes: 14,
          object_count: 2,
        },
        { app_name: 'skip' },
      ]),
    ).toEqual([
      {
        app_id: 'notes',
        app_name: 'Notes',
        company_bytes: 10,
        user_bytes: 4,
        total_bytes: 14,
        object_count: 2,
      },
    ]);
  });
});

describe('app storage HTTP helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads usage for one app', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      expect(String(url)).toBe('https://storage.example.com/storage/v1/apps/notes/usage');
      return new Response(
        JSON.stringify({ user_bytes: 4, company_bytes: 10, total_bytes: 14, limit_bytes: 100 }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    await expect(
      fetchAppStorageUsage('https://storage.example.com/', 'token', 'notes'),
    ).resolves.toEqual({
      user_bytes: 4,
      company_bytes: 10,
      total_bytes: 14,
      limit_bytes: 100,
    });
  });

  it('posts the clear scope', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.method).toBe('POST');
      expect(init?.body).toBe(JSON.stringify({ scope: 'company' }));
      return new Response(JSON.stringify({ deleted: 3, scope: 'company' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    await expect(
      clearAppStorage('https://storage.example.com', 'token', 'notes', 'company'),
    ).resolves.toEqual({ deleted: 3, scope: 'company' });
  });

  it('treats a missing bucket as already clean', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: 'not_found' }), { status: 404 })),
    );
    await expect(
      deleteAppStorageBucket('https://storage.example.com', 'token', 'notes'),
    ).resolves.toEqual({ deleted: 0, missing: true });
  });

  it('throws when bucket deletion fails for another reason', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ error: 'forbidden', message: 'Company owner or staff required.' }),
            {
              status: 403,
              headers: { 'Content-Type': 'application/json' },
            },
          ),
      ),
    );
    await expect(
      deleteAppStorageBucket('https://storage.example.com', 'token', 'notes'),
    ).rejects.toMatchObject({ status: 403, code: 'forbidden' });
  });
});
