#!/usr/bin/env node
// Assembler for tiny-stack-vm bytecode.
//
// Usage:
//   node tools/assembler.mjs <input.asm> [output.bin]
//
// Without an output path, the assembled bytes are printed to stdout as
// space-separated hex. With one, they are written to that file as binary.
//
// Syntax, one instruction per line:
//   label:  push8 72        ; comments start with ';'
//           putc
//           jmp label       ; jump operands are labels (or a raw offset)
//           call label      ; call operands are labels (or an address)
//
// Operands may be decimal, 0x hex, or 0b binary integers (optionally
// negative, underscores allowed), or a character literal such as 'H' or
// '\n'. The `.byte` directive emits raw bytes: `.byte 1, 2, 0xff`.
//
// Opcode numbers and operand encodings match the instruction set reference
// in README.md (little-endian operands; jump offsets are signed 16-bit
// values relative to the end of the jump instruction).

import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// mnemonic -> [opcode, operand kind]
// operand kinds: none | i8 | i32 | jump | call
const INSTRUCTIONS = {
  halt: [0, "none"],
  push8: [1, "i8"],
  push32: [2, "i32"],
  drop: [3, "none"],
  dup: [4, "none"],
  swap: [5, "none"],
  over: [6, "none"],
  rot: [7, "none"],
  add: [16, "none"],
  sub: [17, "none"],
  mul: [18, "none"],
  div: [19, "none"],
  mod: [20, "none"],
  udiv: [21, "none"],
  umod: [22, "none"],
  neg: [23, "none"],
  and: [24, "none"],
  or: [25, "none"],
  xor: [26, "none"],
  not: [27, "none"],
  shl: [28, "none"],
  shr: [29, "none"],
  ushr: [30, "none"],
  eq: [32, "none"],
  lt: [33, "none"],
  ult: [34, "none"],
  jmp: [48, "jump"],
  jz: [49, "jump"],
  jnz: [50, "jump"],
  call: [51, "call"],
  ret: [52, "none"],
  load: [64, "none"],
  store: [65, "none"],
  print: [80, "none"],
  putc: [81, "none"],
  getc: [82, "none"],
  exit: [83, "none"],
};

const OPERAND_SIZE = { none: 0, i8: 1, i32: 4, jump: 2, call: 2 };
const LABEL_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const ESCAPES = { n: 10, r: 13, t: 9, 0: 0, "\\": 92, "'": 39 };

function fail(line, message) {
  throw new Error(`line ${line}: ${message}`);
}

// Remove a ';' comment, ignoring semicolons inside character literals.
function stripComment(text) {
  let inChar = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inChar && c === "\\") i++;
    else if (c === "'") inChar = !inChar;
    else if (c === ";" && !inChar) return text.slice(0, i);
  }
  return text;
}

function parseNumber(token, line) {
  if (token.startsWith("'")) {
    const match = /^'(\\.|[^\\'])'$/.exec(token);
    if (!match) fail(line, `malformed character literal: ${token}`);
    const body = match[1];
    if (body.startsWith("\\")) {
      const value = ESCAPES[body[1]];
      if (value === undefined) fail(line, `unknown escape in ${token}`);
      return value;
    }
    const value = body.codePointAt(0);
    if (value > 255) fail(line, `character literal out of byte range: ${token}`);
    return value;
  }
  const cleaned = token.replace(/_/g, "");
  if (!/^[+-]?(0[xX][0-9a-fA-F]+|0[bB][01]+|[0-9]+)$/.test(cleaned)) {
    fail(line, `expected a number or character literal, got: ${token}`);
  }
  const sign = cleaned.startsWith("-") ? -1 : 1;
  const digits = cleaned.replace(/^[+-]/, "");
  const value =
    digits.startsWith("0x") || digits.startsWith("0X")
      ? parseInt(digits, 16)
      : digits.startsWith("0b") || digits.startsWith("0B")
        ? parseInt(digits.slice(2), 2)
        : parseInt(digits, 10);
  return sign * value;
}

function checkRange(value, min, max, line, what) {
  if (value < min || value > max) {
    fail(line, `${what} out of range (${min}..${max}): ${value}`);
  }
  return value;
}

