# Security Automation + Remediation (Milestone 8)

**No custom replacements for established scanners.** Integrate **Semgrep**, **OSV-Scanner**, **Trivy**, **pnpm audit**, **GitHub CodeQL** (where available), **OWASP ZAP**, **OWASP ASVS 5.0**, **axe-core**. Scanner failures are **never silently treated as successful**.

## Packages

- **`@agenix/security`**: normalized `SecurityFinding`, `Scanner`, `ScanResult`, severity classification, confidence, **dedup**, `buildReport`, `ScannerError`, `filterSecrets`, `VerificationStatus`.
- **`@agenix/security-scanners`**: adapters (`semgrepScanner`,`osvScanner`,`trivyScanner`,`pnpmAuditScanner`,`codeqlScanner`,`zapScanner`,`runAxeCore`,`parseSemgrep`,`parseOsv`,`parseTrivy`,`parsePnpmAudit`,`parseSarif`,`parseZapReport`,`parseAxeResults`,`runCli`). Official CLIs. **CLI unavailable/error → `ok:false`, not clean scan.** `axe-core`. No secret exposure (Trivy secrets evidence redacted; filterSecrets).
- **`@agenix/security-remediation`**: `RemediationEngine`, `RemediationMode`, `RemediationPlan`, `RemediationAudit`, `verifyFixed`. **audit-only · assisted · automatic-safe-fix** (approved ops only). Controlled source mods; post-fix verification; regression; audit report. `SecurityRemediationError`. Requires `@agenix/security-policy`.
- **`@agenix/security-policy`**: `SecurityPolicy`, `DEFAULT_POLICY`, `RemediationMode`, **`APPROVED_AUTO_FIX_OPERATIONS`**, **`NEVER_AUTO`**, `isApprovedAutoFix`,`isNeverAuto`,`evaluatePolicy`, **`OWASP_ASVS_5_0`**.

## Features

Dependency vulnerability · SAST · secret · container · infrastructure config · **API security** · **authentication + authorization checks** · **frontend security (axe-core)** · **finding normalization** · **severity** · **dedup** · **remediation suggestions** · **patch planning** · **controlled source modifications** · **post-fix verification** · **security reports** · **configurable security policies**.

## Normalized finding

`id` (unique stable) · `source` · `vulnerabilityId` · `severity` · `confidence` · `affectedFile` OR `affectedDependency` · `affectedVersion` · `fixedVersion` · `evidence` · `remediation` · `verificationStatus`. No secrets.

## Remediation

**Audit-only** · **Assisted** · **Automatic safe-fix** (approved ops only). For every remediation: **(1) record original state, (2) remediation plan, (3) apply patch, (4) run relevant tests, (5) run security scans again, (6) check regressions, (7) audit report.**
**Never automatically**: disable security controls · weaken authorization · expose secrets · destructive DB · major dependency upgrade w/o approval · modify production infra w/o approval (`NEVER_AUTO`, `assertSafe`). **Human approval** for unapproved ops. **Dry-run**.

## OWASP ASVS 5.0

Reference requirements (L1/L2/L3; chapters). Not a reimplementation.

## Verification

Intentionally vulnerable fixtures (`tests/fixtures/vuln-app`). Test: **SQL injection · XSS · CSRF · broken access control · IDOR · insecure file upload · hardcoded credentials · weak session · vulnerable dependencies · insecure HTTP headers** (normalization via Semgrep/Trivy/pnpm-audit/CodeQL/ZAP adapters); **detection · correct remediation · regression testing · reporting**; **scanner failure not silent success**; **secret filtering**; policy. `@agenix/security`/`@agenix/security-scanners`/`@agenix/security-remediation`. No `any`.

## False positives + human approval

`verificationStatus="false-positive"|"accepted-risk"|"needs-review"`; policy; human approval for anything not in `APPROVED_AUTO_FIX_OPERATIONS`, `NEVER_AUTO`, `mode!="automatic-safe-fix"`, `requiresApproval`. **False-positive handling + human approval documented.** Audit-only default.
