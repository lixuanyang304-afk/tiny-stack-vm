import { readFileSync } from "node:fs";

export const programs = [];

function check(name, source, stdout = "", code = 0, input = []) {
  programs.push({ name, source, stdout: Buffer.from(stdout), code, input: Buffer.from(input) });
}

// Observe the stack from top to bottom. A distinct value below the operands
// catches instructions that leave an extra operand or consume too many.
function stack(name, source, ...topFirst) {
  const dump = "print\n".repeat(topFirst.length + 1);
  check(name, `push8 9\n${source}\n${dump}halt`, topFirst.join("") + "9");
}

check("halt stops immediately", "halt\n.byte 255");
check("halt preserves prior output", "push8 42\nprint\nhalt\nprint", "42");
stack("push8 positive", "push8 42", 42);
stack("push8 sign extension", "push8 -128\npush8 127\npush8 -1", -1, 127, -128);
stack("push32 little endian", "push32 0x12345678", 305419896);
stack("push32 signed limits", "push32 -2147483648\npush32 2147483647\npush32 0xffffffff",
  -1, 2147483647, -2147483648);
stack("drop removes the top", "push8 1\ndrop");
stack("dup copies the top", "push8 1\ndup", 1, 1);
stack("swap exchanges two", "push8 1\npush8 2\nswap", 1, 2);
stack("over copies the second", "push8 1\npush8 2\nover", 1, 2, 1);
stack("rot moves the third to the top", "push8 1\npush8 2\npush8 3\nrot", 1, 3, 2);

const min = -2147483648;
const max = 2147483647;

// Each row gives explicit [left, right, result] triples, including wraparound.
const binary = {
  add: [[7, 5, 12], [max, 1, min], [min, -1, max]],
  sub: [[7, 5, 2], [min, 1, max], [max, -1, min]],
  mul: [[-7, 5, -35], [max, max, 1], [min, 2, 0]],
  div: [[7, 3, 2], [-7, 3, -2], [7, -3, -2], [min, -1, min]],
  mod: [[7, 3, 1], [-7, 3, -1], [7, -3, 1], [min, -1, 0]],
  udiv: [[7, 3, 2], [-1, 2, max], [-1, 1, -1], [min, -1, 0]],
  umod: [[7, 3, 1], [-1, 2, 1], [min, -1, min], [-1, min, max]],
  and: [[6, 3, 2], [-1, min, min], [max, min, 0]],
  or: [[6, 3, 7], [max, min, -1], [min, 0, min]],
  xor: [[6, 3, 5], [-1, min, max], [min, min, 0]],
  shl: [[3, 2, 12], [1, 31, min], [1, -1, min], [1, 32, 1], [max, 33, -2]],
  shr: [[-9, 1, -5], [min, 31, -1], [min, -1, -1], [min, 32, min], [8, 33, 4]],
  ushr: [[8, 2, 2], [-1, 1, max], [min, 31, 1], [min, -1, 1], [min, 32, min], [8, 33, 4]],
  eq: [[4, 4, 1], [4, 5, 0], [min, min, 1], [min, max, 0]],
  lt: [[4, 5, 1], [5, 4, 0], [min, min, 0], [-1, 0, 1], [max, min, 0]],
  ult: [[4, 5, 1], [5, 4, 0], [min, min, 0], [-1, 0, 0], [max, min, 1]],
};
for (const [op, rows] of Object.entries(binary)) {
  for (const [a, b, result] of rows) {
    stack(`${op} ${a} ${b}`, `push32 ${a}\npush32 ${b}\n${op}`, result);
  }
}
stack("neg signed limits and zero", "push8 7\nneg\npush32 -2147483648\nneg\npush8 0\nneg",
  0, min, -7);
stack("not flips all bits", "push8 5\nnot\npush8 0\nnot\npush32 -2147483648\nnot",
  max, -1, -6);

for (const op of ["div", "mod", "udiv", "umod"]) {
  check(op + " by zero", "push8 -7\npush8 0\n" + op + "\nhalt", "", 4);
}

// Exercise every insufficient operand count, including partial stacks.
const operands = [
  [],
  ["drop", "dup", "neg", "not", "jz 0", "jnz 0", "load", "print", "putc", "exit"],
  ["swap", "over", "store", ...Object.keys(binary)],
  ["rot"],
];
for (const [needed, ops] of operands.entries()) {
  for (const op of ops) {
    for (let count = 0; count < needed; count++) {
      check(`${op} underflow with ${count} operands`, "push8 0\n".repeat(count) + op + "\nhalt", "", 2);
    }
  }
}

const almost = "push8 1\n".repeat(255);
const full = almost + "push8 1\n";
for (const op of ["push8 1", "push32 1", "dup", "over", "getc"]) {
  check(op + " fills slot 256", almost + op + "\nprint\nhalt", op === "getc" ? "-1" : "1");
  check(op + " overflows slot 257", full + op + "\nhalt", "", 3);
}
check("halt at full capacity", full + "halt");
check("full stack allows in-place operations and reuse",
  full + "swap\nrot\nneg\nnot\nload\ndrop\npush8 7\nprint\nhalt", "7");

