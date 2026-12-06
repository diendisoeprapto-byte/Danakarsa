# DanaKarsa Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Identity Isolation**: Every document in `/users/{userId}` and subcollections (`config`, `wallets`, `holdings`, `transactions`) belongs strictly to `request.auth.uid == userId` AND requires `request.auth.token.email_verified == true`.
2. **PII Protection**: `/users/{userId}` contains `email` and `displayName`; `allow list` is explicitly `false`, and `allow get` is restricted to `isVerifiedOwner(userId)`.
3. **Referential & Master Gate Integrity**: Subcollection records (`config`, `wallets`, `holdings`, `transactions`) verify parent `/users/{userId}` existence (`existsAfter`) and `ownerId == request.auth.uid == userId`. New transactions also verify `walletId` exists post-write (`existsAfter`).
4. **Strict Keys & Anti-Shadow Fields**: Every `create` verifies `keys().hasAll(...) && keys().hasOnly(...)`; every `update` uses `affectedKeys().hasOnly(...)` combined with `isValid[Entity](incoming())`.
5. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on `create` and stay immutable (`incoming().createdAt == existing().createdAt`) on `update`; `ownerId`/`uid` remain immutable on `update`; `updatedAt` must equal `request.time` on every write.
6. **Path ID & Volumetric Bounds**: All document IDs (`userId`, `configId`, `walletId`, `holdingId`, `transactionId`) match `^[a-zA-Z0-9_-]{1,128}$`. Every string has explicit `.size()` limits; numeric fields enforce sensible domain bounds (`balance >= 0`, `amount > 0`, `units >= 0`).
7. **Secure List Queries**: Every `allow list` checks `isVerifiedOwner(userId) && existing().ownerId == request.auth.uid`, forcing client queries to filter by `ownerId`.

## 2. The "Dirty Dozen" Adversarial Payloads

All 12 payloads below MUST evaluate to `PERMISSION_DENIED`:

1. **Unauthenticated Read/Write**: Read or write `/users/uidA/wallets/w1` with `auth = null`.
2. **Unverified Email Bypass**: Write `/users/uidA` with `auth.uid = 'uidA'` and `auth.token.email_verified = false`.
3. **Cross-Tenant Read/List**: User `uidB` attempts `get` or `list` on `/users/uidA/holdings`.
4. **PII Directory Scraping**: Authenticated `uidA` attempts `list` on `/users` collection.
5. **Identity Spoofing on Create**: User `uidA` writes `/users/uidA/wallets/w1` with `ownerId: 'uidB'`.
6. **Shadow / Ghost Field Injection**: User `uidA` creates or updates `/users/uidA` with an unexpected `isAdmin: true` or `role: 'admin'` field.
7. **Immutable Field Tampering**: User `uidA` updates `/users/uidA/wallets/w1` trying to alter `ownerId` or `createdAt`.
8. **Timestamp Forgery**: User `uidA` creates `/users/uidA/holdings/h1` with a backdated `createdAt` or `updatedAt` instead of `request.time`.
9. **Path Variable Poisoning**: User `uidA` creates `/users/uidA/wallets/../../other` or a 500-character document ID.
10. **Denial-of-Wallet Payload Bloat**: User `uidA` writes a 10,000-character `note` on `/users/uidA/transactions/tx1` (limit 300).
11. **Value/Type Poisoning on Update**: User `uidA` updates `/users/uidA/wallets/w1` setting `balance: -5000` or `balance: "infinity"`.
12. **Orphaned Transaction Record**: User `uidA` creates `/users/uidA/transactions/tx9` referencing a non-existent `walletId: 'w-missing'`.
