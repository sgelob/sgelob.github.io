import { SITE } from './site';

/** RFC 9116 wants Expires less than a year ahead: counted from the build day, so every deploy renews it. */
const DAYS_VALID = 364;

/** The site's security.txt: where to report a security problem, in the format of RFC 9116. */
export function securityTxt(built: Date): string {
  const day = Date.UTC(built.getUTCFullYear(), built.getUTCMonth(), built.getUTCDate());
  const expires = new Date(day + DAYS_VALID * 86_400_000).toISOString();
  return [
    `Contact: mailto:${SITE.email}`,
    `Expires: ${expires}`,
    'Preferred-Languages: en, it',
    `Canonical: ${SITE.url}/.well-known/security.txt`,
    '',
  ].join('\n');
}
