const test = require("node:test");
const assert = require("node:assert/strict");
const { creditMemberWalletInTransaction } = require("../lib/wallet-ledger");

function ref(path) {
  const parts = path.split("/");
  return {
    id: parts.at(-1), path,
    isEqual: other => other?.path === path,
    parent: {
      id: parts.at(-2),
      parent: parts.length >= 4 ? ref(parts.slice(0, -2).join("/")) : null,
    },
  };
}

function fixture(userUpdates = {}) {
  const writes = [];
  const userRef = ref("users/member-1");
  const ledgerRef = ref("users/member-1/walletLedger/ledger-1");
  const transaction = {
    update: (ref, value) => writes.push({ kind: "update", ref, value }),
    create: (ref, value) => writes.push({ kind: "create", ref, value }),
  };
  const userSnapshot = { ref: userRef, exists: true, data: () => ({ coins: 250 }) };
  const ledgerSnapshot = { ref: ledgerRef, exists: false };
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
    { "coins.nested": 123 },
    { "walletUpdatedAt.nested": "forged" },
  ]) {
    const writes = [];
    const transaction = {
      update: (...args) => writes.push(args),
      create: (...args) => writes.push(args),
    };
    const userRef = ref("users/member-1");
    const ledgerRef = ref("users/member-1/walletLedger/ledger-1");
    assert.throws(() => creditMemberWalletInTransaction({
      transaction,
      userRef, ledgerRef,
      userSnapshot: { ref: userRef, exists: true, data: () => ({ coins: 250 }) },
      ledgerSnapshot: { ref: ledgerRef, exists: false },
      amount: 75, type: "reward_credit", reason: "approved_reward",
      requestId: "reward_req_123456", createdAt: { toMillis: () => 1_000 }, userUpdates,
    }), /WALLET_CREDIT_RESERVED_FIELD_OVERRIDE/);
    assert.equal(writes.length, 0, "rejected update must have no transaction side effects");
  }
});

test("wallet credit rejects mismatched snapshots and noncanonical ledger targets before writes", () => {
  const member = ref("users/member-1");
  const other = ref("users/member-2");
  const ledger = ref("users/member-1/walletLedger/ledger-1");
  const valid = {
    userRef: member, ledgerRef: ledger,
    userSnapshot: { ref: member, exists: true, data: () => ({ coins: 250 }) },
    ledgerSnapshot: { ref: ledger, exists: false },
  };
  for (const changed of [
    { userSnapshot: { ...valid.userSnapshot, ref: other } },
    { ledgerSnapshot: { ...valid.ledgerSnapshot, ref: ref("users/member-1/walletLedger/ledger-2") } },
    { ledgerRef: ref("users/member-2/walletLedger/ledger-1"), ledgerSnapshot: { ref: ref("users/member-2/walletLedger/ledger-1"), exists: false } },
    { ledgerRef: ref("users/member-1/notifications/ledger-1"), ledgerSnapshot: { ref: ref("users/member-1/notifications/ledger-1"), exists: false } },
    { userRef: ref("guests/member-1"), userSnapshot: { ...valid.userSnapshot, ref: ref("guests/member-1") }, ledgerRef: ref("guests/member-1/walletLedger/ledger-1"), ledgerSnapshot: { ref: ref("guests/member-1/walletLedger/ledger-1"), exists: false } },
  ]) {
    const writes = [];
    assert.throws(() => creditMemberWalletInTransaction({
      ...valid, ...changed,
      transaction: { update: (...args) => writes.push(args), create: (...args) => writes.push(args) },
      amount: 75, type: "reward_credit", reason: "approved_reward",
      requestId: "reward_req_123456", createdAt: { toMillis: () => 1_000 },
    }), /WALLET_CREDIT_REFERENCE_MISMATCH/);
    assert.equal(writes.length, 0);
  }
});
