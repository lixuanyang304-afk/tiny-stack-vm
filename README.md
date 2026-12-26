# tiny-stack-vm

[![VM tests](https://github.com/lixuanyang304-afk/tiny-stack-vm/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/lixuanyang304-afk/tiny-stack-vm/actions/workflows/tests.yml)

A tiny stack-based virtual machine in a single TypeScript file, with no
dependencies. It executes compact bytecode programs with a fully specified
instruction set, hard resource limits, and deterministic trap codes — small
enough to read in one sitting, complete enough to write real programs for
(loops, subroutines, memory, stdin/stdout).

It is a good fit for learning how interpreters work, for embedding a sandboxed
bytecode runner in a Node.js program, or as a reference design for a minimal
VM.

## Machine model

| Resource        | Limit                                  |
| --------------- | -------------------------------------- |
| Data stack      | 256 entries, signed 32-bit integers    |
| Return stack    | 64 entries                             |
| Memory          | 256 cells, signed 32-bit integers      |
| Output          | 64 KiB                                 |
| Execution       | 1,000,000 instructions, then traps     |

Every limit violation traps with a numeric exit code instead of crashing, so
untrusted bytecode can be run safely: it cannot loop forever, exhaust memory,
or write unbounded output.

## Instruction set

Operands are little-endian. `i8` is sign-extended; jump offsets are signed
16-bit values relative to the end of the instruction.

| Opcode | Mnemonic | Operands | Effect |
| ------ | -------- | -------- | ------ |
| 0      | `halt`   | —        | Stop, exit code 0 |
| 1      | `push8`  | i8       | Push a small constant |
| 2      | `push32` | i32      | Push a 32-bit constant |
| 3      | `drop`   | —        | Discard top of stack |
| 4      | `dup`    | —        | Duplicate top of stack |
| 5      | `swap`   | —        | Swap top two values |
| 6      | `over`   | —        | Copy second value to top |
| 7      | `rot`    | —        | Rotate top three values |
| 16–22  | `add sub mul div mod udiv umod` | — | Binary arithmetic (signed and unsigned division) |
| 23     | `neg`    | —        | Negate top of stack |
| 24–26  | `and or xor` | —    | Bitwise logic |
| 27     | `not`    | —        | Bitwise complement |
| 28–30  | `shl shr ushr` | —  | Shifts (count masked to 5 bits) |
| 32–34  | `eq lt ult` | —     | Comparisons, push 1 or 0 |
| 48     | `jmp`    | i16      | Unconditional relative jump |
| 49     | `jz`     | i16      | Jump if popped value is zero |
| 50     | `jnz`    | i16      | Jump if popped value is non-zero |
| 51     | `call`   | u16      | Call subroutine at absolute address |
| 52     | `ret`    | —        | Return from subroutine |
| 64     | `load`   | —        | Pop address (0–255), push memory cell |
| 65     | `store`  | —        | Pop address, pop value, write memory cell |
| 80     | `print`  | —        | Pop value, print as decimal text |
| 81     | `putc`   | —        | Pop value, print low byte |
| 82     | `getc`   | —        | Push next input byte, or -1 at end of input |
| 83     | `exit`   | —        | Stop with the low byte of the popped value as exit code |

### Trap codes

| Code | Meaning |
| ---- | ------- |
| 2    | Stack underflow |
| 3    | Stack overflow |
| 4    | Division by zero |
| 5    | Invalid opcode |
| 6    | Memory address out of range |
| 7    | Return-stack overflow (call depth > 64) |
| 8    | `ret` with empty return stack |
| 9    | Program counter out of bounds / truncated instruction |
| 10   | Instruction limit exceeded |
| 11   | Output limit exceeded |

## Usage

Requires Node.js. There is nothing to install.

The runner processes every subdirectory of an input directory. Each program
directory contains:

- `program.bin` — the bytecode to execute
- `input.bin` — bytes available to the program through `getc`

For each program it writes `stdout.bin` (everything the program printed) and
`exit.txt` (the exit or trap code) into the matching subdirectory of the
output directory.

```sh
mkdir -p in/hello out
# push8 40, push8 2, add, print, halt  ->  prints "42"
printf '\x01\x28\x01\x02\x10\x50\x00' > in/hello/program.bin
printf '' > in/hello/input.bin

MAKEFUN_INPUT_DIR=in MAKEFUN_OUTPUT_DIR=out node --experimental-strip-types main.ts
cat out/hello/stdout.bin   # 42
cat out/hello/exit.txt     # 0
```

### Assembler

Programs can be written as assembly text and assembled with
[`tools/assembler.mjs`](tools/assembler.mjs) (plain Node.js, no
dependencies):

```sh
node tools/assembler.mjs examples/fibonacci.asm in/fibonacci/program.bin
node tools/assembler.mjs examples/hello.asm   # no output path: prints hex
```

One instruction per line; `;` starts a comment. Jump and `call` operands
are labels (`loop:`, `jnz loop`), numeric operands may be decimal, `0x`
hex, or `0b` binary, and character literals such as `'H'` and `'\n'` are
accepted. The `.byte` directive emits raw bytes. Assembling the sources in
[examples/](examples/) reproduces the exact bytes documented there.

## Tests

Use a current patch release of Node.js 22 or 24. Run the suite from the
repository root without installing packages or building the project.

```sh
node --test
```

[GitHub Actions](.github/workflows/tests.yml) runs the same command on every
push and when a pull request is opened, reopened, or updated with new commits.
The test matrix pairs Node.js 22 and 24 with Windows, Ubuntu, and macOS.
All six jobs run independently, so a failure in one combination does not
cancel the others.

The final summary shows the number of passed and failed tests. A failed
test names the program and makes the command exit with a nonzero status.
An expected VM trap counts as a pass only if the trap code and all output
bytes match.

[The test runner](tests/vm.test.mjs) assembles each [test program](tests/programs.mjs)
with the existing assembler, runs `main.ts` once on a temporary batch, and
checks `exit.txt` and `stdout.bin` for each program. It removes the temporary
files on exit. The suite covers all 37 instructions, trap codes 2–11, and
the three [example programs](examples/). It checks the following behavior.

- Signed and unsigned arithmetic, wraparound, shifts, comparisons, and division by zero
- Data and return stack underflow, exact capacity, and overflow
- Taken and untaken branches, out-of-range jumps and calls, and memory bounds
- Binary I/O, end of input, and the exact instruction and output limits
- Invalid opcodes and truncated operands encoded with `.byte`

To add a case, call `check(name, source, stdout, code, input)` in
[`tests/programs.mjs`](tests/programs.mjs). Output and input default to
empty bytes and the exit code defaults to zero. This case checks that a
trap preserves earlier output.

```js
check("divide by zero after printing", `
  push8 7
  print
  push8 1
  push8 0
  div
  halt`, "7", 4);
```

## Project status

The interpreter core is complete and stable: the full instruction set above,
trap semantics, and resource limits are implemented in `main.ts`.

On the roadmap:

- A readable, commented reference implementation next to the compact core
- More examples (hello, Fibonacci, and echo are in [examples/](examples/)):
  a Brainfuck interpreter written in VM bytecode

Issues and pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[0BSD](LICENSE) — use it for anything, no attribution required.
