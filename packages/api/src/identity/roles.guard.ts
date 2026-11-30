import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Role, User } from "@challenge/shared";
import { ROLES_KEY } from "./roles.decorator.ts";
import { authSecret, verifyToken } from "./token.ts";
import { UsersRepository } from "./users.repository.ts";

/** The part of the HTTP request the guard reads and writes. */
export interface AuthenticatedRequest {
  headers: { authorization?: string };
  user: User;
}

/** Identifies the caller from the bearer token, attaches the user, and enforces `@Roles`. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly users: UsersRepository,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization ?? "";
    const userId = header.startsWith("Bearer ")
      ? verifyToken(header.slice("Bearer ".length), authSecret(), Date.now())
      : null;
    const user = userId === null ? null : await this.users.find(userId);
    if (user === null) throw new UnauthorizedException();
    request.user = user;
    const allowed = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (allowed !== undefined && !permits(allowed, user.role)) throw new ForbiddenException();
    return true;
  }
}

/** A role passes when listed, and `admin` also passes wherever `enrollment` is listed. */
function permits(allowed: Role[], role: Role): boolean {
  return allowed.includes(role) || (role === "admin" && allowed.includes("enrollment"));
}
