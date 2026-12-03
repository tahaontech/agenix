/**
 * @agenix/authorization — CASL integration. Explicit permission checks. No reimplemented RBAC engine.
 * Official `@casl/ability`.
 */

import {
  AbilityBuilder,
  createMongoAbility,
  type MongoAbility,
  type RawRuleOf,
  type Subject,
  type AbilityTuple,
  type Abilities,
} from "@casl/ability";

export type Ability = MongoAbility;

export interface RoleDefinition {
  readonly name: string;
  readonly permissions: readonly {
    readonly action: string;
    readonly subject: string;
    readonly conditions?: Record<string, unknown>;
    readonly inverted?: boolean;
  }[];
}

export const PERMISSION_ACTIONS = ["create", "read", "update", "delete", "manage"] as const;

/** Build CASL ability from roles + permissions. Explicit. */
export function defineAbilitiesFor(
  roles: readonly RoleDefinition[],
  userRoles: readonly string[],
): Ability {
  const { can, cannot, build } = new AbilityBuilder<Ability>(createMongoAbility);
  const assigned = roles.filter((r) => userRoles.includes(r.name));
  for (const role of assigned) {
    for (const p of role.permissions) {
      const fn = p.inverted ? cannot : can;
      if (p.conditions) fn(p.action, p.subject, p.conditions);
      else fn(p.action, p.subject);
    }
  }
  return build();
}

/** Explicit permission check. */
export function checkPermission(ability: Ability, action: string, subject: Subject): boolean {
  return ability.can(action, subject);
}

/** Role check. */
export function hasRole(userRoles: readonly string[], role: string): boolean {
  return userRoles.includes(role);
}

/** Throw if not permitted. */
export class UnauthorizedError extends Error {
  readonly status = 403;
  constructor(action: string, subject: string) {
    super(`Unauthorized: ${action} on ${subject}`);
    this.name = "UnauthorizedError";
  }
}

export function assertCan(ability: Ability, action: string, subject: Subject): void {
  if (!ability.can(action, subject))
    throw new UnauthorizedError(
      action,
      typeof subject === "string"
        ? subject
        : ((subject as { constructor?: { name?: string } }).constructor?.name ?? "unknown"),
    );
}

export { createMongoAbility, AbilityBuilder };
export type { RawRuleOf, AbilityTuple, Abilities };
