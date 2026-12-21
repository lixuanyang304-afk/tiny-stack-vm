# Examples

Bytecode programs for tiny-stack-vm. Each example lists the assembly, the
exact bytes, and the expected output, and is also available as an `.asm`
source file in this directory. Assemble one with
`node tools/assembler.mjs examples/echo.asm program.bin`, or write the
bytes to `program.bin` by hand, then run it as described in the main
[README](../README.md#usage).

## hello — print a greeting

```asm
        push8 72        ; 'H'
        putc
        push8 105       ; 'i'
        putc
        push8 10        ; '\n'
        putc
        halt
```

Bytes: `01 48 51 01 69 51 01 0a 51 00`
Output: `Hi` followed by a newline. Exit code 0.

## fibonacci — first 10 Fibonacci numbers

Uses memory cells 0, 1, 2 for `a`, `b`, and the remaining count. Note that
`store` pops the address first, then the value, so the value is pushed
before the address.

```asm
        push8 0
        push8 0
        store           ; mem[0] = a = 0
        push8 1
        push8 1
        store           ; mem[1] = b = 1
        push8 10
        push8 2
        store           ; mem[2] = count = 10
loop:   push8 0
        load
        print           ; print a
        push8 32        ; ' '
        putc
        push8 0
        load
        push8 1
        load
        add             ; a + b
        push8 1
        load
        push8 0
        store           ; a = b
        push8 1
        store           ; b = a + b
        push8 2
        load
        push8 1
        sub
        dup
        push8 2
        store           ; count = count - 1
        jnz loop
        halt
```

Bytes:
`01 00 01 00 41 01 01 01 01 41 01 0a 01 02 41 01 00 40 50 01 20 51 01 00 40 01 01 40 10 01 01 40 01 00 41 01 01 41 01 02 40 01 01 11 04 01 02 41 32 dc ff 00`

Output: `0 1 1 2 3 5 8 13 21 34 ` — exit code 0.

The `jnz` offset is `-36` (`dc ff` little-endian): jump offsets are relative
to the end of the jump instruction.

## echo — copy input to output

Reads bytes with `getc` until it returns -1 (end of input).

```asm
loop:   getc
        dup
        push8 -1
        eq
        jnz end
        putc
        jmp loop
end:    drop
        halt
```

Bytes: `52 04 01 ff 20 32 04 00 51 30 f4 ff 03 00`
Output: exactly the contents of `input.bin`. Exit code 0.
