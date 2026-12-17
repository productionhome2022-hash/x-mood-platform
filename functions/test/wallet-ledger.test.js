const test = require("node:test");
const assert = require("node:assert/strict");
const { creditMemberWalletInTransaction } = require("../lib/wallet-ledger");

function fixture(userUpdates = {}) {
  const writes = [];
  const userRef = { id: "member-1" };
  const ledgerRef = { id: "ledger-1" };
  const transaction = {
    update: (ref, value) => writes.push({ kind: "update", ref, value }),
    create: (ref, value) => writes.push({ kind: "create", ref, value }),
  };
  const userSnapshot = { exists: true, data: () => ({ coins: 250 }) };
  const ledgerSnapshot = { exists: false };
  const result = creditMemberWalletInTransaction({
    transaction, userRef, ledgerRef, userSnapshot, ledgerSnapshot,
    amount: 75, type: "reward_credit", reason: "approved_reward",
    requestId: "reward_req_123456", createdAt: { toMillis: () => 1_000 }, userUpdates,
  });
  return { writes, result };
}

test("wallet credit atomically writes computed balance and immutable ledger snapshots", () => {
  const { writes, result } = fixture({ profileUpdatedAt: "test-only" });
  assert.deepEqual(result, { balanceBefore: 250, balanceAfter: 325 });
  assert.equal(writes.length, 2);
  assert.equal(writes[0].kind, "update");
  assert.equal(writes[0].value.coins, 325);
  assert.equal(writes[0].value.profileUpdatedAt, "test-only");
  assert.equal(writes[1].kind, "create");
  assert.equal(writes[1].value.balanceBefore, 250);
  assert.equal(writes[1].value.balanceAfter, 325);
  assert.equal(writes[1].value.amount, 75);
  assert.equal(writes[1].value.idempotencyKey, "reward_req_123456");
});

test("wallet credit rejects caller updates that try to override protected balance fields", () => {
  for (const userUpdates of [
    { coins: 9_999 },
    { walletUpdatedAt: "forged" },
    { coins: 9_999, walletUpdatedAt: "forged" },
  ]) {
    const writes = [];
    const transaction = {
      update: (...args) => writes.push(args),
      create: (...args) => writes.push(args),
    };
    assert.throws(() => creditMemberWalletInTransaction({
      transaction,
      userRef: { id: "member-1" },
      ledgerRef: { id: "ledger-1" },
      userSnapshot: { exists: true, data: () => ({ coins: 250 }) },
      ledgerSnapshot: { exists: false },
      amount: 75, type: "reward_credit", reason: "approved_reward",
      requestId: "reward_req_123456", createdAt: { toMillis: () => 1_000 }, userUpdates,
    }), /WALLET_CREDIT_RESERVED_FIELD_OVERRIDE/);
    assert.equal(writes.length, 0, "rejected update must have no transaction side effects");
  }
});
