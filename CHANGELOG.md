# Changelog

## Unreleased

- Assembler: `tools/assembler.mjs` assembles text programs (labels,
  comments, character literals, `.byte` directive) to bytecode with no
  dependencies; the examples are now also provided as `.asm` sources and
  assemble to the documented bytes.
- Documentation fix: the comparison opcodes are `eq` 32, `lt` 33, `ult` 34
  (the README previously said 31–33, and the echo example's bytes used the
  invalid opcode 31, which traps with code 5).
- Documentation: full README with machine model, instruction set reference,
  trap codes, and a runnable example; CONTRIBUTING guide added.
- Examples: hand-assembled hello, Fibonacci, and echo programs with exact
  bytecode and expected output (`examples/`).
- Issue templates for bug reports and feature requests.

## 2026-11-24

- Initial release: single-file TypeScript stack VM with a 256-entry data
  stack, 64-entry return stack, 256 memory cells, 64 KiB output cap, and a
  1,000,000-instruction execution limit.
- Instruction set: stack manipulation, signed/unsigned arithmetic, bitwise
  logic and shifts, comparisons, relative jumps, subroutines, memory
  load/store, and byte/decimal I/O.
- Deterministic numeric trap codes for every limit violation and invalid
  program.
- Licensed under 0BSD.
