// src/utils/jwt.ts
import jwt, { JwtPayload, SignOptions } from "jsonwebtoken";
import { IUserDocument } from "../models/User";

// Narrow payload we actually sign
type JwtUserPayload = { id: string };

// Read & normalize expiry from env
function getExpiry(): SignOptions["expiresIn"] {
  const raw = process.env.JWT_EXPIRE || "7d";
  // allow both "7d" or "604800" kinds of values
  const n = Number(raw);
  return Number.isFinite(n) ? (n as unknown as SignOptions["expiresIn"]) : (raw as SignOptions["expiresIn"]);
}

export function signToken(
  user: Pick<IUserDocument, "_id">,
  options?: Partial<SignOptions>
): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET not configured");

  const expiresIn = (options?.expiresIn ?? getExpiry()) as SignOptions["expiresIn"];

  // NOTE: keep payload minimal
  const payload: JwtUserPayload = { id: String(user._id) };

  return jwt.sign(payload, secret, { expiresIn });
}

export function verifyToken(token: string): (JwtPayload & JwtUserPayload) | null {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET not configured");
  try {
    // jwt.verify returns string | JwtPayload; we assert payload shape
    const decoded = jwt.verify(token, secret) as JwtPayload & Partial<JwtUserPayload>;
    if (!decoded || !decoded.id) return null;
    return decoded as JwtPayload & JwtUserPayload;
  } catch {
    return null;
  }
}

export function decodeToken(token: string): null | (JwtPayload & Partial<JwtUserPayload>) {
  const d = jwt.decode(token) as JwtPayload & Partial<JwtUserPayload> | null;
  return d ?? null;
}
