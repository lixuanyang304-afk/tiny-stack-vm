# Contributing

Thanks for your interest in tiny-stack-vm. This is a small project, and
contributions of any size are welcome.

## Ways to help

- **Report bugs** — if a program traps when it shouldn't (or doesn't trap
  when it should), open an issue with the bytecode (hex is fine), the input,
  the output you got, and the output you expected.
- **Write example programs** — interesting bytecode programs with a short
  explanation of how they work are especially welcome.
- **Improve the docs** — clearer explanations of the instruction set, trap
  codes, or machine model.
- **Work on the roadmap** — the assembler, test suite, and readable
  reference implementation listed in the README are all open for
  contributions. Please open an issue first so we can agree on the approach.

## Ground rules

- The interpreter core stays dependency-free and runnable with plain Node.js.
- Behavior changes must keep the documented instruction set and trap codes
  accurate — update the README in the same pull request.
- New features should respect the VM's resource limits: untrusted bytecode
  must never be able to loop forever, exhaust memory, or produce unbounded
  output.

## Pull requests

1. Fork the repository and create a branch.
2. Make your change, keeping it focused on one thing.
3. Describe what changed and how you verified it in the pull request.

By contributing, you agree that your contribution is licensed under the
project's [0BSD license](LICENSE).