export function assemble(source) {
  const labels = new Map();
  const items = []; // { line, address, mnemonic, operand }
  let address = 0;

  // Pass 1: collect labels and instruction sizes.
  const lines = source.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = i + 1;
    let text = stripComment(lines[i]).trim();
    if (!text) continue;

    const labelMatch = /^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.*)$/.exec(text);
    if (labelMatch) {
      const [, name, rest] = labelMatch;
      if (INSTRUCTIONS[name.toLowerCase()]) {
        fail(line, `label name is a mnemonic: ${name}`);
      }
      if (labels.has(name)) fail(line, `duplicate label: ${name}`);
      labels.set(name, address);
      text = rest.trim();
      if (!text) continue;
    }

    const [, head, operand = ""] = /^(\S+)(?:\s+(.*\S))?\s*$/.exec(text);
    const mnemonic = head.toLowerCase();

    if (mnemonic === ".byte") {
      const values = operand.split(/[\s,]+/).filter(Boolean);
      if (values.length === 0) fail(line, ".byte needs at least one value");
      items.push({ line, address, mnemonic, operand: values });
      address += values.length;
      continue;
    }

    const instruction = INSTRUCTIONS[mnemonic];
    if (!instruction) fail(line, `unknown instruction: ${head}`);
    const kind = instruction[1];
    if (kind === "none" && operand) {
      fail(line, `${mnemonic} takes no operand, got: ${operand}`);
    }
    if (kind !== "none" && !operand) {
      fail(line, `${mnemonic} needs an operand`);
    }
    if (kind !== "none" && /\s/.test(operand) && !/^'(\\.|[^\\'])'$/.test(operand)) {
      fail(line, `${mnemonic} takes one operand, got: ${operand}`);
    }
    items.push({ line, address, mnemonic, operand });
    address += 1 + OPERAND_SIZE[kind];
  }

  // Pass 2: encode.
  const bytes = [];
  for (const item of items) {
    const { line, mnemonic, operand } = item;
    if (mnemonic === ".byte") {
      for (const token of operand) {
        const value = checkRange(parseNumber(token, line), -128, 255, line, ".byte value");
        bytes.push(value & 0xff);
      }
      continue;
    }

    const [opcode, kind] = INSTRUCTIONS[mnemonic];
    bytes.push(opcode);
    if (kind === "none") continue;

    if (kind === "i8") {
      const value = checkRange(parseNumber(operand, line), -128, 127, line, "push8 operand");
      bytes.push(value & 0xff);
    } else if (kind === "i32") {
      const value = checkRange(
        parseNumber(operand, line),
        -2147483648,
        4294967295,
        line,
        "push32 operand",
      );
      bytes.push(value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, (value >> 24) & 0xff);
    } else {
      // jump / call: a label, or a raw number (offset for jumps, address
      // for call).
      let value;
      if (LABEL_RE.test(operand)) {
        if (!labels.has(operand)) fail(line, `undefined label: ${operand}`);
        const target = labels.get(operand);
        value = kind === "jump" ? target - (item.address + 3) : target;
      } else {
        value = parseNumber(operand, line);
      }
      if (kind === "jump") {
        checkRange(value, -32768, 32767, line, "jump offset");
      } else {
        checkRange(value, 0, 65535, line, "call address");
      }
      bytes.push(value & 0xff, (value >> 8) & 0xff);
    }
  }
  return Uint8Array.from(bytes);
}

function main(argv) {
  const [input, output] = argv;
  if (!input || argv.length > 2) {
    console.error("usage: node tools/assembler.mjs <input.asm> [output.bin]");
    return 2;
  }
  let source;
  try {
    source = readFileSync(input, "utf8");
  } catch (error) {
    console.error(`assembler: cannot read ${input}: ${error.message}`);
    return 1;
  }
  let bytes;
  try {
    bytes = assemble(source);
  } catch (error) {
    console.error(`assembler: ${input}: ${error.message}`);
    return 1;
  }
  if (output) {
    writeFileSync(output, bytes);
  } else {
    console.log([...bytes].map((b) => b.toString(16).padStart(2, "0")).join(" "));
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