for (const [op, condition] of [["jmp", ""], ["jz", "push8 0\n"], ["jnz", "push8 -1\n"]]) {
  const branch = condition + op;
  const branchSize = condition ? 5 : 3;
  stack(op + " takes a forward branch", branch + " done\npush8 1\ndone: push8 2", 2);
  check(op + " zero offset", branch + " 0\nhalt");
  check(op + " lands at EOF", branch + " 0", "", 9);
  check(op + " lands before byte zero", `${branch} -${branchSize + 1}\nhalt`, "", 9);
  check(op + " lands past EOF", branch + " 32767\nhalt", "", 9);

  // First jump +32767 bytes, then jump -32768 bytes to the success path.
  // The second branch includes a two-byte push for conditional jumps.
  const pad = "halt\n".repeat(branchSize - 1);
  const gap = "halt\n".repeat(32767 - (branchSize - 1) - 3);
  check(op + " both signed offset limits",
    `${branch} far\n${pad}back: push8 42\nexit\n${gap}far: ${branch} back\nhalt`, "", 42);
}
stack("jz consumes nonzero and ignores invalid target", "push8 -1\njz -32768");
stack("jnz consumes zero and ignores invalid target", "push8 0\njnz 32767");
check("jmp can jump to byte zero", "start: getc\njz done\njmp start\ndone: halt", "", 0, [1, 0]);
check("call and ret preserve LIFO order and share data", `
  push8 5
  call twice
  print
  halt
twice:
  call inc
  call inc
  ret
inc:
  push8 1
  add
  ret`, "7");
check("call address zero", `
  getc
  jz callee
  call 0
  print
  halt
callee:
  push8 7
  ret`, "7", 0, [1, 0]);
check("call address 65535", "call 65535\nhalt\n" + "halt\n".repeat(65531) + "push8 7\nexit", "", 7);
check("call targets EOF", "call 3", "", 9);
check("call beyond EOF", "call 65535\nhalt", "", 9);
check("ret without call", "ret\nhalt", "", 8);
check("ret to EOF", "jmp start\nsubroutine: ret\nstart: call subroutine", "", 9);
for (const depth of [64, 65]) {
  check(`call depth ${depth}`, `
    push8 ${depth}
    call descend
    print
    halt
  descend:
    push8 1
    sub
    dup
    jz done
    call descend
  done:
    ret`, depth === 64 ? "0" : "", depth === 64 ? 0 : 7);
}

stack("load reads zero-initialized memory", "push8 0\nload\npush32 255\nload", 0, 0);
stack("store and load independent end cells", `
  push32 -2147483648
  push8 0
  store
  push32 2147483647
  push32 255
  store
  push32 255
  load
  push8 0
  load`, min, max);
stack("store overwrites a cell", "push8 1\npush8 7\nstore\npush8 -2\npush8 7\nstore\npush8 7\nload", -2);
for (const address of [-1, 256, min, max]) {
  check(`load invalid address ${address}`, `push32 ${address}\nload\nhalt`, "", 6);
  check(`store invalid address ${address}`, `push8 42\npush32 ${address}\nstore\nhalt`, "", 6);
}

check("print signed decimal without separators", "push8 0\nprint\npush32 -2147483648\nprint\nhalt",
  "0-2147483648");
check("putc writes only the low byte", "push8 0\nputc\npush8 -1\nputc\npush32 0x141\nputc\nhalt",
  [0, 255, 65]);
check("putc and print each consume one value", "push8 7\npush8 8\npush8 'A'\nputc\nprint\nexit",
  "A8", 7);
check("getc reads unsigned bytes then repeated EOF", "getc\nprint\n".repeat(5) + "halt",
  "0128255-1-1", 0, [0, 128, 255]);
check("getc on empty input", "getc\nprint\nhalt", "-1");
check("exit stops and preserves output", "push8 7\nprint\npush8 42\nexit\n.byte 255", "7", 42);
check("exit masks negative values", "push8 -1\nexit", "", 255);
check("exit wraps at 256", "push32 256\nexit");

check("empty program", "", "", 9);
check("falling off the end preserves output", "push8 7\nprint", "7", 9);
for (const byte of [8, 15, 31, 35, 47, 53, 63, 66, 79, 84, 255]) {
  check(`invalid opcode ${byte}`, `.byte ${byte}\nhalt`, "", 5);
}
for (const [op, byte, size] of [
  ["push8", 1, 1], ["push32", 2, 4], ["jmp", 48, 2],
  ["jz", 49, 2], ["jnz", 50, 2], ["call", 51, 2],
]) {
  for (let n = 0; n < size; n++) {
    check(`${op} truncated after ${n} operand bytes`, ".byte " + byte + ", 0".repeat(n), "", 9);
  }
}

// One initial push, 249999 four-instruction iterations, then three slots.
const almostDone = `
  push32 249999
loop:
  push8 1
  sub
  dup
  jnz loop
  push8 7
  print
`;
check("halt as instruction 1000000", almostDone + "halt", "7");
check("trap before instruction 1000001", almostDone + "drop\nhalt", "7", 10);
check("infinite loop hits instruction limit", "loop: jmp loop", "", 10);

const almostPrinted = `
  push32 65535
loop:
  push8 'a'
  putc
  push8 1
  sub
  dup
  jnz loop
`;
const prefix = "a".repeat(65535);
check("putc fills last byte", almostPrinted + "push8 'b'\nputc\nhalt", prefix + "b");
check("putc exceeds output limit", almostPrinted + "push8 'b'\nputc\npush8 'c'\nputc\nhalt",
  prefix + "b", 11);
check("print fills last byte", almostPrinted + "push8 9\nprint\nhalt", prefix + "9");
check("print never writes a partial number", almostPrinted + "push8 10\nprint\nhalt", prefix, 11);

for (const [name, stdout, input] of [
  ["hello", "Hi\n"],
  ["fibonacci", "0 1 1 2 3 5 8 13 21 34 "],
  ["echo", [0, 65, 128, 255], [0, 65, 128, 255]],
]) {
  const source = readFileSync(new URL(`../examples/${name}.asm`, import.meta.url), "utf8");
  check(`examples/${name}.asm`, source, stdout, 0, input);
}
