#!/usr/bin/env node
/**
 * Free localhost TCP listen ports by terminating their owning processes.
 * Single-user chronicle tooling only (Dashboard, companion Vite, companion worker).
 *
 * Usage:
 *   node .dev/scripts/claim-local-port.mjs 8788
 *   node .dev/scripts/claim-local-port.mjs 5174 8789
 *
 * Or import { claimLocalPorts } from this module.
 */
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * @param {string} netstatOutput
 * @param {number} port
 * @returns {number[]}
 */
export function listeningPidsFromNetstat(netstatOutput, port) {
  const pids = new Set();
  for (const line of netstatOutput.split(/\r?\n/)) {
    if (!/\bLISTEN/i.test(line)) continue;
    // Require a port boundary so :8788 does not match :87880.
    if (!line.match(new RegExp(`(?:[\\[\\]:.]|\\s)${port}\\s`))) continue;
    const pidMatch = line.trim().match(/(\d+)\s*$/);
    if (!pidMatch) continue;
    const pid = Number(pidMatch[1]);
    if (Number.isInteger(pid) && pid > 0) pids.add(pid);
  }
  return [...pids];
}

/**
 * @param {number} port
 * @returns {number[]}
 */
export function listListeningPids(port) {
  if (process.platform === "win32") {
    const out = execFileSync("netstat", ["-ano"], { encoding: "utf8" });
    return listeningPidsFromNetstat(out, port);
  }
  try {
    const out = execFileSync("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-t"], {
      encoding: "utf8",
    });
    return [...new Set(
      out
        .split(/\r?\n/)
        .map((line) => Number(line.trim()))
        .filter((pid) => Number.isInteger(pid) && pid > 0),
    )];
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? error.status : null;
    // lsof exits 1 when nothing is listening.
    if (status === 1) return [];
    throw error;
  }
}

/**
 * @param {number} pid
 */
export function terminatePid(pid) {
  if (pid === process.pid || pid === process.ppid) return;
  if (process.platform === "win32") {
    execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return;
  }
  try {
    process.kill(pid, "SIGTERM");
  } catch {
    // Already gone.
  }
}

/**
 * @param {number[]} ports
 * @param {{ log?: (message: string) => void }} [options]
 * @returns {{ port: number, killed: number[] }[]}
 */
export function claimLocalPorts(ports, options = {}) {
  const log = options.log ?? ((message) => console.error(message));
  const results = [];
  for (const port of ports) {
    const n = Number(port);
    if (!Number.isInteger(n) || n <= 0 || n > 65535) {
      throw new Error(`Invalid port: ${port}`);
    }
    const pids = listListeningPids(n).filter((pid) => pid !== process.pid && pid !== process.ppid);
    const killed = [];
    for (const pid of pids) {
      try {
        terminatePid(pid);
        killed.push(pid);
        log(`[claim-local-port] Freed :${n} (terminated PID ${pid})`);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        log(`[claim-local-port] Could not terminate PID ${pid} on :${n}: ${message}`);
      }
    }
    results.push({ port: n, killed });
  }
  return results;
}

function main(argv) {
  const ports = argv.map((value) => Number(value)).filter((value) => Number.isInteger(value) && value > 0);
  if (ports.length === 0) {
    console.error("Usage: node claim-local-port.mjs <port> [port...]");
    process.exit(2);
  }
  claimLocalPorts(ports);
}

const thisFile = path.resolve(fileURLToPath(import.meta.url));
const invoked = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invoked && invoked === thisFile) {
  main(process.argv.slice(2));
}
