import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { NextFunction, Request, Response } from 'express';
import type { AuthenticatedUser, UserRole } from './types';

export const SESSION_COOKIE_NAME = 'elp360_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 horas

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (process.env.APP_ENV === 'production') {
    throw new Error('SESSION_SECRET es obligatorio en entorno production (mínimo 16 caracteres).');
  }
  return 'el-panol-360-local-dev-secret-change-in-prod';
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

interface SessionPayload {
  uid: string;
  exp: number;
}

export function createSessionToken(userId: string): string {
  const payload: SessionPayload = {
    uid: userId,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.uid || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookie(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return undefined;
}

export function extractTokenFromRequest(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return parseCookie(req.headers.cookie, SESSION_COOKIE_NAME);
}

export function setSessionCookie(res: Response, token: string): void {
  const isSecure = process.env.APP_ENV === 'production' && process.env.COOKIE_SECURE !== 'false';
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isSecure) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res: Response): void {
  const isSecure = process.env.APP_ENV === 'production' && process.env.COOKIE_SECURE !== 'false';
  const parts = [`${SESSION_COOKIE_NAME}=`, 'HttpOnly', 'SameSite=Lax', 'Path=/', 'Max-Age=0'];
  if (isSecure) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export interface RequestWithAuth extends Request {
  authUser?: AuthenticatedUser;
}

export function createAuthMiddleware(db: DatabaseSync) {
  const findUserStmt = db.prepare(
    'SELECT id, email, full_name, role, client_id, is_active FROM users WHERE id = ?'
  );

  return function requireAuth(req: RequestWithAuth, res: Response, next: NextFunction): void {
    const token = extractTokenFromRequest(req);
    const payload = verifySessionToken(token);
    if (!payload) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Sesión no válida o expirada. Inicia sesión.' },
      });
      return;
    }

    const row = findUserStmt.get(payload.uid) as
      | {
          id: string;
          email: string;
          full_name: string;
          role: UserRole;
          client_id: string | null;
          is_active: number;
        }
      | undefined;

    if (!row || row.is_active !== 1) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Cuenta inactiva o inexistente.' },
      });
      return;
    }

    req.authUser = {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
      clientId: row.client_id,
    };
    next();
  };
}

export function requireRoles(...allowed: UserRole[]) {
  return function checkRoles(req: RequestWithAuth, res: Response, next: NextFunction): void {
    if (!req.authUser) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Autenticación requerida.' },
      });
      return;
    }
    if (!allowed.includes(req.authUser.role)) {
      res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: `Tu rol (${req.authUser.role}) no tiene permiso para ejecutar esta operación.`,
        },
      });
      return;
    }
    next();
  };
}
