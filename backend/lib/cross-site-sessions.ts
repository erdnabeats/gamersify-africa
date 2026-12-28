import type { NextFunction, Request, Response } from 'express';

/*
 * Browsers block cookies between two unrelated sites, such as github.io and
 * supabase.co. For the sites in WEB_ORIGINS, the session cookies travel in
 * these headers instead and the page keeps them. The rest of the API still
 * reads and sets ordinary cookies.
 */
export const SESSION_HEADER = 'X-Gamersify-Session';
export const SESSION_UPDATE_HEADER = 'X-Gamersify-Session-Update';

export function crossSiteSessions(origins: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!origins.includes(String(req.headers.origin || ''))) return next();

    const sent = req.headers[SESSION_HEADER.toLowerCase()];
    if (typeof sent === 'string') req.headers.cookie = sent;

    // An empty value tells the page to forget that session.
    const updates = new URLSearchParams();
    const tellPage = (name: string, value: string) => {
      updates.set(name, value);
      res.setHeader(SESSION_UPDATE_HEADER, updates.toString());
      return res;
    };
    res.cookie = ((name: string, value: unknown) => tellPage(name, String(value))) as Response['cookie'];
    res.clearCookie = ((name: string) => tellPage(name, '')) as Response['clearCookie'];
    next();
  };
}
