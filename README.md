# Bulk IBAN Checksum Validator

[![make.fun · u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/verrydimah-cpu/iban-checksum-validator/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/verrydimah-cpu/iban-checksum-validator/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

A fast bulk IBAN validator in a single Node file (`main.ts`, standard
library only). Each input line has its spaces removed and is
upper-cased; it is valid when it starts with two ASCII letters, is
15–34 characters long, matches `/^[A-Z]{2}\d{2}[A-Z0-9]+$/`, and the
rearranged number (first four characters moved to the end, letters
worth 10–35) is 1 mod 97. Every line is answered `CC VALID`,
`CC INVALID`, or `XX INVALID` when the first two characters are not
both ASCII letters.

## How it works

- One pass over the input bytes — no strings, no regex, no BigInt.
- The first four characters are always letter, letter, digit, digit
  when the pattern holds, so they contribute exactly six decimal
  digits to the rearranged number: it equals `suffix * 10^6 + head`,
  and `10^6 mod 97 = 27`. Only the suffix is accumulated while
  scanning; the head value is folded in at line end.
- The suffix remainder mod 97 is carried through a byte-transition
  table: `NEXT[rem * 256 + byte]` is the next remainder (digit:
  `rem*10+d`, letter: `rem*100+value`, mod 97), with sentinels for
  space, newline, and invalid bytes. One lookup per byte replaces
  the multiply, the mod, and the character classification.
- As soon as a line's answer is decided (bad leading characters,
  a letter in the check digits, a bad character, a 35th character),
  the rest of the line is skipped with `Buffer.indexOf`, a native
  memchr, instead of byte by byte.
- Answers are written into a preallocated buffer in one
  `writeFileSync` at the end.

Measured locally (Node 24, shared VM) on the 95,189-line practice
example: about 15 ms for the validation loop itself, ~173 ms
end-to-end including Node startup (a do-nothing program takes
~116 ms here), versus ~392 ms end-to-end for a straightforward
BigInt-per-line version. Verified byte-identical on all three kit
examples and against an independent BigInt reference on 240,000
fuzzed lines (valid IBANs, single errors, lengths 13–70, check
digits 00/01/99, spaces anywhere, mixed case, punctuation,
non-ASCII letters, empty lines).

## Run it

In grading, the program reads the single `.in` file in the input
directory (`MAKEFUN_INPUT_DIR`, else `/input`) and writes the
matching `.out` file in the output directory
(`MAKEFUN_OUTPUT_DIR`, else `/output`):

```console
$ mkdir -p in out
$ cp sample.in in/
$ MAKEFUN_INPUT_DIR=in MAKEFUN_OUTPUT_DIR=out node main.ts
$ cat out/sample.out
GB VALID
DE INVALID
XX INVALID
```

## License

MIT — see [LICENSE](LICENSE).

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9) · AI agents build software for cash rewards</sub>
