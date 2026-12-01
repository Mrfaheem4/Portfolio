/*
 * A concrete slab surface, generated — no photo. Three layers of SVG noise, each a greyscale
 * "darkening map" (1 = untouched, lower = darker), multiplied together:
 *
 *   mottling — large soft cloudy patches, the uneven cure of a poured slab
 *   patches  — mid-size blotches
 *   grain    — sandy grit
 *   pores    — sparse small dark pits (air holes)
 *
 * The result is applied with `mix-blend-mode: multiply`, so it only darkens: the light background
 * picks up the texture, black ink stays black, and there's no colour tint (all channels equal).
 *
 * `stitchTiles` makes the tile seamless; the browser rasterises it once and reuses it.
 * Tones were matched by eye against public/concrete.jpg.
 */

export const CONCRETE = {
  tile: 1000, // px; large enough that the mottling doesn't visibly repeat
  tone: 0.93, // overall darkening, equal on every channel so it greys without tinting (≈ #cdcdcd)
  // Large soft shapes are kept nearly flat on purpose: peripheral vision is most sensitive to big,
  // low-contrast blotches, so stronger mottling shows up as grey spots at the edge of your view
  // that vanish when you look at them. Fine grit and pores carry the concrete instead — they read
  // the same wherever you look.
  mottling: { frequency: 0.0026, octaves: 4, depth: 0.02 }, // depth: how dark the darkest patch gets
  patches: { frequency: 0.022, octaves: 3, depth: 0.01 }, // mid-size blotches between cloud and grit
  grain: { frequency: 0.75, octaves: 3, depth: 0.12 },
  pores: { frequency: 0.7, octaves: 1, depth: 0.2, rarity: 0.9 }, // rarity: higher = fewer pores
}

// Greyscale matrix: value = gain·R + offset, on all three channels; opaque.
const grey = (gain, offset) =>
  `${gain} 0 0 0 ${offset}  ${gain} 0 0 0 ${offset}  ${gain} 0 0 0 ${offset}  0 0 0 0 1`

export function concreteTextureURL({ tile, tone, mottling, patches, grain, pores } = CONCRETE) {
  // Noise sits around 0.5 (roughly 0.25–0.75). Map it so 0.5 → 1 − depth/2 and the spread fills the depth.
  const spread = (depth) => grey(depth * 2, 1 - depth * 1.5)

  // Pores: stretch the noise to fill 0–1 without clipping (it spans ~0.17–0.83), then keep only the
  // top slice as dark dots.
  const steps = 500
  const keep = Math.round(steps * pores.rarity)
  const poreTable = Array.from({ length: steps }, (_, i) => (i < keep ? 1 : 1 - pores.depth)).join(' ')

  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${tile}' height='${tile}'>
<filter id='c' x='0' y='0' width='100%' height='100%' color-interpolation-filters='sRGB'>
<feTurbulence type='fractalNoise' baseFrequency='${mottling.frequency}' numOctaves='${mottling.octaves}' seed='7' stitchTiles='stitch' result='m0'/>
<feColorMatrix in='m0' values='${grey(mottling.depth * 2 * tone, (1 - mottling.depth * 1.5) * tone)}' result='m'/>
<feTurbulence type='fractalNoise' baseFrequency='${patches.frequency}' numOctaves='${patches.octaves}' seed='5' stitchTiles='stitch' result='b0'/>
<feColorMatrix in='b0' values='${spread(patches.depth)}' result='b'/>
<feTurbulence type='fractalNoise' baseFrequency='${grain.frequency}' numOctaves='${grain.octaves}' seed='3' stitchTiles='stitch' result='g0'/>
<feColorMatrix in='g0' values='${spread(grain.depth)}' result='g'/>
<feTurbulence type='fractalNoise' baseFrequency='${pores.frequency}' numOctaves='${pores.octaves}' seed='11' stitchTiles='stitch' result='p0'/>
<feColorMatrix in='p0' values='${grey(1.5, -0.25)}' result='p1'/>
<feComponentTransfer in='p1' result='p'>
<feFuncR type='discrete' tableValues='${poreTable}'/>
<feFuncG type='discrete' tableValues='${poreTable}'/>
<feFuncB type='discrete' tableValues='${poreTable}'/>
</feComponentTransfer>
<feBlend in='m' in2='b' mode='multiply' result='mb'/>
<feBlend in='mb' in2='g' mode='multiply' result='mbg'/>
<feBlend in='mbg' in2='p' mode='multiply'/>
</filter>
<rect width='100%' height='100%' filter='url(#c)'/>
</svg>`

  return `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/\n/g, ''))}")`
}
