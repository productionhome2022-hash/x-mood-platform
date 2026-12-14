# X-MOOD PLATFORM — Legal Contract Access and Lifecycle Governance

**Status:** Current subordinate operating guide.
**Governing constitution:** `XMOOD-SUPREME-GOVERNANCE-20261210-82ARTICLES-FINAL`.
**Company identity:** Production Home Company.
**Product identity:** X-MOOD PLATFORM.

## 1. Scope and governing rule
This guide governs repository and Contract Center documentation for contracts, agreements, templates, signed copies, amendments and delivery evidence. It implements Article 59 and does not create additional legal powers or alter the terms of any executed agreement.

## 2. Authority and access
1. Super Owner has full access to the Contract Center and exclusive authority to create, approve, edit, amend, or delete contract content and countersign for the Company, subject to law and the executed agreement.
2. Article 59 permits exactly four Super Owner-approved legal-supervisor assignments to view full contract content, download completed contracts and send them to the relevant member. These assignments are not a fourth formal platform role. Each assignee must retain a formal `Admin` or `Media Admin` identity and receive a specific, least-privilege server-side grant from Super Owner.
3. Legal supervisors may not edit, amend, delete, approve commercial terms or countersign for the Company.
4. Other users may view blank templates only, according to server-enforced permissions.
5. UI visibility is not authorization. Every read, download, send, edit, amendment and deletion decision must be enforced server-side and audited.

## 2A. Current implementation status — 11 December 2026
- Current contract callables enforce Super Owner access for draft creation, lifecycle transitions, Company signature and owner listing. Counterparty signing/listing is bound to the exact authenticated UID and verified email; direct client Firestore access to contract records is denied.
- No delegated legal-supervisor callable is currently wired. The repository does not yet expose a canonical server-side formal-role source proving that the target assignee already holds `Admin` or `Media Admin`.
- A secure completed-contract download path and verified platform-mailbox delivery path are not established. Delegated view/download/send therefore remain `BLOCKED`, not operational permissions.
- Do not expose or activate these actions in the UI until the server-side role mapping, exact resource scope, immutable audit, secure download and verified delivery are implemented and pass the full safe emulator regression. A repository policy statement or UI control is not authorization.

## 3. Drafting and identity
- Use `X-MOOD PLATFORM` exactly as the product name, in English only.
- Identify `Production Home Company` separately where it is the actual legal contracting party.
- Use the complete original platform logo for product identity and the verified company logo for corporate/legal identity. Do not substitute either mark for the other.
- Do not use the separate symbol asset as an alternate platform logo or application identity.
- Do not invent legal names, addresses, emails, phone numbers, fees, commissions, payment terms, governing law, tax treatment or service commitments.
- Every incomplete draft must be labelled `DRAFT — NOT FOR SIGNATURE`.

## 4. Signature and post-signature lifecycle
1. Before signature, Super Owner reviews and approves the final contract version and its parties, scope, terms, attachments and signature process.
2. After signature, preserve the exact signed original and its signature/evidence metadata.
3. After execution, send signed copies only to verified and approved company/platform email destinations, then archive delivery and receipt evidence. The platform mailbox is not currently verified; no send is claimed or attempted until Super Owner verifies the actual address and domain.
4. A post-signature change is reserved to Super Owner within the platform. Preserve the original signed copy and create a traceable amendment; obtain any additional party signatures or formalities required by applicable law.
5. Never silently overwrite a signed document or erase its prior version.

## 5. Contact validation
The legacy string `admin@X-MOOD PLATFORM-app.com` is unverified and syntactically unsuitable as a published email address. Do not use it. The platform destination must remain unpublished/unconfigured until Super Owner verifies the actual mailbox and domain. Do not infer a mailbox from the platform name or fabricate a domain.

## 6. File security and audit
Contract uploads must be isolated, scanned and type-validated. Private contract downloads use short-lived links. Access, download, sending, approval, signature, amendment and delivery events must be logged with actor, purpose, timestamp and document/version reference. No secret, password, signing key or private credential may be included in a contract record.

## 7. Precedence and limitations
The constitution controls over this guide and all templates. This guide does not establish that any file is executed, legally enforceable, delivered or approved. For uncertainty about a signed agreement or legal effect, stop the affected change and refer it to Super Owner.


## Current implementation verification — 14 December 2026

The current source contains a four-seat `legal_administrative_supervisor` capacity and specialized grant vocabulary. However, the advertising permission evaluator deliberately denies `contracts.*` actions until dedicated contract callables enforce the complete authorization chain. No current delegated callable path was verified for legal supervisors to view full contract content, download completed contracts or send contracts to members.

**Current state:** fail-closed and owner-controlled; no unauthorized delegation is enabled. The required implementation remains OPEN: bind each of the four owner-approved assignments to a person who already holds the formal `Admin` or `Media Admin` role; verify the exact active grant, permission, resource scope, expiry/version and step-up authentication on every contract operation; append the immutable owner audit event atomically; and test allowed/denied access, revocation, stale grants, cross-member scope and secure download/send in the emulator. Do not reinterpret a specialized assignment as a fourth formal platform role.
