import assert from "node:assert/strict";
import test from "node:test";
import { listeningPidsFromNetstat } from "./claim-local-port.mjs";

test("listeningPidsFromNetstat collects LISTENING owners for an exact port", () => {
  const sample = `
  TCP    127.0.0.1:8788         0.0.0.0:0              LISTENING       41064
  TCP    127.0.0.1:87880        0.0.0.0:0              LISTENING       111
  TCP    127.0.0.1:5174         0.0.0.0:0              LISTENING       222
  TCP    127.0.0.1:8788         127.0.0.1:50000        ESTABLISHED     999
`;
  assert.deepEqual(listeningPidsFromNetstat(sample, 8788), [41064]);
  assert.deepEqual(listeningPidsFromNetstat(sample, 5174), [222]);
  assert.deepEqual(listeningPidsFromNetstat(sample, 9999), []);
});
