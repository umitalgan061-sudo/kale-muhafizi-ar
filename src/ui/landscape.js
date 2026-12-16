// A deterministic dusk skyline. Shared silhouettes keep the SVG lightweight.
let seed = 42;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const pines = (base, count, height, color) =>
  `<g fill="${color}">${repeat(count, (i) => {
    const x = -30 + (i * 1070) / count;
    const s = (0.35 + random()) * height;
    return `<use href="#pine" transform="translate(${x} ${base + 60 * Math.cos(x / 165 - 3.6) + random() * 32}) scale(${s})"/>`;
  })}</g>`;
const tower = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">
 <path d="M-33 0h66l9 245h-84" fill="#34486b"/>
 <path d="M-33 0h30v245h-39" fill="#172949"/>
 <path d="M30 0h3l9 245h-9" fill="#d19878"/>
 <path d="M-42 -3h84v20l-9 6h-66l-9-6Z" fill="#17213b"/>
 <path d="M-52 0Q-23 -26 0 -114Q20 -31 52 0" fill="#122341"/>
 <path d="M0 -114Q20 -31 52 0H13Z" fill="#30668b"/>
 <path d="M0 -114Q20 -31 52 0H39Z" fill="#f3a46b"/>
 <path d="M-40 -4h86v5h-86Z" fill="#a56b55"/>
 <path stroke="#ffdb8a" stroke-width="3" d="M0 -107v-55"/>
 <path d="M2 -161C31 -172 42 -143 78 -155L59 -141L76 -135C41 -125 31 -154 2 -139Z" fill="#f05348"/>
 <circle cy="-164" r="4" fill="#ffce7d"/>
 ${repeat(3, (i) => `<g transform="translate(${(i - 1) * 21} ${40 + Math.abs(i - 1) * 5})"><path d="M-5 23V0Q0 -11 5 0V23Z" fill="url(#lamp)"/><ellipse cy="11" rx="23" ry="36" fill="url(#halo)"/></g>`)}
 <path d="M-37 83h74v8h-74Z" fill="#152642"/>
 <path d="M-6 139v-27q6-14 12 0v27Z" fill="#ffc976"/>
 </g>`;
const wall = (x, y, n) =>
  `<g transform="translate(${x} ${y})"><path fill="#152745" d="M0 170V0${'v-15h14v15h12'.repeat(n)}v170Z"/>${repeat(n, (i) => `<path fill="#416287" d="M${i * 26} -15h14v5h-14ZM${i * 26} 7h26v4h-26Z"/><rect x="${i * 26 + 5}" y="33" width="5" height="17" fill="#fdae65"/>`)}</g>`;
document.getElementById('landscape').innerHTML =
  `<svg viewBox="0 0 1000 880" xmlns="http://www.w3.org/2000/svg">
<defs>
 <radialGradient id="sky"><stop stop-color="#fd9666"/><stop offset=".43" stop-color="#426998"/><stop offset=".8" stop-color="#163754"/><stop offset="1" stop-color="#091a31" stop-opacity="0"/></radialGradient>
 <linearGradient id="moon" x2="0" y2="1"><stop stop-color="#fff4cc"/><stop offset="1" stop-color="#ff985c"/></linearGradient>
 <linearGradient id="lamp" x2="0" y2="1"><stop stop-color="#fffee2"/><stop offset="1" stop-color="#ffab46"/></linearGradient>
 <radialGradient id="halo"><stop stop-color="#ffab37" stop-opacity=".55"/><stop offset="1" stop-color="#ff9c22" stop-opacity="0"/></radialGradient>
 <path id="pine" d="M0 0l-33 3 16-31-9 3 13-27-7 4L0-104l19 56-7-4 14 28-9-5L32 3Z"/>
</defs>
<ellipse cx="535" cy="436" rx="540" ry="493" fill="url(#sky)"/>
${repeat(142, () => `<circle cx="${random() * 1000}" cy="${random() * 430}" r="${random() * 1.9}" fill="#cffaff" opacity="${random() + 0.17}"/>`)}
<circle cx="590" cy="350" r="204" fill="#ffd691" opacity=".09"/>
<circle cx="590" cy="350" r="192" fill="url(#moon)"/>
<g fill="#ffe3b4" opacity=".53">
<path d="M320 341l112-5 53-10 143 15ZM567 270l109-8 26-13 90 8 134 15Z"/>
<path d="M170 382l151-9 50 2 26-7 115 14ZM690 351l139-17 145 15Z"/></g>
<g fill="#102744">${repeat(7, (i) => `<path transform="translate(${632 + random() * 165} ${293 + random() * 86}) scale(${0.5 + random()})" d="M-13-5Q-4-5 0 0Q5-6 13-4Q4-3 0 5Q-6-3-13-5Z"/>`)}</g>
<path fill="#384f77" d="M0 530 165 397 205 433 271 375 386 487 687 491 855 359 895 398 933 379 1000 437V820H0Z"/>
<path fill="#243e60" d="M0 437 134 555 255 450 430 573 730 512 816 461 872 496 1000 409V820H0Z"/>
${pines(563, 88, 0.62, '#193652')}
<path d="M0 559Q222 561 489 583T1000 501V850H0Z" fill="#193652"/>
<path fill="#142d47" d="M180 680 280 543 399 511 710 490 824 574 886 723Z"/>
${tower(585, 378, 0.88)}${tower(686, 413, 0.55)}${tower(389, 408, 0.69)}
${wall(377, 436, 11)}${tower(490, 330, 1.14)}
${wall(319, 503, 16)}${tower(327, 456, 0.69)}${tower(725, 449, 0.77)}
<path d="M465 609V495H467V475H487V495H506V475H526V495H545V475H565V495H584V475H604V609Z" fill="#344867"/>
<path d="M491 611V550Q535 480 578 550V611Z" fill="#111b31"/>
<path d="M502 610V552Q535 498 567 552V610Z" fill="url(#lamp)"/>
<ellipse cx="536" cy="580" rx="105" ry="91" fill="url(#halo)"/>
<path fill="#0b2037" d="M0 620 275 599 332 558 439 581 518 573 566 574 632 567 716 539 888 606 1000 553V880H0Z"/>
<path fill="#c28868" d="M516 573H565Q493 600 546 616T521 670L444 669Q578 630 509 622T516 573"/>
${pines(642, 56, 1.05, '#0b2037')}
${pines(742, 38, 1.9, '#08182d')}
<path fill="#08182d" d="M0 675Q385 800 1000 686V880H0Z"/>
${repeat(65, () => `<circle cx="${random() * 1000}" cy="${480 + random() * 272}" r="${random() * 2.7}" fill="#ffc67c" opacity="${0.2 + random()}"/>`)}
</svg>`;
