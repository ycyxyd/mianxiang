import { Injectable, UnauthorizedException } from "@nestjs/common";
import jwt from "jsonwebtoken";
import { requireProviderConfig } from "@mianxiang/config";

export interface SessionClaims {
  userId: string;
  /** true once the user completed phone-OTP registration (or WeChat login) —
   *  premium features on app surfaces are gated on this. Guest sessions omit it. */
  registered?: boolean;
}

const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30;

@Injectable()
export class JwtService {
  sign(claims: SessionClaims): string {
    const { JWT_SECRET } = requireProviderConfig("core", process.env);
    return jwt.sign(claims, JWT_SECRET, { expiresIn: TOKEN_TTL_SECONDS });
  }

  verify(token: string): SessionClaims {
    const { JWT_SECRET } = requireProviderConfig("core", process.env);
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      if (typeof payload === "string" || typeof payload.userId !== "string") {
        throw new UnauthorizedException("Malformed session token");
      }
      return { userId: payload.userId, ...(payload.registered === true ? { registered: true } : {}) };
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      throw new UnauthorizedException("Invalid or expired session token");
    }
  }
}
