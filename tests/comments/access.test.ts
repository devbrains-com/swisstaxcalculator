import { describe, expect, it } from 'vitest';
import { accessKind, isLoopback, sessionValue } from '../../server/lib/admin';

describe('admin access', () => {
  const token = 'unit-test-fixture';
  it('requires a configured credential outside local development', () => {
    expect(accessKind({ localDev: false })).toBeNull();
    expect(accessKind({ localDev: true })).toBe('local');
    expect(accessKind({ token, localDev: true })).toBeNull();
    expect(isLoopback('localhost', '::1')).toBe(true);
    expect(isLoopback('localhost', '192.0.2.2')).toBe(false);
    expect(isLoopback('outside.example', '127.0.0.1')).toBe(false);
  });
  it('distinguishes session and agent credentials and invalidates both on rotation', () => {
    const cookie = sessionValue(token);
    const authorization = 'Bearer ' + token;
    expect(accessKind({ token, cookie, localDev: false })).toBe('cookie');
    expect(accessKind({ token, authorization, localDev: false })).toBe('bearer');
    expect(accessKind({ token, cookie: token, localDev: false })).toBeNull();
    expect(accessKind({ token, authorization: 'Bearer ' + cookie, localDev: false })).toBeNull();
    expect(accessKind({ token: 'rotated', cookie, authorization, localDev: false })).toBeNull();
  });
});
