import {
  spawn,
  type ChildProcessByStdio,
} from "node:child_process";
import type { Readable } from "node:stream";
import readline from "node:readline";

export type ManagedChildProcess = ChildProcessByStdio<null, Readable, Readable>;

export type CommandResult = {
  command: string;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  timedOut: boolean;
  ok: boolean;
};

type RunCommandOptions = {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
};

export async function runCommand(
  command: string,
  args: string[],
  options: RunCommandOptions = {},
): Promise<CommandResult> {
  const child = spawn(command, args, {
    cwd: options.cwd,
    env: options.env ?? process.env,
    stdio: ["ignore", "pipe", "pipe"],
  });

  let stdout = "";
  let stderr = "";
  let timedOut = false;

  child.stdout.on("data", (chunk) => {
    stdout += chunk.toString();
  });

  child.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });

  const timeout =
    options.timeoutMs !== undefined
      ? setTimeout(() => {
          timedOut = true;
          child.kill("SIGTERM");
        }, options.timeoutMs)
      : undefined;

  return new Promise<CommandResult>((resolve, reject) => {
    child.once("error", (error) => {
      if (timeout) {
        clearTimeout(timeout);
      }

      reject(error);
    });

    child.once("close", (exitCode, signal) => {
      if (timeout) {
        clearTimeout(timeout);
      }

      resolve({
        command: [command, ...args].join(" "),
        stdout,
        stderr,
        exitCode,
        signal,
        timedOut,
        ok: exitCode === 0 && !timedOut,
      });
    });
  });
}

export function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function streamProcessLines(
  child: ManagedChildProcess,
  onLine: (source: "stdout" | "stderr", line: string) => void,
): () => void {
  const stdoutReader = readline.createInterface({ input: child.stdout });
  const stderrReader = readline.createInterface({ input: child.stderr });

  stdoutReader.on("line", (line) => onLine("stdout", line));
  stderrReader.on("line", (line) => onLine("stderr", line));

  return () => {
    stdoutReader.close();
    stderrReader.close();
  };
}

export async function stopProcess(
  child: ManagedChildProcess,
  gracePeriodMs: number,
): Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }> {
  if (child.exitCode !== null || child.killed) {
    return { exitCode: child.exitCode, signal: child.signalCode };
  }

  child.kill("SIGTERM");

  const gracefulResult = await waitForExit(child, gracePeriodMs);
  if (gracefulResult) {
    return gracefulResult;
  }

  child.kill("SIGKILL");
  return (
    (await waitForExit(child, gracePeriodMs)) ?? {
      exitCode: child.exitCode,
      signal: child.signalCode,
    }
  );
}

function waitForExit(
  child: ManagedChildProcess,
  timeoutMs: number,
): Promise<{ exitCode: number | null; signal: NodeJS.Signals | null } | null> {
  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      cleanup();
      resolve(null);
    }, timeoutMs);

    const onClose = (exitCode: number | null, signal: NodeJS.Signals | null) => {
      cleanup();
      resolve({ exitCode, signal });
    };

    const cleanup = () => {
      clearTimeout(timeout);
      child.off("close", onClose);
    };

    child.once("close", onClose);
  });
}
