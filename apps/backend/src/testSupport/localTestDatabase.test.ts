import { afterEach, describe, expect, it, vi } from 'vitest';

const { localTestDatabaseUrl } = require('./localTestDatabase.cjs');

const NAME = 'GUARD_UNIT_TEST_DATABASE_URL';
const check = (url: string) => {
  vi.stubEnv(NAME, url);
  return localTestDatabaseUrl(NAME);
};

afterEach(() => vi.unstubAllEnvs());

describe('localTestDatabaseUrl', () => {
  it.each([
    ['a direct Supabase address', 'postgresql://u:s3cret@db.abcdefghijklmnop.supabase.co:5432/postgres'],
    ['a Supabase pooler address', 'postgresql://u:s3cret@aws-0-eu-west-1.pooler.supabase.com:6543/postgres'],
    ['any other host', 'postgresql://u:s3cret@db.example.org:5432/postgres'],
    ['a host that only starts like localhost', 'postgresql://u:s3cret@localhost.example.org:5432/postgres'],
    ['localhost as the user name', 'postgresql://localhost:s3cret@db.example.org:5432/postgres'],
    ['localhost with a host parameter', 'postgresql://u:s3cret@localhost:5432/postgres?host=evil.example.org'],
    ['a string that is no URL', 's3cret at localhost'],
  ])('refuses %s, and does not repeat it in the error', (_label, url) => {
    let error: any;
    try {
      check(url);
    } catch (e) {
      error = e;
    }
    expect(error?.message).toContain(NAME);
    expect(require('util').inspect(error)).not.toContain('s3cret');
  });

  it.each([
    'postgresql://postgres:postgres@127.0.0.1:5432/account',
    'postgresql://postgres:postgres@localhost:5433/scanaction_test',
    'postgresql://postgres@localhost:5432/postgres?schema=public',
  ])('allows %s', (url) => {
    expect(check(url)).toBe(url);
  });

  it('answers undefined when the variable is unset or empty', () => {
    expect(localTestDatabaseUrl(NAME)).toBeUndefined();
    expect(check('')).toBeUndefined();
  });
});
