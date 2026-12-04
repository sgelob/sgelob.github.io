import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { parse } from 'yaml';
import { securityTxt } from '../src/lib/security-txt';
import { SITE } from '../src/lib/site';
import { exists, read } from './helpers/dist';

describe('security.txt (RFC 9116)', () => {
  const txt = securityTxt(new Date('2026-12-04T15:30:00Z'));

  test('names the site email as the contact, and the canonical URL', () => {
    expect(txt).toContain(`Contact: mailto:${SITE.email}\n`);
    expect(txt).toContain('Canonical: https://olegs.be/.well-known/security.txt\n');
    expect(txt).toContain('Preferred-Languages: en, it\n');
  });

  test('expires 364 days after the build day, so every deploy renews it within the year the RFC allows', () => {
    expect(txt).toContain('Expires: 2027-12-03T00:00:00.000Z\n');
  });

  test('the build serves it at /.well-known/security.txt with an Expires in the coming year', () => {
    expect(exists('dist/.well-known/security.txt')).toBe(true);
    const expires = new Date(read('dist/.well-known/security.txt').match(/^Expires: (.+)$/m)![1]!);
    const days = (expires.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(300);
    expect(days).toBeLessThan(365);
  });

  test('the Pages artifact keeps hidden folders, or /.well-known would not be deployed', () => {
    const workflow = parse(readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8'));
    const upload = Object.values(workflow.jobs as Record<string, { steps: { uses?: string; with?: Record<string, unknown> }[] }>)
      .flatMap((j) => j.steps)
      .find((s) => s.uses?.startsWith('actions/upload-pages-artifact'));
    expect(String(upload?.with?.['include-hidden-files'])).toBe('true');
  });
});
