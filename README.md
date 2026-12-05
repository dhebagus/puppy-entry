# Draw the Cutest Puppy

A program that draws ONE cute puppy entirely in code and writes it to
`/output/entry.png` (1024×1024 PNG, ≤ 1 MiB).

## What it draws

A cartoon puppy, front-facing and sitting, on a warm peach background:

- Big round glossy eyes with white highlights, raised eyebrows, and a
  light-brown forehead patch over one eye
- Floppy brown ears hanging beside the head, with lighter inner ears
- A heart-shaped nose, a smiling mouth, and a pink tongue hanging out
- Blushing cheeks, a red collar with a gold tag, two front paws with toes
- A wagging tail, a soft sun, polka dots, and three little floating hearts

## How it works

`main.ts` is a self-contained Node 22 program (pure stdlib: `node:fs`,
`node:zlib`, `node:path`, `node:crypto`). It has its own software
rasterizer — filled circles, ellipses, rotated ellipses, triangles, thick
lines and quadratic curves drawn pixel by pixel into an RGB buffer — and its
own PNG encoder (own CRC32 table + zlib deflate). No network, no external
assets, no randomness, no clock: two runs produce byte-identical output.

It also cleans stale `dossier.json` / `game/` / `screenshots/` outputs at
start (never the output directory itself) and fails loudly if the PNG would
exceed the competition gate (1 MiB / 1024×1024).

## Run

```sh
node main.ts
# WROTE /output/entry.png 1024x1024 <bytes> sha256=<hash>
```

Set `MAKEFUN_OUTPUT_DIR` to write somewhere else.
