(window.shanghaiLandmarks ||= {}).pearl = {
  markup: `
    <defs>
      <linearGradient id="pearl-concrete" x2="1" y2=".3" gradientUnits="objectBoundingBox">
        <stop stop-color="#f0dfb7"/><stop offset=".38" stop-color="#c69e7b"/><stop offset="1" stop-color="#796f68"/>
      </linearGradient>
      <radialGradient id="pearl-glass" cx=".32" cy=".27" r=".77">
        <stop stop-color="#f6d6c2"/><stop offset=".3" stop-color="#dca2a3"/>
        <stop offset=".63" stop-color="#b86f84"/><stop offset="1" stop-color="#795166"/>
      </radialGradient>
      <linearGradient id="pearl-terrace" x2="0" y2="1">
        <stop stop-color="#fae9c5"/><stop offset="1" stop-color="#9e8f67"/>
      </linearGradient>
    </defs>
    <path d="M-12,0 Q-10,-3 0,-3 Q9,-3 13,0 Q9,3 -4,3Z" fill="#655b42" opacity=".24"/>
    <path d="M-11,0 V-2 L-6,-4 L6,-4 L11,-2 V0 Q0,2 -11,0Z" fill="url(#pearl-terrace)" stroke="#c6a775" stroke-width=".35"/>
    <path d="M-10,-1 L-3.3,-29 L-.6,-27 L-7.6,-1Z M7.7,-1 L2,-27 L4.1,-30 L10,-1Z" fill="url(#pearl-concrete)"/>
    <path d="M-8.9,-1 L-2.3,-25 M7.8,-2 L3,-24" fill="none" stroke="#f5e7c5" stroke-width=".66"/>
    <path d="M-3.4,-2 L-1.95,-74 L1.8,-74 L3.8,-2Z" fill="url(#pearl-concrete)" stroke="#a08f73" stroke-width=".26"/>
    <path d="M-1.7,-18 L-1.15,-73 M.6,-21 L.75,-72 M-2.55,-4 L-1.95,-15" fill="none" stroke="#f5dfbe" stroke-width=".55" opacity=".9"/>
    <path d="M-2.7,-41 L2.25,-40.6 L2.42,-38.9 L-2.74,-39.3Z M-2.3,-53.5 L2.1,-53.15 L2.13,-51.9 L-2.34,-52.2Z" fill="#b88474"/>
    <path d="M-2.7,-43.4 L1.9,-43.1 M-2.4,-49.5 L1.82,-49.3 M-2.5,-57 L1.5,-56.8 M-2.8,-35 L2,-34.8" stroke="#f5d6a9" stroke-width=".65"/>
    <path d="M-.95,-69 L-.55,-89 L.2,-94 L.61,-88.6 L1.25,-69Z" fill="#ac7d6a"/>
    <path d="M-.53,-70 L-.13,-90" stroke="#ead3ad" stroke-width=".42"/>
    <path d="M-.8,-83.4 L.43,-83.3 L.47,-81.8 L-.81,-81.8Z M-.96,-77.4 L.6,-77.3 L.7,-75.9 L-.97,-76Z" fill="#8c565b"/>
    <path d="M-3.4,-76.3 Q-2.2,-78.5 .4,-78.3 Q3.45,-78 3.55,-75.45 Q2.8,-73.3 .4,-73.2 Q-2.6,-72.9 -3.4,-76.3Z" fill="url(#pearl-glass)"/>
    <path d="M-2.5,-76.8 Q-1.6,-77.8 0,-77.7" stroke="#f1c3ac" stroke-width=".55" fill="none"/>
    <path d="M-6,-60.1 Q-5.7,-66.4 -.7,-67.05 Q4.25,-67.1 6.3,-63.2 Q8.32,-58.6 4.2,-55.9 Q1.1,-53.65 -3.35,-55.6 Q-6,-57.1 -6,-60.1Z" fill="url(#pearl-glass)" stroke="#a67779" stroke-width=".3"/>
    <path d="M-5.6,-60.2 Q-1.6,-62.8 6,-61.1 M-5,-58.55 Q.2,-59.9 6.4,-59.25 M-3,-56.45 Q.6,-57.6 4.1,-56.9" fill="none" stroke="#a46075" stroke-width=".48"/>
    <path d="M-4.55,-61.5 Q-3.5,-64.25 -.7,-65.25 M-3.85,-59.8 L-2.55,-60.25 M.75,-64.95 L1.8,-64.55 M2,-57.3 L3.05,-57.45" fill="none" stroke="#f6c5b4" stroke-width=".62" stroke-linecap="round"/>
    <path d="M-9.5,-23.15 Q-10.3,-29.6 -4.55,-32.5 Q2,-36.15 7.4,-31.15 Q11.7,-27.75 9.55,-21.7 Q8.05,-16.15 1.4,-15 Q-5.8,-14.95 -8.85,-20.3Z" fill="url(#pearl-glass)" stroke="#946779" stroke-width=".47"/>
    <path d="M-8.5,-25 Q-3,-29.3 8.5,-28 M-9.3,-22.8 Q-2.5,-26.2 9.5,-25.1 M-8.45,-20.32 Q-.55,-23.2 9.2,-22 M-6.5,-18.1 Q.95,-19.55 7.25,-19.1" fill="none" stroke="#a26376" stroke-width=".54"/>
    <path d="M-8.6,-26.15 C-7.7,-29.6 -4.9,-31.8 -1.65,-32.2 M-6.45,-25.8 Q-4.6,-27.1 -2.5,-27.6 M-2.65,-29 L-.65,-29.6 M.4,-32 L1.85,-31.75 M3,-29.2 L4.4,-28.85" fill="none" stroke="#f5c9b4" stroke-width=".8" stroke-linecap="round"/>
    <path d="M-8.2,-21.3 L-6.45,-21.95 M-5.6,-21.15 L-4.2,-21.6 M-.25,-24.65 L1.1,-24.75 M2.15,-24.2 L3.55,-24.2 M5.5,-24.2 L7.25,-23.9" fill="none" stroke="#df9ca7" stroke-width=".54" stroke-linecap="round"/>
    <path d="M-9,-1 L-4.2,-2.15 M-2.7,-.8 L.7,-.8 M3,-.9 L5,-1.5 M6.2,-.5 L8.15,-.65" fill="none" stroke="#f2d9a5" stroke-width=".57" stroke-linecap="round"/>
  `
};
