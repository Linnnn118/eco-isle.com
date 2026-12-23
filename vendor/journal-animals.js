window.drawJournalAnimal=(i,found)=>{
  const canvas=document.createElement('canvas');
  canvas.className="pencil-animal";
  canvas.width=320;
  canvas.height=220;
  const c=canvas.getContext('2d');
  if(!c)return canvas;
  c.scale(2,2);
  let seed=1931+379*i;
  const jitter=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5;
  function pencil(){
    c.stroke();
    c.save();c.globalAlpha=.46;c.lineWidth=.64;
    c.translate(.85+jitter(),-.7+jitter());c.stroke();
    c.translate(-1.8,.94);c.stroke();c.restore();
  }
  const palette=['#9f7352','#be874d','#80818a','#ab896c','#87827d','#9d9dae','#b97d56','#bda17e','#8e7165','#485557','#efc34d','#b5704d','#a77758','#8ba0b4','#526875','#a2ae70','#9e8c57','#5c7493','#886878','#6b8c64','#5a5b57','#a78159','#545263','#988986','#b98f69','#b49e7d','#c0a476','#92a875','#777c50','#a38358','#a98966','#947b5a','#705c59','#9aa653','#987353','#ab996b','#bf8e64','#8d8057','#a48651','#9d8e65','#7f6958','#a17367','#696e4d','#83b968','#8a7b61','#a69c58','#7faf69'];
  const body=found?palette[i]:'#929f96';
  const cream=found?'#fff0d0':'#c5ccc1';
  const ink=found?'#4d443e':'#666f67';
  c.lineJoin=c.lineCap='round';
  c.lineWidth=2.1;
  function oval(x,y,w,h,color,angle=0,edge=true){
    c.beginPath();c.ellipse(x,y,w,h,angle,0,Math.PI*2);
    c.fillStyle=color;c.fill();
    if(edge){c.strokeStyle=ink;pencil();}
  }
  function path(points,color){
    c.beginPath();points.forEach(([x,y],j)=>j?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
    c.fillStyle=color;c.fill();c.strokeStyle=ink;pencil();
  }
  function line(points,color,width){
    c.beginPath();points.forEach(([x,y],j)=>j?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle=color;c.lineWidth=width;pencil();c.lineWidth=2.1;
  }
  function eye(x,y){
    oval(x,y,5.3,6.3,ink,0,false);
    oval(x+1.3,y-2.2,1.75,1.75,'#fff',0,false);
  }
  oval(81,91,52,5,'#547c671c',0,false);
  if(i<4){
    if(i===3){
      oval(98,32,8,26,body,.32);oval(82,31,7,23,body,-.19);
      oval(78,33,3,15,cream,-.19,false);
    }else if(i===0){
      path([[22,66],[16,46],[29,50],[27,34],[43,40],[47,24],[57,38],[72,25],[81,39],[96,32],[109,52],[106,73]],body);
    }else oval(36,64,24,8,body,-.27);
    oval(63,68,39,21,body);
    oval(57,84,12,6,cream);oval(90,84,10,6,cream);
    oval(103,63,25,20,body,-.15);
    oval(120,70,16,10,cream);eye(111,60);oval(132,67,4,3,ink,0,false);
    if(i===2)line([[94,54],[103,48],[119,57]],cream,5);
  }else if(i<25){
    const wader=[6,7,8].includes(i), swift=[17,18].includes(i),long=[11,13,14].includes(i);
    const y=wader?55:65;
    if(!swift)for(const x of [76,91]){
      line([[x,y+13],[x-2,85],[x+7,89]],ink,wader?2:2.8);
    }
    path([[66,y-6],[22,long?86:y+11],[49,y+14],[76,y+10]],body);
    if(swift)path([[74,65],[38,18],[100,44],[124,55],[87,74]],body);
    oval(78,y,33,20,body,-.15);
    oval(75,y+8,23,11,cream,-.16,false);
    oval(73,y-1,23,10,body,-.23);
    oval(106,y-16,19,18,body);
    path([[121,y-19],[wader?151:138,y-12],[119,y-10]],found?'#d99e4d':cream);
    if([9,13,19,20].includes(i))path([[95,y-30],[99,y-43],[109,y-31]],body);
    eye(111,y-18);
    if(i%3===0)line([[63,y-3],[71,y-1],[81,y-3]],cream,2.4);
    if(i===10||i===21)for(let k=0;k<4;k++)oval(80+k*5,y+9-(k%2)*3,1.8,2.3,ink,0,false);
  }else if(i<32||i>=45){
    const frog=i>=45;
    if(!frog)line([[72,69],[45,73],[26,63],[13,70]],ink,8),line([[72,69],[45,73],[26,63],[13,70]],i===29&&found?'#6e9fc2':body,5);
    else oval(58,80,22,11,body,-.35);
    oval(75,70,frog?30:33,frog?21:13,body);
    for(const x of [65,99]){
      line([[x,70],[x-8,83],[x+6,87]],ink,5);
      line([[x,70],[x-8,83],[x+6,87]],body,3);
    }
    oval(111,64,24,frog?19:13,body);
    if(frog)oval(109,48,10,10,body);
    eye(115,frog?49:61);
    line([[116,73],[126,74],[132,70]],ink,1.5);
    if(i%2===0)for(let k=0;k<4;k++)oval(55+k*12,65-(k%2)*3,2.3,2.1,cream,0,false);
  }else{
    const curl=i%3!==1;
    const points=curl?[[32,77],[54,88],[99,88],[120,75],[104,66],[65,65],[53,73],[63,79],[94,78],[119,64],[120,53]]:[[22,80],[46,64],[67,65],[89,78],[114,70],[120,56]];
    line(points,ink,14);line(points,body,10);
    points.slice(2,-1).forEach(([x,y],k)=>{if(k%2===0)oval(x,y,3,3,cream,0,false);});
    oval(122,49,17,13,body,-.15);eye(126,46);
    line([[137,52],[145,53],[150,50]],found?'#c97765':ink,1.5);
  }
  c.save();
  c.globalCompositeOperation='source-atop';
  for(let i=0;i<670;i++){
    const x=(jitter()+.5)*160,y=(jitter()+.5)*110;
    line([[x,y],[x+1.5+jitter()*3,y-1.5+jitter()]],i%4===0?'#fffbef70':'#30272327',.55);
  }
  c.restore();
  const sheet=c.getImageData(0,0,320,220), pixels=sheet.data;
  for(let k=0;k<pixels.length;k+=4){
    if(!pixels[k+3])continue;
    const tooth=jitter()*35;
    for(let j=0;j<3;j++)pixels[k+j]+=tooth;
    pixels[k+3]*=jitter()>.46?.54:.97;
  }
  c.putImageData(sheet,0,0);
  return canvas;
};
