# @agenix/security-remediation

## 1.0.0

### Major Changes

- Release 1.0.0.

### Minor Changes

- 4c9677e: Milestone 8: Security Automation + Remediation. Analyze, normalized findings, controlled remediation, verify. **No custom replacements for established scanners.** Scanner failures NOT silently successful. No `any`. No secret exposure. M1–M7 preserved.

  Integrations: **Semgrep**, **OSV-Scanner**, **Trivy**, **pnpm audit**, **GitHub CodeQL** (where available), **OWASP ZAP**, **OWASP ASVS 5.0**, **axe-core** (official CLIs/packages; not reimplemented).

  @agenix/security: `SecurityFinding` (id, source, vulnerabilityId, severity, confidence, affectedFile|affectedDependency, affectedVersion, fixedVersion, evidence, remediation, verificationStatus); `Scanner`,`ScanResult`,`ScannerError`,`ScannerSource`,`SecuritySeverity`,`SecurityConfidence`,`VerificationStatus`; `classifySeverity`,`severityRank`,`findingId`,`dedupeFindings`,`buildReport`,`SecurityReport`; `filterSecrets`. Dependency vuln, SAST, secret, container, infra, API, authn/authz, frontend, normalization, severity, dedup, remediation, reports.
  @agenix/security-scanners: `semgrepScanner`,`osvScanner`,`trivyScanner`,`pnpmAuditScanner`,`codeqlScanner`,`zapScanner`,`runAxeCore`,`parse*`,`runCli`. **`ok:false` on scanner failure; never silent success.**
  @agenix/security-remediation: `RemediationEngine`, modes **audit-only/assisted/automatic-safe-fix**, `RemediationPlan`, `RemediationAudit`, `verifyFixed`. Full pipeline original→plan→patch→tests→rescan→regressions→audit. `SecurityRemediationError`.
  @agenix/security-policy: `SecurityPolicy`,`DEFAULT_POLICY`,**`OWASP_ASVS_5_0`**, `APPROVED_AUTO_FIX_OPERATIONS`, **`NEVER_AUTO`**, `isApprovedAutoFix`,`isNeverAuto`,`evaluatePolicy`.

  NEVER auto: disable security · weaken authz · expose secrets · destructive DB · major upgrade w/o approval · prod infra w/o approval. Human approval. **False-positive handling + human approval documented.**

  Verification: intentionally vulnerable fixtures; **SQL injection · XSS · CSRF · broken access control · IDOR · insecure upload · hardcoded credentials · weak session · vulnerable deps · insecure headers**; detection/remediation/regression/reporting; scanner failure not silent; secret filtering. `docs/security-automation.md`. No `any`.

### Patch Changes

- Updated dependencies [4c9677e]
- Updated dependencies [4c9677e]
- Updated dependencies
  - @agenix/agent-core@1.0.0
  - @agenix/security@1.0.0
  - @agenix/security-policy@1.0.0
