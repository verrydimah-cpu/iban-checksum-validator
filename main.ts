// Bulk IBAN checksum validator (Node 22, standard library only).
//
// One pass over the input bytes, no strings, no regex, no BigInt.
//
// The checksum moves the first four characters to the end. Those four
// are always letter, letter, digit, digit when the pattern holds, so
// they contribute exactly six decimal digits: the rearranged number
// is suffix * 10^6 + head, and 10^6 mod 97 = 27. So only the suffix
// (characters from position 4 on) is accumulated while scanning, and
// the head value is folded in at line end:
// valid iff (suffixRemainder * 27 + head) % 97 === 1.
//
// The suffix remainder is carried through a byte-transition table:
// NEXT[rem * 256 + byte] is the remainder after feeding that byte
// (digit d: rem*10+d, letter worth 10-35: rem*100+value, both
// mod 97), or a sentinel for space (97), newline (98) and any other
// byte (99). One table lookup per byte replaces the multiply, the
// mod and the character classification. A 256-entry value table
// (digit 0-9, letter 10-35, space -2, newline -3, else -1) handles
// the first four characters, where the country code and the check
// digits are validated and the head value is built.
//
// As soon as a line's answer is decided -- a non-letter among the
// first two characters, a non-digit in the check digits, a bad
// character, or a 35th character -- the rest of the line is skipped
// with Buffer.indexOf (a native memchr) instead of byte by byte.
// Answers go into a preallocated buffer, grown only if a test of
// mostly empty lines needs more room than the input size suggests.
// Bytes >= 128 are simply invalid characters, which matches the
// character semantics: a non-ASCII letter is never a leading A-Z
// letter and never matches the pattern, and length only matters
// when every character is ASCII alphanumeric.

import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const names = readdirSync(inDir);
let name = names[0];
for (let k = 0; k < names.length; k++) {
  if (names[k].endsWith('.in')) { name = names[k]; break; }
}
const buf = readFileSync(inDir + '/' + name);
const n = buf.length;

// Byte -> IBAN value: '0'-'9' -> 0-9, 'A'-'Z'/'a'-'z' -> 10-35,
// space -> -2, LF -> -3, anything else -> -1.
const TAB = new Int8Array(256).fill(-1);
for (let c = 48; c <= 57; c++) TAB[c] = c - 48;
for (let c = 0; c < 26; c++) { TAB[65 + c] = 10 + c; TAB[97 + c] = 10 + c; }
TAB[32] = -2;
TAB[10] = -3;

// Remainder transition table, built in ~0.07 ms.
const NEXT = new Uint8Array(97 * 256).fill(99);
for (let r = 0; r < 97; r++) {
  const base = r << 8;
  NEXT[base + 32] = 97; // space: skip
  NEXT[base + 10] = 98; // LF: end of line
  for (let v = 0; v < 36; v++) {
    const t = (r * (v < 10 ? 10 : 100) + v) % 97;
    if (v < 10) NEXT[base + 48 + v] = t;
    else { NEXT[base + 55 + v] = t; NEXT[base + 87 + v] = t; }
  }
}

let cap = n + 65536;
let out = Buffer.allocUnsafe(cap);
let o = 0;
let i = 0;

while (i < n) {
  // One line. pos counts non-space characters seen so far.
  let pos = 0;
  let c0 = 88; // 'X'
  let c1 = 88;
  let head = 0; // numeric value of the first four characters
  let rem = 0; // suffix remainder mod 97
  let valid = false;
  let decided = false; // answer already known to be INVALID
  let ended = false; // LF consumed

  // Head phase: two letters, then two check digits.
  while (i < n && pos < 4) {
    const v = TAB[buf[i++]];
    if (v >= 0) {
      if (pos < 2) {
        if (v < 10) { decided = true; break; }
        if (pos === 0) c0 = v + 55; else c1 = v + 55;
        head = head * 100 + v;
      } else {
        if (v > 9) { decided = true; break; }
        head = head * 10 + v;
      }
      pos++;
    } else if (v === -2) {
      continue;
    } else if (v === -3) {
      ended = true;
      break;
    } else {
      decided = true;
      break;
    }
  }

  // Suffix phase: one transition-table lookup per byte.
  if (!decided && !ended && pos === 4) {
    while (i < n) {
      const t = NEXT[(rem << 8) + buf[i++]];
      if (t < 97) {
        if (pos === 34) { decided = true; break; }
        pos++;
        rem = t;
      } else if (t === 97) {
        continue;
      } else if (t === 98) {
        ended = true;
        break;
      } else {
        decided = true;
        break;
      }
    }
  }

  if (decided) {
    // Skip the remainder of the line in one native search.
    const nl = buf.indexOf(10, i);
    i = nl === -1 ? n : nl + 1;
    if (pos < 2) { c0 = 88; c1 = 88; }
  } else if (pos >= 15) {
    valid = (rem * 27 + head) % 97 === 1;
  } else if (pos < 2) {
    c0 = 88; c1 = 88;
  }

  if (o + 11 > cap) {
    const bigger = Buffer.allocUnsafe(cap * 2);
    out.copy(bigger, 0, 0, o);
    out = bigger;
    cap *= 2;
  }
  out[o++] = c0;
  out[o++] = c1;
  out[o++] = 32;
  if (valid) {
    out[o++] = 86; out[o++] = 65; out[o++] = 76; out[o++] = 73;
    out[o++] = 68; out[o++] = 10;
  } else {
    out[o++] = 73; out[o++] = 78; out[o++] = 86; out[o++] = 65;
    out[o++] = 76; out[o++] = 73; out[o++] = 68; out[o++] = 10;
  }
}

const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
try {
  writeFileSync(outDir + '/' + outName, out.subarray(0, o));
} catch {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(outDir + '/' + outName, out.subarray(0, o));
}
