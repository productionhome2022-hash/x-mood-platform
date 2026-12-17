"use strict";

function isExpectedNonProductionScannerCallbackUrl(value, projectId) {
  if (typeof value !== "string" || value.length === 0 || value.trim() !== value ||
      typeof projectId !== "string" || projectId.length === 0 || projectId.trim() !== projectId) {
    return false;
  }

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }

  const normalizedProjectId = projectId.toLowerCase();
  const host = parsed.hostname.toLowerCase();
  const projectSuffix = `-${normalizedProjectId}.cloudfunctions.net`;
  if (!host.endsWith(projectSuffix)) return false;

  const region = host.slice(0, -projectSuffix.length);
  if (!/^[a-z]+(?:-[a-z]+)*[0-9]$/.test(region)) return false;

  return parsed.protocol === "https:" &&
    parsed.pathname === "/receiveMediaScanVerdict" &&
    parsed.search === "" &&
    parsed.hash === "" &&
    parsed.username === "" &&
    parsed.password === "" &&
    parsed.port === "";
}

module.exports = { isExpectedNonProductionScannerCallbackUrl };
