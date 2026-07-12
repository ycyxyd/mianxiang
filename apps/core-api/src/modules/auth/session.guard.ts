import { CanActivate, ExecutionContext, Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";
import { JwtService } from "./jwt.service.js";

export interface AuthenticatedRequest extends Request {
  userId: string;
  /** Set when the session belongs to a registered (phone-verified) account. */
  registered: boolean;
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(@Inject(JwtService) private readonly jwtService: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      throw new UnauthorizedException("Missing Bearer session token");
    }
    const claims = this.jwtService.verify(header.slice("Bearer ".length));
    request.userId = claims.userId;
    request.registered = claims.registered === true;
    return true;
  }
}
