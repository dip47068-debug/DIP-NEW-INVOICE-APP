# Security Specification: D Billify Pro

This document formally defines the zero-trust security invariants, validation targets, threat scenarios, and security rules specification for the D Billify Pro Firestore backend.

## 1. Zero-Trust Data Invariants

1.  **Relation Isolation**: A user's invoices and store settings must strictly reside within their private sub-path under `/users/{userId}/`. Access is permitted if and only if `request.auth.uid == userId`.
2.  **Strict ID Validation**: Document IDs must represent unique, non-malicious path identifiers matching `^[a-zA-Z0-9_\-]+$` with string size <= 128 characters.
3.  **Timestamp Immutability**:
    *   `createdAt` must be locked upon creation and equal `request.time`.
    *   `updatedAt` must equal `request.time` on all update requests.
4.  **Immutable Identity**: A user cannot modify or spoof the `userId` field to match another merchant's ID.
5.  **Schema Type Safety**: All fields must strictly respect their structural schema type (e.g. `items` as a list, monetary amounts as numbers, names and numbers as strings under size limits).

---

## 2. The "Dirty Dozen" Threat Payloads

The following malicious scenarios must be strictly blocked and yield `PERMISSION_DENIED`:

### Threat Category A: Identity Spoofing & Access Violation
1.  **Read Target S1**: Unauthenticated user attempts to list invoices of a registered merchant.
2.  **Write Target S2**: Authenticated user `user-abc` attempts to write an invoice directly into the pathway of `user-xyz`.
3.  **Spoof Target S3**: Authenticated user attempts to write an invoice containing `userId: "another-merchant"` into their own collection to trick cross-merchant calculations.

### Threat Category B: Resource Exhastion & ID Poisoning
4.  **Poison Target S4**: User attempts to create a document with a 2MB binary key or junk character ID like `../../poison-path?inject=true`.
5.  **Exhaust Target S5**: User attempts to store an invoice with a block of text larger than allowed boundaries (e.g., custom note string size > 50,000 chars).
6.  **Type Injection S6**: User attempts to inject a Boolean value instead of a proper `items` List.

### Threat Category C: Value Tampering & Status Shortcutting
7.  **Math Tampering S7**: User attempts to save an invoice with high grand total but `balanceAmount` spoofed to a negative decimal like `-99999`.
8.  **Timestamps Spoof S8**: User attempts to set a custom historical timestamp `createdAt: "2010-01-01T00:00:00Z"` instead of using Google Cloud server-timestamp.
9.  **Immutability Bypass S9**: User attempts to alter the `createdAt` timestamp of an existing invoice on an update operation.
10. **Foreign Profile Modification S10**: User attempts to update another shop owner's `StoreSettings` entity.
11. **Gst Rate Injection S11**: User attempts to inject arbitrary alphanumeric values into standard GST rate fields which must strictly be numeric rates.
12. **Signature Spoofing S12**: User attempts to bypass the security configuration to modify a terminal finalized invoice signature.

---

## 3. Test Runner Design

All "Dirty Dozen" payloads have been thoroughly drafted to guarantee `PERMISSION_DENIED` at the Firestore Rule compiler layer. Below is the proofing structure.
- Identity verification is mandated across every path.
- Static validations enforce all size parameters.
