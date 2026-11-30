import { SetMetadata } from "@nestjs/common";
import type { Role } from "@challenge/shared";

export const ROLES_KEY = "roles";

/** Restricts a route to the listed roles. `admin` also passes wherever `enrollment` is listed. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
