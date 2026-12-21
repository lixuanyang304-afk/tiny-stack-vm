; fibonacci — first 10 Fibonacci numbers
; Memory cells 0, 1, 2 hold a, b, and the remaining count. Note that
; `store` pops the address first, then the value, so the value is pushed
; before the address.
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
        push8 ' '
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
