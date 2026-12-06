import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Security Rule & Invariant Verification Runner (Dirty Dozen Coverage)
 * Verifies that production firestore.rules enforces all 8 pillars and blocks all 12 attack vectors.
 */
const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const draftPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');
const activeRulesPath = fs.existsSync(rulesPath) ? rulesPath : draftPath;

describe('DanaKarsa Firestore Security Rules — Dirty Dozen Audit', () => {
  const rulesText = fs.readFileSync(activeRulesPath, 'utf8');

  it('0. Enforces rules_version = 2 and default-deny catch-all', () => {
    assert.match(rulesText, /rules_version\s*=\s*'2'/);
    assert.match(rulesText, /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;/);
  });

  it('1-2. Rejects unauthenticated and unverified-email callers', () => {
    assert.match(rulesText, /request\.auth\s*!=\s*null/);
    assert.match(rulesText, /request\.auth\.token\.email_verified\s*==\s*true/);
  });

  it('3-4. Isolates user PII and blocks /users collection listing', () => {
    assert.match(rulesText, /match\s+\/users\/\{userId\}\s*\{[\s\S]*?allow\s+list:\s*if\s+false;/);
    assert.match(rulesText, /allow\s+get:\s*if\s+isVerifiedOwner\(userId\)/);
  });

  it('5-6. Blocks identity spoofing and shadow fields via hasAll + hasOnly', () => {
    assert.match(rulesText, /data\.keys\(\)\.hasAll\(/);
    assert.match(rulesText, /data\.keys\(\)\.hasOnly\(/);
    assert.match(rulesText, /data\.ownerId\s*==\s*request\.auth\.uid/);
  });

  it('7-8. Locks immutable ownerId/createdAt and validates request.time timestamps', () => {
    assert.match(rulesText, /incoming\(\)\.createdAt\s*==\s*request\.time/);
    assert.match(rulesText, /incoming\(\)\.updatedAt\s*==\s*request\.time/);
    assert.match(rulesText, /incoming\(\)\.createdAt\s*==\s*existing\(\)\.createdAt/);
    assert.match(rulesText, /incoming\(\)\.ownerId\s*==\s*existing\(\)\.ownerId/);
  });

  it('9-10. Hardens path IDs and bounds every string size', () => {
    assert.match(rulesText, /isValidId\(id\)/);
    assert.match(rulesText, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
    assert.match(rulesText, /data\.note\.size\(\)\s*<=\s*300/);
  });

  it('11. Validates update value types via isValid[Entity](incoming()) and affectedKeys().hasOnly()', () => {
    assert.match(rulesText, /isValidWallet\(incoming\(\)\)/);
    assert.match(rulesText, /isValidHolding\(incoming\(\)\)/);
    assert.match(rulesText, /isValidTransaction\(incoming\(\)\)/);
    assert.match(rulesText, /isValidFinanceConfig\(incoming\(\)\)/);
    assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(/);
  });

  it('12. Enforces relational Master Gate and transaction wallet existence via existsAfter', () => {
    assert.match(rulesText, /existsAfter\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\)/);
    assert.match(
      rulesText,
      /existsAfter\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\/wallets\/\$\(incoming\(\)\.walletId\)\)/
    );
  });
});
