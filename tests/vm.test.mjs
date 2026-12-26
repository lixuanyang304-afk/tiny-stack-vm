import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { assemble } from "../tools/assembler.mjs";
import { programs } from "./programs.mjs";

const root = mkdtempSync(join(tmpdir(), "tiny-stack-vm-"));
// Also clean up if the VM process crashes or times out during setup.
process.once("exit", () => rmSync(root, { recursive: true, force: true }));
const input = join(root, "in");
const output = join(root, "out");
mkdirSync(input);

// Numeric directories keep case names independent of filesystem restrictions.
// Assemble first so the real CLI can run the entire suite in a single process.
const assemblyErrors = new Map();
for (const [index, program] of programs.entries()) {
  const dir = join(input, String(index));
  let bytes;
  try {
    bytes = assemble(program.source);
  } catch (error) {
    assemblyErrors.set(index, error);
    continue;
  }
  mkdirSync(dir);
  writeFileSync(join(dir, "program.bin"), bytes);
  writeFileSync(join(dir, "input.bin"), program.input);
}

execFileSync(process.execPath, [
  "--experimental-strip-types",
  fileURLToPath(new URL("../main.ts", import.meta.url)),
], {
  env: { ...process.env, MAKEFUN_INPUT_DIR: input, MAKEFUN_OUTPUT_DIR: output },
  timeout: 30_000,
});

for (const [index, program] of programs.entries()) {
  test(program.name, () => {
    if (assemblyErrors.has(index)) throw assemblyErrors.get(index);
    const result = join(output, String(index));
    const code = readFileSync(join(result, "exit.txt"), "utf8");
    assert.equal(code, program.code + "\n", "exit.txt");

    const actual = readFileSync(join(result, "stdout.bin"));
    const expected = program.stdout;
    assert.equal(actual.length, expected.length, "stdout.bin length");
    if (!actual.equals(expected)) {
      const i = actual.findIndex((byte, i) => byte !== expected[i]);
      const hex = bytes => bytes.subarray(i, i + 16).toString("hex");
      assert.fail(`stdout.bin at byte ${i}: expected ${hex(expected)}, got ${hex(actual)}`);
    }
  });
}
