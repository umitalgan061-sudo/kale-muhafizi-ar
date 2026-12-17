import { roster } from './roster.js';
// Only implemented mechanics are advertised. Class balance and original melee
// attack windows are retained; ranged units release a visible projectile.
const ranged = Object.freeze({
  greenwood: ['arrow', .49, 'Uzaktan ok atar. Okunu göndermeden yakala.'],
  bonebow: ['arrow', .46, 'Uzaktan ok atar; hızlı yaklaşır.'],
  stalker: ['arrow', .48, 'Uzaktan ok atar.'],
  sylvan: ['wind', .45, 'Rüzgâr mermisi gönderir; geri yansıtıldığında düşmanı savurur.'],
  shaman: ['poison', .43, 'Zehir mermisi zamanla hasar verir.'],
  frost: ['ice', .46, 'Buz mermisi yavaşlatır; tekrarlanan isabet kısa süre dondurur.'],
  apprentice: ['arcane', .42, 'Uzaktan büyü mermisi gönderir.'],
  sage: ['lightning', .47, 'Yıldırım enerji azaltır; yansıtıldığında yakındaki birliklere sıçrar.'],
  inferno: ['fire', .49, 'Alev mermisi zamanla yanma hasarı verir.'],
  countess: ['dark', .46, 'Karanlık büyü yenilenmeyi zayıflatır.'],
});
// [health multiplier, speed multiplier, damage multiplier, mass multiplier, armor reduction, melee reach]
const variants = {
 han:[1.08,.95,1.05,1.15,.06,.29], nile:[.96,1.1,1, .9,0,.27],
 persia:[1,1.06,1.08,1,.03,.28], desert:[.9,1.2,.95,.82,0,.26],
 inferno:[.94,1.05,1.06,1.2,.03,.49], azure:[1.1,.92,1.1,1.3,.1,.29],
 obsidian:[1.12,.88,1.04,1.35,.12,.32], ninja:[.84,1.14,1.04,.75,0,.25],
 sylvan:[.88,1.02,1,.8,0,.45], dwarf:[1.06,.9,1.16,1.5,.08,.32],
 north:[1.05,.95,1.08,1.25,.07,.29], jade:[.99,1.05,1.07,1,.05,.27],
 ember:[.99,1.07,1.1,1.15,.06,.28], plume:[1.04,.98,.98,1.2,.11,.27],
 shadow:[.9,1.16,.95,.8,0,.25], sakura:[1,1.03,1.08,1,.04,.3],
 fjord:[1.1,.93,1.08,1.15,.04,.27], troll:[1.15,.92,1.05,1.45,.04,.33],
 shaman:[.91,.98,1.02,.85,0,.43], raj:[1.03,1,1.04,1.1,.04,.28],
 maasai:[.97,1.05,1.08,.94,0,.31], greenwood:[.86,1.05,.98,.8,0,.49],
 watch:[1.08,.94,1,1.12,.06,.3], ogre:[1.1,.86,1.18,1.6,.05,.34],
 sage:[.93,.94,1.06,.9,.02,.47], janissary:[1.03,1.02,1.1,1.12,.04,.29],
 arena:[1.06,1.04,1.03,1.1,.05,.27], legion:[1.1,.9,1,1.35,.12,.27],
 hunter:[.94,1.1,1.04,.85,0,.26], shogun:[1.03,1.05,1.08,1.2,.08,.28],
 bonebow:[.9,1.08,.96,.82,0,.46], frost:[.9,.95,1.05,.88,.02,.46],
 corsair:[.97,1.07,1.06,.95,.02,.27], sparta:[1.08,.92,1.07,1.3,.1,.31],
 stalker:[.95,1.02,1.06,.91,.03,.48], ronin:[.98,1.09,1.05,.92,.02,.26],
 wolf:[1.1,1.12,1.08,1.15,.02,.26], apprentice:[.85,1.08,.94,.78,0,.42],
 zulu:[.97,1.11,1.06,.92,0,.28], countess:[.98,1.05,1.02,1.05,.04,.46],
};
export const combatProfiles = Object.freeze(Object.fromEntries(Object.values(roster).map(unit => {
  const data = ranged[unit.id];
  const [health,speed,damage,mass,armor,reach] = variants[unit.id] ?? [1,1,1,1,0,unit.role==='boss'?.31:.27];
  return [unit.id, Object.freeze({ id: unit.id, role: unit.role, health,speed,damage,mass,armor,
    projectile: data?.[0] ?? null, range: data?.[1] ?? reach,
    tip: data?.[2] ?? null })];
})));
export const combatProfile = id => combatProfiles[id] ?? combatProfiles.grunt;
