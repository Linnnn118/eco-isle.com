(() => {
  const shell = 'M-11,-1 C-10.2,-15 -8.3,-31 -7.5,-45 C-6.6,-62 -7.6,-77 -5.8,-93 L-4.5,-104 Q-1.5,-108 2.5,-108 C6.6,-101 7.6,-86 8.4,-75 C9,-58 10.4,-39 10.2,-25 L10,0 Q-1.1,2.4 -11,-1Z';
  const swatches=['#eae5cf','#b7cac1','#94b0aa','#719ca4','#497481','#a8bbc5','#d2c7a5','#729088'];
  const marks = new Map();
  for (let floor=0; floor<58; floor++) {
    const y = -2-floor*1.78;
    for (let bay=0; bay<8; bay++) {
      const seed = (floor*157+bay*173+floor*bay*109)%401;
      const x = -11.4+bay*3+(seed%15)*.052;
      const t = .5+.5*Math.sin(floor*.075-.7);
      const rise = (bay-3.5)*t*.28;
      const w = .55+seed%13*.165;
      const h = .15+seed%7*.119;
      const color = swatches[(seed+bay*3+Math.floor(floor/7))%swatches.length];
      const shade=color+(seed%9<4?'77':'b0');
      const path=`M${x.toFixed(2)} ${(y+rise).toFixed(2)} q${(w*.48).toFixed(2)} ${(-h).toFixed(2)} ${w.toFixed(2)} -.07 l-.22 ${h.toFixed(2)} q${(-w*.54).toFixed(2)} .18 ${(-w+.22).toFixed(2)} -.12Z`;
      marks.set(shade,(marks.get(shade)||'')+path);
    }
  }
  (window.shanghaiLandmarks ||= {}).tower = {markup: `
    <defs>
      <linearGradient id="shtower-glass" x2="1" y2=".19">
        <stop stop-color="#ede2c7"/><stop offset=".22" stop-color="#c6cdbc"/>
        <stop offset=".54" stop-color="#8ba9a8"/><stop offset=".8" stop-color="#567d88"/>
        <stop offset="1" stop-color="#76959c"/>
      </linearGradient>
      <linearGradient id="shtower-fold" x1=".18" y1="0" x2=".68" y2="1">
        <stop stop-color="#f5ecd4"/><stop offset=".34" stop-color="#c1cec1"/>
        <stop offset=".65" stop-color="#869e9f"/><stop offset="1" stop-color="#517985"/>
      </linearGradient>
      <clipPath id="shtower-clip"><path d="${shell}"/></clipPath>
    </defs>
    <path d="M-11 -.8Q-2 1.8 10 -.7L12 1Q4 4 -10 2.4Z" fill="#556d64" opacity=".55"/>
    <path d="${shell}" fill="url(#shtower-glass)" stroke="#879b91" stroke-width=".38"/>
    <g clip-path="url(#shtower-clip)">
      <path d="M-9.7 -3C-5 -27 2 -51 1 -72Q1 -93 -4.5 -105L2.5 -108Q8 -101 7.5 -85C7 -62 1 -39 .5 -20L-.3 2Z" fill="url(#shtower-fold)" opacity=".76"/>
      <path d="M9.8 .5L4.5 1C3 -23 7 -41 7.5 -55Q9 -88 2.5 -108L12 -91Z" fill="#386575" opacity=".42"/>
      ${Array.from(marks, ([fill,d])=>`<path d="${d}" fill="${fill}"/>`).join('')}
      <path d="M-11 -7Q-4 -4 .1 -7T10 -10M-10 -20Q-3 -17 2 -20T11 -23M-9 -33Q-1 -29 3 -33T11 -37M-8 -46Q-1 -43 5 -47T10 -49M-7 -59Q0 -57 5 -60L9 -62M-7 -73Q0 -70 6 -74L8.5 -76M-7 -87Q0 -84 5 -88L7 -90M-6 -98Q-.2 -96 4 -99L6 -100" fill="none" stroke="#e0dec6" stroke-width=".48" opacity=".6"/>
      <path d="M-9.7 -2C-7 -24 -7.5 -42 -6.4 -58S-7.5 -88 -4.8 -102" fill="none" stroke="#fbefcf" stroke-width=".9" stroke-linecap="round" opacity=".78"/>
      <path d="M-5 -103Q-.5 -107.5 2.5 -107L5 -103Q.4 -105 -4 -101.8Z" fill="#f1e5cd"/>
      <path d="M-.4 -2Q3 -7 6 -5.8L6 .4Z" fill="#587984"/>
      <path d="M-8 -.8L-8 -4L-5.5 -5L-4.5 -.4M-2.5 -.1V-3.8L.3 -4V.1" fill="none" stroke="#d4d2b4" stroke-width=".62"/>
    </g>
      <path d="M-1.5 -108L-1.2 -109.6L.05 -109.9L.6 -108.2Z" fill="#d4bf9a"/>`};
})();
