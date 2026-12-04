import type { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/auth-crypto.ts';
import { findUserByUid, getOrCreateGoogleUser } from '../db/repository.ts';
import type { UserProfile } from '../shared/types.ts';

export interface AuthRequest extends Request {
  dbUser?: UserProfile;
}

async function resolveBearerUser(authHeader?: string): Promise<UserProfile | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  // 1. Check GateArena signed session token (for student email/password accounts)
  if (token.startsWith('ga.')) {
    const payload = verifySessionToken(token);
    if (!payload) return null;
    return await findUserByUid(payload.uid);
  }

  // 2. Verify Firebase Auth ID token (Google Sign-In)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.uid || !decoded.email) return null;
    return await getOrCreateGoogleUser(decoded.uid, decoded.email, decoded.name);
  } catch (err) {
    console.error('Firebase token verification failed:', err);
    return null;
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const user = await resolveBearerUser(req.headers.authorization);
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized: Please sign in to continue.' });
    }
    req.dbUser = user;
    next();
  } catch (err) {
    console.error('Auth middleware error:', err);
    return res.status(401).json({ error: 'Unauthorized: Authentication verification failed.' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
) => {
  try {
    const user = await resolveBearerUser(req.headers.authorization);
    if (user) {
      req.dbUser = user;
    }
  } catch {
    // Ignore optional auth failures
  }
  next();
};
