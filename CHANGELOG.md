# Changelog

## Unreleased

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
