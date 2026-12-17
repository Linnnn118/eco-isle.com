(() => {
  const levels = [
    [0,-15,8.1,7.4],[-15,-24,7.25,6.65],[-24,-33,6.45,5.8],
    [-33,-42,5.55,4.85],[-42,-49,4.6,3.95],[-49,-55,3.7,3.08],
    [-55,-60,2.8,2.25],[-60,-64,2.0,1.47]
  ];
  const tones = ['#d4cdb1','#90aca8','#acc0b3','#c3cbaf','#b5c7bb','#8da5a1'];
  const tiers = levels.map(([base,roof,lower,upper], tier) => {
    const marks = [];
    for (let y = roof + 1; y < base - 1; y += 1.75) {
      const width = upper + (lower - upper) * (y - roof) / (base - roof);
      for (let bay = 0; bay < 5; bay++) {
        const x = -width + .3 + bay * width * .375;
        const length = width * (.21 + .045 * ((bay + marks.length) % 3));
        marks.push(`<path d="M${x} ${y} l${length} -.1 -.16 .89 h${-length + .11}z" fill="${tones[(tier + bay + marks.length * 3) % tones.length]}" opacity=".77"/>`);
      }
    }
    return `
      <path d="M${-lower},${base} L${-upper},${roof} H${upper * .65} L${lower * .65},${base}Z" fill="url(#jinmao-face)"/>
      <path d="M${upper * .65},${roof} l${upper * .48},-.65 L${lower * 1.13},${base - .8} L${lower * .65},${base}Z" fill="url(#jinmao-side)"/>
      ${marks.join('')}
      <path d="M${-upper - .42},${roof+.2} l${upper*.2},-.96 H${upper*.98} L${upper*.68},${roof+.5}Z" fill="#e3d7b8"/>
      <path d="M${-upper+.12},${roof+.72} L${-lower+.45},${base-.4} M${upper*.57},${roof+.75} L${lower*.54},${base-.2}" stroke="#ede1bf" stroke-width=".32" opacity=".78"/>
      <path d="M${upper*.8},${roof+.9} L${lower*.85},${base-1.2}" stroke="#a4b7af" stroke-width=".32" opacity=".7"/>
    `;
  }).join('');
  (window.shanghaiLandmarks ||= {}).jinmao = {markup: `
    <defs>
      <linearGradient id="jinmao-face"><stop stop-color="#e0d8bc"/><stop offset=".38" stop-color="#c3c8ac"/><stop offset=".76" stop-color="#99aba2"/><stop offset="1" stop-color="#788f8b"/></linearGradient>
      <linearGradient id="jinmao-side"><stop stop-color="#91aaa5"/><stop offset="1" stop-color="#566e74"/></linearGradient>
    </defs>
    <ellipse cx="1.4" cy=".4" rx="9.4" ry="2.1" fill="#5e6d6366"/>
    ${tiers}
    <path d="M-1.7,-63.7 -1.02,-67 .22,-68.1 1.24,-66.9 1.73,-64Z" fill="#c2c4aa"/>
    <path d="M-.42,-67 .11,-73 .51,-67Z" fill="#8b9890"/>
    <path d="M-.13,-69.1 .09,-72.8" stroke="#f8e0bd" stroke-width=".25"/>
    <path d="M-8.1,.05 H7.1 L8.4,-.75 9.1,.05 7,1.2 -8,.94Z" fill="#c0aa8e"/>
    <path d="M-2.24,-.1 V-5.5 L-.15,-6.2 1.72,-5.4 V-.12Z" fill="#687e7d"/>
    <path d="M-1.91,-.15 V-5.37 L-.15,-5.91 1.55,-5.3" fill="none" stroke="#e4d3b0" stroke-width=".43"/>
  `};
})();
