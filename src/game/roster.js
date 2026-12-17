import { enemyKind, waveComposition } from '../engine/rules.js';

export const roles = {
  grunt: { name: 'Piyade', wave: 1, tip: 'Masaya çıkar çıkmaz yakala ve kenara fırlat.' },
  runner: { name: 'Akıncı', wave: 2, tip: 'Hızlanmadan yakala veya önünü şok dalgasıyla kes.' },
  tank: { name: 'Ağır birlik', wave: 3, tip: 'Dayanıklıdır. Üzerine başka bir saldırgan fırlat.' },
  boss: { name: 'Dev', wave: 5, tip: 'Tutulamaz. Art arda dokun veya diğer askerleri üzerine fırlat.' },
};
const entries = [
  ['grunt', 'Mızrakçı', 'grunt', 'original'],
  ['runner', 'Gece avcısı', 'runner', 'original'],
  ['tank', 'Zırhlı şövalye', 'tank', 'original'],
  ['boss', 'Demir Dev', 'boss', 'original'],
  ['han', 'Han muhafızı', 'grunt', 'pole'],
  ['nile', 'Nil savaşçısı', 'grunt', 'blade'],
  ['persia', 'Pers kılıç ustası', 'grunt', 'blade'],
  ['desert', 'Çöl akıncısı', 'grunt', 'blade'],
  ['inferno', 'Kor hükümdarı', 'boss', 'wing'],
  ['azure', 'Gök şövalye', 'tank', 'great'],
  ['obsidian', 'Obsidyen lordu', 'boss', 'great'],
  ['ninja', 'Gece ninjası', 'runner', 'fist'],
  ['sylvan', 'Orman büyücüsü', 'grunt', 'magic'],
  ['dwarf', 'Cüce kral', 'boss', 'hammer'],
  ['north', 'Kuzeyli bey', 'tank', 'great'],
  ['jade', 'Zümrüt muhafız', 'runner', 'blade'],
  ['ember', 'Kızıl komutan', 'tank', 'paired'],
  ['plume', 'Sorguçlu şövalye', 'tank', 'fist'],
  ['shadow', 'Gölge ajanı', 'runner', 'fist'],
  ['sakura', 'Yeşim samuray', 'grunt', 'pole'],
  ['fjord', 'Fiyort savaşçısı', 'grunt', 'blade'],
  ['troll', 'Orman trolü', 'boss', 'hammer'],
  ['shaman', 'Goblin şaman', 'grunt', 'magic'],
  ['raj', 'Raca muhafızı', 'grunt', 'blade'],
  ['maasai', 'Masai mızrakçısı', 'runner', 'pole'],
  ['greenwood', 'Yeşil okçu', 'grunt', 'bow'],
  ['watch', 'Kale nöbetçisi', 'grunt', 'pole'],
  ['ogre', 'Dağ devi', 'boss', 'hammer'],
  ['sage', 'Gök bilgesi', 'grunt', 'sage'],
  ['janissary', 'Yeniçeri', 'grunt', 'great'],
  ['arena', 'Gladyatör', 'grunt', 'blade'],
  ['legion', 'Romalı lejyoner', 'tank', 'fist'],
  ['hunter', 'Yaban izcisi', 'runner', 'fist'],
  ['shogun', 'Kızıl samuray', 'tank', 'fist'],
  ['bonebow', 'Kemik okçu', 'runner', 'bow'],
  ['frost', 'Ayaz büyücüsü', 'grunt', 'magic'],
  ['corsair', 'Hayalet korsan', 'runner', 'blade'],
  ['sparta', 'Spartalı hoplit', 'tank', 'pole'],
  ['stalker', 'Vampir avcısı', 'runner', 'bow'],
  ['ronin', 'Gezgin ronin', 'runner', 'fist'],
  ['wolf', 'Kurt adam', 'runner', 'claw'],
  ['apprentice', 'Mor çırak', 'grunt', 'magic'],
  ['zulu', 'Zulu savaşçısı', 'grunt', 'blade'],
  ['countess', 'Gece kontesi', 'boss', 'spell'],
];

export const roster = Object.fromEntries(
  entries.map(([id, name, role, style]) => [id, { id, name, role, style }]),
);
export const byRole = Object.fromEntries(
  Object.keys(roles).map((role) => [role, Object.keys(roster).filter((id) => roster[id].role === role)]),
);

// Draw without replacement across wave boundaries. Only the appearance varies.
// The simulation still owns the timing, number, collisions and health of attackers.
export class Formation {
  constructor(random = Math.random) {
    this.random = random;
    this.first = {};
    this.restart();
  }
  restart() {
    this.bags = {};
    this.last = {};
    this.selected = this.first;
    this.first = {};
  }
  draw(role) {
    if (!this.bags[role]?.length) {
      const bag = (this.bags[role] = [...byRole[role]]);
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      const preferred = this.selected[role] ?? (!this.last[role] && role === 'grunt' ? 'grunt' : null);
      if (bag.includes(preferred)) bag.push(...bag.splice(bag.indexOf(preferred), 1));
      else if (bag.at(-1) === this.last[role]) bag.unshift(bag.pop());
      delete this.selected[role];
    }
    return (this.last[role] = this.bags[role].pop());
  }
  wave(n) {
    if (n === 1) this.restart();
    const { total } = waveComposition(n);
    return Array.from({ length: total }, (_, i) => this.draw(enemyKind(n, i, total)));
  }
}
