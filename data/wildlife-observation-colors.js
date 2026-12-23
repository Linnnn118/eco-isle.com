(() => {
  const species=window.SPECIES||[];
  const colors=species.map((animal,index)=>{
    const hue=(index*137.507764+12)%360;
    const saturation=[72,58,66][(index*7)%3];
    const lightness=[42,50,37][index%3];
    return `hsl(${hue.toFixed(1)}, ${saturation}%, ${lightness}%)`;
  });
  window.WILDLIFE_OBSERVATION_COLORS=Object.fromEntries(species.map((animal,index)=>[animal.id,colors[index]]));
})();
