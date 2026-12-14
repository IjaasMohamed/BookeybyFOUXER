# WO-06B · Role governance and access controls

The [business-role slice](V2-WO-06B-1.md) was [accepted on PR #35](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/35#issuecomment-7655330574). The [platform-role slice](V2-WO-06B-2.md) was [accepted on PR #36](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/36#issuecomment-7657060935). The [third slice](V2-WO-06B-3.md) was [accepted on PR #37](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/37#issuecomment-7658417145). [Optional MFA and the final seven-role reconciliation](V2-WO-06B-4.md) were accepted at `21cbe39` and merged as `50a27b8`. [Independent review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/39#issuecomment-7667670237) · [Main checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49078207338) The matrix is the full scope of slice B of [WO06](V2-WO-06.md). The supported singleton administrator bootstrap remains authoritative.

## Operation matrix to implement and verify

| Operation | Business Owner | Manager | Scheduling Staff | Restricted Staff | FOUXER Super Admin | Finance | Support |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Read own assigned calendar | All own venues | Assigned venues | Assigned venues | Assigned venues, limited fields | Audited read-only view-as | No | Assigned support case only |
| Create/move/cancel/check-in/complete | Own venues | Assigned venues | Assigned venues | No | No via view-as | No | No |
| Read supplied booking contact | Own venues | Assigned venues for operations | Assigned venues for operations | No | Audited necessary support access | No by default | Assigned case and minimum required fields |
| Change venue/profile/prices/add-ons | Yes | Assigned operational configuration | Hours/maintenance only | No | Listing moderation only | No | No |
| Record booking cash/refund | Yes | No by default | No | No | No via view-as | No | No |
| Read business subscription invoices | Yes | No by default | No | No | Yes | Yes | Status summary only |
| Issue/settle/reverse subscription invoice | No | No | No | No | Yes | Yes | No |
| Issue/reissue business credentials | No | No | No | No | Yes | No | No |
| Invite/change business roles | Yes, cannot create another owner | No | No | No | Audited recovery only | No | No |
| Suspend/revoke/reinstate business | No | No | No | No | Yes, reason required | No | No |
| Change platform roles/League/flags | No | No | No | No | Yes | No | No |

Manager is an operational delegation, not implicit ownership or financial authority. If the Owner later requests broader authority, represent it as an explicit configurable permission and test it rather than making a hidden role shortcut. The same denial must hold at HTTP, SQL RPC and direct table boundaries.

## Ordered requirements

1. Implement versioned business Owner/Manager/Staff assignments and FOUXER Super Admin/Finance/Support using server-authoritative claims plus current database authorization. Prevent self-promotion, cross-tenant role grants, removal of the last active Owner/admin and stale-session privilege retention. Audit actor, target, reason and request correlation without credentials.
2. Business staff management through the existing portal: assigned venues, scheduling permission, safe disable/re-enable and truthful credential/invitation status. FOUXER issues the original tenant access; do not invent a public business signup path. Invitation expiry/retry and credential rotation reuse the existing lifecycle.
3. Finance works on accepted subscription entry points. Support works an assigned support queue with minimum necessary information; never expose one-time credentials, private registration files, payment mutation or blanket customer export. Preserve approved contacts in Help and lock screens.
4. Logged read-only view-as uses the real admin identity and explicit target. Show a persistent banner and scope. Server/database deny every mutation, not merely hide buttons. No impersonated business JWT, cookie or signed action capability. End view-as returns to the original admin context.
5. Listing/review moderation, scoped audit/export, feature flags and announcements interfaces with draft/publish provenance and reason. Do not expose arbitrary SQL or unbounded audit downloads. Review/League/CMS modules may supply the later data, but the governance permissions and entry points must be reusable.
6. Optional Supabase MFA using verified current official APIs. Enrollment is user-initiated and secrets/recovery codes stay out of logs/screenshots. Existing users are not silently enrolled. Require the configured assurance level at every protected operation and test revoked, expired and insufficient-assurance sessions. Hosted enrollment/challenge remains unverified until actually run.

## Acceptance and evidence

- Publish the final matrix with every operation mapped to code and real PostgreSQL allow/deny tests, including direct attempts and current/old-session behavior.
- Two tenants with overlapping role names and different venue assignments; role changes and support reassignment must affect subsequent requests without trusting stale client state. Race privileged mutations with disabling a role.
- Keep an authorized owner's calendar open through suspension and reinstatement. Verify that the open workspace shows the appropriate access state, stops repeated denied polling, and restores only currently allowed data. PR #32 proved denial and recovery after reopening the original session. Its earlier run observed errors from polling in an already-open tab. [Settlement report](https://github.com/IjaasMohamed/BookeybyFOUXER/blob/1989675de7204cb721f441b37e8f69b6ae896d49/ops/reports/V2-WO-06A-3.report.md)
- Repeated staff/invitation and audit operations are idempotent; changing payload for a request key conflicts. Disabled staff cannot retain private channels or signed upload authority.
- HTTP/browser role-by-role journeys: Manager daily operation, restricted staff denial, Finance invoice without credential access, Support assigned case without money/status mutation, view-as persistent banner and server-side mutation denial.
- MFA mocked service tests clearly labelled; actual hosted adapter verification recorded separately. No authentication bypass to satisfy tests.
- 360px/desktop both themes, keyboard/focus, axe/reduced motion and exact captures in `ops/evidence/S-05-governance/` <=2,000,000 bytes.
- Final-head green CI, report `ops/reports/V2-WO-06B.report.md`, updated progress/architecture/trace. WO06 is complete only after A and B accepted.
