import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const sessionLifetimeMs = 8 * 60 * 60 * 1000;
const sessions = new Map();

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = await scrypt(password, salt, 64);
  return { passwordSalt: salt, passwordHash: hash.toString('hex') };
}

export async function verifyPassword(password, passwordSalt, passwordHash) {
  if (typeof password !== 'string' || !/^[a-f0-9]{32}$/i.test(passwordSalt || '') || !/^[a-f0-9]{128}$/i.test(passwordHash || '')) {
    return false;
  }
  const storedHash = Buffer.from(passwordHash, 'hex');
  const candidateHash = await scrypt(password, passwordSalt, storedHash.length);
  return storedHash.length === candidateHash.length && timingSafeEqual(storedHash, candidateHash);
}

export function createSession(userId) {
  const now = Date.now();
  for (const [token, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(token);
  }

  const token = randomBytes(32).toString('base64url');
  sessions.set(token, { userId, expiresAt: now + sessionLifetimeMs });
  return token;
}

export function getSession(token) {
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    sessions.delete(token);
    return null;
  }
  return session;
}

export function deleteSession(token) {
  if (token) sessions.delete(token);
}

export function deleteSessionsForUser(userId) {
  for (const [token, session] of sessions) {
    if (session.userId === userId) sessions.delete(token);
  }
}

export const sessionLifetimeSeconds = sessionLifetimeMs / 1000;
