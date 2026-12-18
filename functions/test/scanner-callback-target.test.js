"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { isExpectedNonProductionScannerCallbackUrl } = require("../scripts/scanner-callback-target.cjs");

const projectId = "mawda-platform-nonprod-2026";
const valid = `https://us-central1-${projectId}.cloudfunctions.net/receiveMediaScanVerdict`;

test("accepts only the exact scanner callback in the selected non-production project", () => {
  assert.equal(isExpectedNonProductionScannerCallbackUrl(valid, projectId), true);
});

test("rejects a callback hosted by the production project even when the selected project is non-production", () => {
  assert.equal(
    isExpectedNonProductionScannerCallbackUrl(
      "https://us-central1-mawda-app-2026.cloudfunctions.net/receiveMediaScanVerdict",
      projectId,
    ),
    false,
  );
});

test("rejects a callback hosted by a different non-production project", () => {
  assert.equal(
    isExpectedNonProductionScannerCallbackUrl(
      "https://us-central1-another-nonprod-project.cloudfunctions.net/receiveMediaScanVerdict",
      projectId,
    ),
    false,
  );
});

test("rejects lookalike hosts that do not have a valid region prefix", () => {
  assert.equal(
    isExpectedNonProductionScannerCallbackUrl(
      `https://untrusted-${projectId}.cloudfunctions.net/receiveMediaScanVerdict`,
      projectId,
    ),
    false,
  );
  assert.equal(
    isExpectedNonProductionScannerCallbackUrl(
      `https://us-central1-not${projectId}.cloudfunctions.net/receiveMediaScanVerdict`,
      projectId,
    ),
    false,
  );
});

test("rejects insecure, redirected, credentialed, or non-canonical callback URLs", () => {
  for (const candidate of [
    valid.replace("https://", "http://"),
    valid.replace("/receiveMediaScanVerdict", "/otherFunction"),
    `${valid}?project=production`,
    `${valid}#fragment`,
    valid.replace("https://", "https://user:pass@"),
    valid.replace(".cloudfunctions.net", ":8443.cloudfunctions.net"),
  ]) {
    assert.equal(isExpectedNonProductionScannerCallbackUrl(candidate, projectId), false, candidate);
  }
});

test("rejects missing, blank, or whitespace-padded inputs", () => {
  assert.equal(isExpectedNonProductionScannerCallbackUrl(undefined, projectId), false);
  assert.equal(isExpectedNonProductionScannerCallbackUrl(valid, undefined), false);
  assert.equal(isExpectedNonProductionScannerCallbackUrl(" ", projectId), false);
  assert.equal(isExpectedNonProductionScannerCallbackUrl(valid, " " + projectId), false);
});
