import { roster } from './roster.js';
// Only implemented mechanics are advertised. Class balance and original melee
// attack windows are retained; ranged units release a visible projectile.
const ranged = Object.freeze({
  greenwood: ['arrow', .49, 'Uzaktan ok atar. Okunu göndermeden yakala.'],
  bonebow: ['arrow', .46, 'Uzaktan ok atar; hızlı yaklaşır.'],
  stalker: ['arrow', .48, 'Uzaktan ok atar.'],
  sylvan: ['arcane', .45, 'Uzaktan büyü mermisi gönderir.'],
  shaman: ['arcane', .43, 'Uzaktan büyü mermisi gönderir.'],
  frost: ['ice', .46, 'Uzaktan buz mermisi gönderir.'],
  apprentice: ['arcane', .42, 'Uzaktan büyü mermisi gönderir.'],
  sage: ['arcane', .47, 'Uzaktan büyü mermisi gönderir.'],
  inferno: ['fire', .49, 'Uzaktan alev mermisi gönderir.'],
  countess: ['arcane', .46, 'Uzaktan büyü mermisi gönderir.'],
});
export const combatProfiles = Object.freeze(Object.fromEntries(Object.values(roster).map(unit => {
  const data = ranged[unit.id];
  return [unit.id, Object.freeze({ id: unit.id, role: unit.role,
    projectile: data?.[0] ?? null, range: data?.[1] ?? (unit.role === 'boss' ? .31 : .27),
    tip: data?.[2] ?? null })];
})));
export const combatProfile = id => combatProfiles[id] ?? combatProfiles.grunt;
