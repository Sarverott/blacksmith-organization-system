// Host for Node.js: the real file system, clock and environment.

import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  closeSync,
  constants,
  cpSync,
  existsSync,
  fstatSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir, hostname, userInfo } from "node:os";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32 } from "node:zlib";

import type { DaemonFiles } from "../core/daemon.ts";
import type { Change, DigestAlgorithm, Entry, Host, RunResult } from "../core/host.ts";
import { watchTree } from "./watch-tree.ts";

export { WATCH_LIMIT } from "./watch-tree.ts";

export class NodeHost implements Host {
  exists(path: string): boolean {
    return existsSync(path);
  }

  isDirectory(path: string): boolean {
    try {
      return statSync(path).isDirectory();
    } catch {
      return false;
    }
  }

  list(path: string): Entry[] {
    try {
      return readdirSync(path, { withFileTypes: true }).map((entry) => ({
        name: entry.name,
        directory: entry.isDirectory(),
      }));
    } catch {
      return [];
    }
  }

  readText(path: string): string | null {
    try {
      return readFileSync(path, "utf8");
    } catch {
      return null;
    }
  }

  writeText(path: string, text: string): void {
    writeFileSync(path, text);
  }

  appendText(path: string, text: string): void {
    appendFileSync(path, text);
  }

  digest(path: string, algorithm: DigestAlgorithm): string | null {
    let fd: number | null = null;
    try {
      // opened once, never through a link (a link is not a file of its own), and the file
      // checked is the one read: nothing can be swapped in between
      fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
      if (!fstatSync(fd).isFile()) {
        return null;
      }
      const bytes = readFileSync(fd);
      if (algorithm === "crc32") {
        return crc32(bytes).toString(16).padStart(8, "0");
      }
      return createHash(algorithm).update(bytes).digest("hex");
    } catch {
      return null;
    } finally {
      if (fd !== null) {
        closeSync(fd);
      }
    }
  }

  mkdir(path: string): void {
    mkdirSync(path, { recursive: true });
  }

  move(from: string, to: string): void {
    mkdirSync(dirname(to), { recursive: true });
    try {
      renameSync(from, to);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EXDEV") {
        throw error;
      }
      cpSync(from, to, { recursive: true, preserveTimestamps: true, verbatimSymlinks: true });
      rmSync(from, { recursive: true, force: true });
    }
  }

  removeTree(path: string): void {
    rmSync(path, { recursive: true, force: true });
  }

  watch(
    root: string,
    onChange: (change: Change) => void,
    onError: (error: Error) => void,
    skip: (relative: string) => boolean = () => false,
  ): () => void {
    return watchTree(root, { onChange, onError, skip });
  }

  supervise(files: DaemonFiles, { foreground = false } = {}): number {
    const entry = new URL(
      `./daemon/supervisor${extname(new URL(import.meta.url).pathname)}`,
      import.meta.url,
    );
    const args = [fileURLToPath(entry), files.service, files.state, files.log, files.alerts];
    if (foreground) {
      return (
        spawnSync(process.execPath, [...args, "--foreground"], { stdio: "inherit" }).status ?? 1
      );
    }
    mkdirSync(dirname(files.log), { recursive: true });
    // what the supervisor itself prints before its log is open (a crash) goes to the log too
    const out = openSync(files.log, "a");
    const child = spawn(process.execPath, args, { detached: true, stdio: ["ignore", out, out] });
    closeSync(out);
    child.unref();
    return child.pid ?? 0;
  }

  signal(pid: number, signal: string | 0): boolean {
    try {
      process.kill(pid, signal as NodeJS.Signals | 0);
      return true;
    } catch {
      return false;
    }
  }

  run(command: string, args: string[], options: { cwd?: string } = {}): RunResult {
    const result = spawnSync(command, args, {
      cwd: options.cwd,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    if (result.error) {
      return { status: 127, stdout: "", stderr: `${command}: ${result.error.message}` };
    }
    return { status: result.status ?? 1, stdout: result.stdout, stderr: result.stderr };
  }

  env(name: string): string | undefined {
    return process.env[name];
  }

  home(): string {
    return homedir();
  }

  cwd(): string {
    return resolve(process.cwd());
  }

  hostname(): string {
    return hostname();
  }

  user(): string {
    return userInfo().username;
  }

  now(): number {
    return Date.now();
  }
}
