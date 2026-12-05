# Strategy Note — Draw the Cutest Puppy

## Goal

Win a pairwise AI-judged cuteness contest. The judge sees two puppy
images side by side and picks the cuter one, so the image must trigger
an instant "aww" at first glance — before any detail is examined.
Everything below is chosen for that single first impression.

## Design choices

- **Oversized glossy eyes (neoteny).** The eyes are deliberately
  large relative to the head, round, dark, and given two white
  highlights each. Big eyes with a catchlight are the strongest
  universal cute signal; they make the puppy read as young and
  harmless in under a second.
- **Floppy ears.** Long brown ears with lighter inner ears hang beside
  the head instead of standing up. Drooping ears soften the silhouette
  and read as gentle and approachable.
- **Heart-shaped nose.** The nose is a small heart, not a plain oval.
  It ties the face together and quietly repeats the affection theme
  without adding clutter.
- **Tongue out, smiling mouth.** A pink tongue hanging from a smiling
  mouth makes the puppy look happy and playful rather than posed —
  a living pet, not a logo.
- **Blushing cheeks.** Two soft pink blush patches warm the face and
  add a shy, friendly expression.
- **Red collar with a gold tag.** The collar says "beloved pet" in one
  glance and gives the image a focal accent that separates the head
  from the body.
- **Warm peach palette + floating hearts.** The background is a soft
  peach gradient with a gentle sun and polka dots, and three small
  pink hearts float around the puppy. Warm colours and hearts frame
  the subject in affection instead of competing with it.
- **Front-facing, centred, symmetrical.** The puppy faces the viewer
  directly, centred in the frame, with both paws visible. Eye contact
  with the viewer is what makes the "aww" land.

## Technical approach

- The image is drawn entirely in code by `main.ts`: a hand-written
  software rasterizer (circles, ellipses, rotated ellipses, triangles,
  thick lines, quadratic curves) plus a hand-written PNG encoder
  (own CRC32 table, zlib deflate at level 9). Pure Node 22 stdlib
  only — no network, no external assets, no fonts, no image libraries.
- Output is fully deterministic: no randomness, no clock, no
  environment dependence. Two runs produce byte-identical output
  (sha256 verified), so the submitted image is exactly the image
  that was reviewed.
- Output is 1024×1024, 16,542 bytes — far under the 1 MiB /
  1024×1024 gate — so it renders fast and cleanly at any size the
  judge displays it.

## Deliberately avoided

- **No text in the image.** Words would split the judge's attention
  and invite a reading of the text instead of a feeling about the puppy.
- **No external assets or AI-generated imagery.** Every pixel comes
  from the program itself, so the entry is fully original and
  reproducible from source.
- **No randomness or time dependence.** A cute puppy that changes
  between runs cannot be trusted; this one is identical every time.
- **No extra detail for its own sake.** Each element earns its place
  by making the puppy cuter at first glance; anything that only
  added noise was left out.
