






export const BIOME_FAUNA = {
  reef: {
    label: '珊瑚礁湖',
    mult: { common: 1.5, herring: 2.6, poison: 1.5, puffer: 1.4, swift: 0.7, armored: 0.5, eel: 0.25, angler: 0.2, elite: 0.7, rammer: 0.6, siphon: 1.1, herald: 0.9 },
  },
  ice: {
    label: '冰裂海峡',
    mult: { common: 1.1, herring: 1.0, poison: 0.3, puffer: 0.35, swift: 1.6, armored: 1.4, eel: 1.0, angler: 0.5, elite: 1.0, rammer: 1.2, siphon: 0.7, herald: 0.8 },
  },
  village: {
    label: '渔村浅滩',
    mult: { common: 1.5, herring: 1.7, poison: 1.4, puffer: 1.3, swift: 1.0, armored: 0.8, eel: 0.5, angler: 0.5, elite: 0.8, rammer: 0.9, siphon: 1.3, herald: 1.0 },
  },
  graveyard: {
    label: '沉船墓场',
    mult: { common: 1.1, herring: 0.9, poison: 0.8, puffer: 0.7, swift: 0.8, armored: 1.0, eel: 1.1, angler: 1.2, elite: 1.4, rammer: 1.1, siphon: 0.9, herald: 1.2 },
  },
  trench: {
    label: '深渊裂谷',
    mult: { common: 1.0, herring: 0.8, poison: 0.8, puffer: 1.3, swift: 0.8, armored: 1.1, eel: 1.1, angler: 1.1, elite: 1.4, rammer: 1.1, siphon: 1.2, herald: 0.8 },
  },
};



export const KIND_LOOK = {
  common:  { art: 'fishCommon',  scale: 1.00, span: 4.4, accent: '#8FD8C8', pose: 'flex' },
  swift:   { art: 'fishBarracuda', scale: 1.08, span: 7.8, accent: '#A8D8E0', pose: 'straight' },
  armored: { art: 'fishArmored', scale: 1.00, span: 5.2, accent: '#E8C27A', pose: 'heavy' },
  poison:  { art: 'fishPoison',  scale: 1.00, span: 5.2, accent: '#B8D47A', pose: 'bob' },
  puffer:  { art: 'fishPuffer',  scale: 1.10, span: 4.2, accent: '#E89A5C', pose: 'float' },
  eel:     { art: 'fishEel',     scale: 1.00, span: 7.4, accent: '#9FD8F0', pose: 'serpent' },
  angler:  { art: 'fishAngler',  scale: 1.10, span: 5.6, accent: '#F2C272', pose: 'drift' },
  herring: { art: 'fishHerring', scale: 1.00, span: 5.2, accent: '#D8E6E2', pose: 'dart' },
  elite:   { art: 'fishElite',   scale: 1.08, span: 5.0, accent: '#F2D28A', pose: 'heavy' },
  
  rammer:  { scale: 1.12, span: 4.6, accent: '#ffb07a', pose: 'straight' },
  siphon:  { scale: 1.05, span: 3.8, accent: '#9fe8ff', pose: 'float' },
  herald:  { scale: 1.05, span: 4.4, accent: '#b8f0a8', pose: 'serpent' },
};



export const KIND_ASPECT = {
  common: 220 / 135,
  swift: 260 / 108,
  armored: 260 / 169,
  poison: 260 / 195,
  puffer: 200 / 187,
  eel: 320 / 138,
  angler: 200 / 150,
  herring: 200 / 125,
  elite: 340 / 255,
  rammer: 2.0,
  siphon: 1.8,
  herald: 1.9,
};






export function bodyRadiusOf(kind, drawR, drawScale = 1) {
  const look = KIND_LOOK[kind];
  if (!look) return drawR;
  const aspect = KIND_ASPECT[kind] || 1.6;
  return drawR * look.span * drawScale / (2 * aspect);
}


export const TIER_BUDGET = {
  low:  { cap: 0.60, burst: 0.65, fx: 0 },
  mid:  { cap: 0.82, burst: 0.85, fx: 1 },
  high: { cap: 1.00, burst: 1.00, fx: 2 },
};
