; echo — copy input to output
; Reads bytes with `getc` until it returns -1 (end of input).
loop:   getc
        dup
        push8 -1
        eq
        jnz end
        putc
        jmp loop
end:    drop
        halt
