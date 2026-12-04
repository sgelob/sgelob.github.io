import { securityTxt } from '../../lib/security-txt';

export const GET = (): Response => new Response(securityTxt(new Date()), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
