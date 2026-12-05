/**
 * The palette, from design/ART_DIRECTION.md. Colours are chosen as a set for dawn light: warm
 * key light, cool blue-violet shadow, greens that lean blue in shade and gold in sun. Add a colour
 * here, with a reason, rather than inlining one in a mesh.
 */
export const PALETTE = {
  skyTop: 0x3a4c80,
  skyHorizon: 0xf7bf94,
  sunGlow: 0xffd9a0,
  fog: 0xd8b597,
  sun: 0xffcf96,
  ambientSky: 0x9fb2dc,
  ambientGround: 0x4a3b2c,

  grass: 0x5a7140,
  grassLight: 0x8a9a52,
  // Ground patches (#44): gold straw on dry rises, deep lush green where the ground holds water.
  grassDry: 0xa38d45,
  grassDamp: 0x4f7f45,
  earth: 0x7b6347,
  // Darker, damper soil mixed into worn and low-lying earth so it is not one flat fill.
  earthDark: 0x5e4a36,
  // Pale, sun-bleached dust in the trodden middle of a path; balances earthDark.
  earthDust: 0xa2825a,
  rock: 0x7e786d,
  rockDark: 0x5c5852,
  moss: 0x6f8a45,

  bark: 0x4b3a2c,
  barkOld: 0x5d4a3a,
  leafDeep: 0x2c4634,
  leaf: 0x3d5c38,
  leafSun: 0x6b8444,
  needle: 0x2a4238,

  wood: 0x8a6440,
  woodDark: 0x5a3f28,
  stone: 0x8b867b,
  stoneCarve: 0xb7d0e8,

  water: 0x3f6f78,
  lantern: 0xffb347,
  lanternLight: 0xffc070,

  // Characters
  skin: 0xe0ad84,
  // The player's coat: undyed slate-blue wool, a coast child's working coat (never Link's green).
  tunic: 0x4a5a70,
  tunicDark: 0x323d4c,
  hair: 0x4a3020,
  // The keeper: undyed oatmeal wool and a peat-brown hood, a grown working figure (not a child).
  keeperCoat: 0xb3a27e,
  keeperHood: 0x765a42,
  brass: 0xc4a04e,
  briar: 0x2f2a22,
  briarThorn: 0x5b4632,
  briarEye: 0xffa23a,
  briarEyeAngry: 0xff4a1c,
  shadowFigure: 0x141826,
} as const;
