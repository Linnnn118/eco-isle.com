(() => {
  const facade = 'M-9.1,.18 -7.85,-88.5 8.15,-89.1 7.02,.18Z M-5.84,-86.65 5.75,-87.07 3.7,-76.7 -3.46,-76.4Z';
  const paint = ['#e0d3ad','#b9cec3','#7fa5aa','#65929e','#9eb6b8','#cbd8c6','#decca5','#6e9198'];
  const strokes = [];
  for (let y = -86, row = 0; y < -1; y += 1.55, row++) {
    for (let bay = 0; bay < 8; bay++) {
      const x = -8 + bay * 1.83 + ((row * 7 + bay * 3) % 7) * .077;
      const width = .85 + ((row * 3 + bay * 5) % 13) * .075;
      const color = paint[(row * 11 + bay * 3 + Math.floor(row / 7)) % paint.length];
      strokes.push(`<path d="M${x} ${y} q${width * .39} -.12 ${width} -.15 l-.11 .96 q-.43 .22 ${.11-width} .2z" fill="${color}" opacity="${.36 + ((row + bay) % 5)*.11}"/>`);
    }
  }
  (window.shanghaiLandmarks ||= {}).financial = {markup: `
    <defs>
      <clipPath id="swfc-wall"><path d="${facade}" clip-rule="evenodd"/></clipPath>
      <linearGradient id="swfc-blue" x2="100%" y2="9%"><stop stop-color="#ded7bf"/><stop offset=".22" stop-color="#adc6bc"/><stop offset=".68" stop-color="#87afb4"/><stop offset="1" stop-color="#608b99"/></linearGradient>
      <linearGradient id="swfc-side" x1="10%" x2="90%" y2="70%"><stop stop-color="#8daed0"/><stop offset=".33" stop-color="#648e9a"/><stop offset="1" stop-color="#536e79"/></linearGradient>
    </defs>
    <ellipse cx="1.2" cy=".5" rx="11.3" ry="2.5" fill="#5c716661"/>
    <path d="M8.15,-89.1 10.17,-90.43 9.18,-1.67 7.02,.18Z" fill="url(#swfc-side)"/>
    <path d="M-7.85,-88.5 -5.6,-89.77 10.17,-90.43 8.15,-89.1Z" fill="#dbe0c8"/>
    <path d="${facade}" fill="url(#swfc-blue)" fill-rule="evenodd"/>
    <g clip-path="url(#swfc-wall)">
      ${strokes.join('')}
      <path d="M-7.61,-88.3 -3.07,-58.8 -.65,-29.2 2.2,.2 H-8.2Z" fill="#f0d8aa" opacity=".22"/>
      <path d="M7.95,-87.75 5.03,-57.53 3.01,-25.1 3.38,-.25 H7.45Z" fill="#608c97" opacity=".29"/>
      <path d="M-6.7,-72.3 -4.63,-46.92 -3.1,-19.12 -.54,-1.45 M6.6,-72.17 4.52,-47.32 2.9,-23.6 2.2,-1.5" fill="none" stroke="#d9d8bd" stroke-width=".43" opacity=".72"/>
      <path d="M-5.94,-62.1 Q-4.51,-41.6 -1.62,-16.6 M6.1,-54.2 Q5.72,-39.2 4.48,-33.6" fill="none" stroke="#f5dbb0" stroke-width=".38" opacity=".5"/>
    </g>
    <path d="M-5.84,-86.65 -3.46,-76.4 3.7,-76.7 4.01,-78.4 -2.01,-78.26 -4.12,-86.72Z" fill="#d1d4ba"/>
    <path d="M5.75,-87.07 3.7,-76.7 4.01,-78.4 6.45,-88.1Z" fill="#527d89"/>
    <path d="M-7.74,-88.09 8.03,-88.7 M-7.48,-87.29 -8.74,-.58" stroke="#eee2c4" fill="none" stroke-width=".44"/>
    <path d="M7.9,-83.1 L7.67,-68.1 M7.55,-65.1 L7.18,-47.2 M7.09,-43 L6.95,-21.4" fill="none" stroke="#aac3be" stroke-width=".35"/>
    <path d="M-9.33,-.3 6.95,-.28 9.21,-1.94 10,-1.68 7.3,.96 -9.55,.83Z" fill="#c7b498"/>
    <path d="M-2.55,.03 -2.2,-3.97 1.7,-4.12 2.33,.03Z" fill="#6a8c90"/>
    <path d="M-2.09,-3.63 1.74,-3.78 M-.29,-3.92 -.07,.13" stroke="#e5dbc2" stroke-width=".34"/>
  `};
})();
