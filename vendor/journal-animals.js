window.drawJournalAnimal=(i,found)=>{
  const canvas=document.createElement('canvas');
  canvas.className="pencil-animal";
  canvas.width=320;
  canvas.height=220;
  const c=canvas.getContext('2d',{willReadFrequently:true});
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
    if(i===2){line([[84,54],[101,49],[124,60]],cream,6);line([[90,61],[111,60],[124,67]],ink,6);eye(111,60)}
    if(i===1){oval(95,45,7,7,body);oval(89,77,14,5,cream,0,false)}
    if(i===0)for(let j=0;j<9;j++)line([[31+j*7,48+j%3*5],[27+j*7,39+j%3*5]],cream,2);
  }else if(i<25){
    // Guidebook plumage, indexed in the same order as the species list.
    const dark=found?'#242d38':'#525b56',white=found?'#fffaf0':'#dce1da',
      rust=found?'#c45e32':'#888c84',gold=found?'#f4bd38':'#c5ccc1',
      blue=found?'#4287a3':'#778983',navy=found?'#233e64':'#5e6865';
    const grey=found?'#798995':'#89938d';
    const feather=(x,y,a,b,color,angle=0)=>oval(x,y,a,b,color,angle,false);
    const marks=(x,y,n,step,color)=>{for(let j=0;j<n;j++)line([[x+j*step,y],[x+j*step+2,y+3],[x+j*step+5,y]],color,1.8)};
    if(i>=6&&i<=8){
      const y=[43,61,53][i-6],head=i===8?body:rust;
      for(const x of [72,89])line([[x,y+10],[x-4,78],[x-2,94],[x+9,94]],ink,2.4);
      path([[51,y-7],[17,y+2],[56,y+10]],i===6?dark:body);
      oval(72,y,38,18,white,-.08);
      feather(93,y,17,14,head);
      if(i===8)feather(81,62,19,10,dark);
      oval(67,y-4,29,12,body,-.11);
      for(let j=0;j<3;j++)marks(47+j*4,y-11+j*5,4,8,ink);
      if(i===6){line([[96,42],[102,25]],rust,14);feather(41,43,7,4,white)}
      const h=y-(i===6?18:12);
      oval(105,h,14,13,head);
      line([[98,h-4],[110,h-7],[116,h-5]],white,2.6);
      eye(110,h);
      if(i===6){line([[119,h],[153,h-3]],ink,3);line([[119,h],[137,h-2]],rust,2)}
      if(i===7)path([[118,h],[137,h+3],[118,h+4]],dark);
      if(i===8)line([[119,h+2],[140,h+6],[149,h+14]],dark,3.3);
    }else if(i===17||i===18){
      path([[65,53],[8,20],[34,55],[8,89],[69,71]],navy);
      path([[83,58],[49,8],[95,34],[108,62]],navy);
      oval(78,60,39,14,cream,-.08);
      feather(79,55,37,9,navy,-.05);
      if(i===18){feather(50,56,10,7,rust);marks(78,65,4,6,ink)}
      path([[61,56],[33,102],[75,81],[92,60]],navy);
      oval(112,51,16,13,navy);feather(119,58,10,6,i===17?rust:cream);
      if(i===17)feather(120,45,7,4,rust);else line([[98,47],[98,56]],rust,5);
      path([[128,48],[143,51],[127,54]],dark);eye(116,49);
    }else if(i===9){
      line([[131,9],[122,97]],body,10);
      path([[68,65],[40,95],[82,78]],dark);
      oval(81,60,21,34,dark,.45);
      feather(86,64,13,24,white,.36);feather(70,81,11,7,rust);
      oval(70,56,14,24,dark,.55);feather(72,49,10,13,white,.35);
      for(let j=0;j<3;j++)line([[54+j*4,64+j*3],[61+j*4,61+j*3]],white,2.3);
      oval(100,29,19,16,dark);feather(100,31,16,10,white);feather(86,22,8,5,rust);
      line([[91,33],[100,36],[106,43]],dark,3);eye(106,27);
      path([[117,23],[135,30],[117,31]],ink);
      for(const h of [62,73])line([[97,h],[119,h-3],[125,h+1]],ink,3);
    }else{
      const back=found?['#826451','#708493',0,0,0,0,'#f3c432','#b45224','#a35636','#7aa4c7','#213d49','#84934d','#b18950',0,0,'#879541','#373941','#b27735','#26242b','#806e68','#905436'][i-4]:body;
      const long=[4,5,11,13,14].includes(i),small=[15,19].includes(i),cx=long?89:75,hy=small?42:39,hx=cx+23;
      const bib=[10,15].includes(i)?gold:i===22||i===20?dark:white;
      const face=[11,13,14,15,19,20,22].includes(i)?dark:i===12?grey:back;
      if(i===16)for(let x of [78,91])line([[x,100],[x+6,29]],body,2);
      for(const x of [cx-3,cx+10])line([[x,73],[x-2,89],[x+5,90]],ink,2.4);
      path([[cx-15,52],[long?9:23,long?87:72],[long?21:27,long?93:79],[cx+4,69]],i===14?navy:back);
      if(i===11){line([[64,63],[42,79],[15,87],[6,97]],rust,5);line([[65,64],[53,86],[25,100]],rust,4)}
      if(i===13||i===14)line([[22,86],[60,68]],i===13?white:blue,4);
      if(i===4||i===5)for(let j=0;j<4;j++)line([[20+j*9,82-j*4],[26+j*9,87-j*4]],white,2);
      oval(cx,62,small?28:34,small?22:21,back,-.28);
      feather(cx+6,67,small?22:27,15,bib,-.3);
      if(i===4||i===5)for(let j=0;j<(i===4?3:5);j++)line([[cx,60+j*4],[cx+13,63+j*4],[cx+21,59+j*4]],ink,i===4?3:1.4);
      if(i===15)line([[cx+19,51],[cx+13,66],[cx+6,79]],dark,7);
      if(i===23)feather(cx+3,68,11,12,rust);
      if(i===21||i===24)for(let j=0;j<3;j++)marks(cx-5+j%2*5,59+j*7,3,8,i===21?ink:dark);
      oval(cx-9,57,small?18:24,11,[10,12,14].includes(i)?dark:i===15?grey:back,-.36);
      if([12,14,15,20].includes(i))feather(cx-4,55,11,5,white,-.4);
      if(i===21)for(let j=0;j<2;j++)marks(cx-24,54+j*5,4,7,dark);
      if(i===24)line([[cx-24,58],[cx-8,51],[cx+1,53]],rust,4);
      if(i===11||i===20)path([[hx-13,hy-6],[hx-(i===11?25:4),hy-30],[hx+5,hy-12],[hx+9,hy-23],[hx+15,hy-7]],face);
      oval(hx,hy,small?19:18,17,face);
      if(i===15||i===19)feather(hx-5,hy+4,10,8,white,-.3);
      if(i===19)feather(hx-10,hy-5,10,9,white);
      if(i===10||i===12)line([[hx-15,hy-3],[hx+4,hy-1],[hx+16,hy]],dark,i===12?8:5);
      if([4,5,16,24].includes(i))line([[hx-10,hy-6],[hx+4,hy-9],[hx+13,hy-7]],i===4?gold:cream,3);
      if(i===11||i===22||i===5)feather(hx+6,hy-1,8,8,i===11?blue:gold);
      const bill=i===10?rust:[20,22].includes(i)?gold:ink;
      path([[hx+16,hy-3],[hx+(i===16?41:32),hy+2],[hx+16,hy+5]],bill);
      if(i===12)line([[hx+30,hy+2],[hx+29,hy+7]],ink,3);
      eye(hx+6,hy-1);
    }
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
    if(i===25||i===26||i===46)for(const x of [62,96])for(let j=0;j<3;j++)oval(x+j*5,86+j%2*4,2.6,2.6,cream);
    if(i===26||i===45)for(let j=0;j<14;j++)oval(52+j*3,59+(j*11)%17,2,2,ink,0,false);
    if(i===27)line([[54,72],[37,80],[13,78],[4,64]],body,4);
    if([28,29,31].includes(i)){line([[44,69],[81,67],[109,63]],ink,4);line([[44,65],[81,63],[109,60]],cream,2)}
    if(i===45)oval(96,58,10,4,cream,-.45);
    if(i%2===0)for(let k=0;k<4;k++)oval(55+k*12,65-(k%2)*3,2.3,2.1,cream,0,false);
  }else{
    const curl=i%3!==1;
    const points=curl?[[32,77],[54,88],[99,88],[120,75],[104,66],[65,65],[53,73],[63,79],[94,78],[119,64],[120,53]]:[[22,80],[46,64],[67,65],[89,78],[114,70],[120,56]];
    line(points,ink,14);line(points,body,10);
    points.slice(2,-1).forEach(([x,y],k)=>{if(k%2===0)oval(x,y,3,3,cream,0,false);});
    if(i===44)path([[108,65],[98,42],[140,46],[134,59]],body);
    else oval(122,49,17,13,body,-.15);
    if(i===33)line([[115,65],[126,64]],found?'#e68435':cream,6);
    if(i===37){for(let j=0;j<3;j++)line([[109,43+j*5],[119,43+j*5]],ink,2);line([[114,43],[114,53]],ink,2)}
    if(i===39)line([[112,56],[126,46]],ink,4);
    if(i===38||i===42)line(points,cream,i===38?2.8:1);
    if([34,36,37,40,41,44].includes(i))for(let j=1;j<points.length;j++){
      const [x,y]=points[j-1],[u,v]=points[j],a=Math.atan2(v-y,u-x);
      for(let k=1;k<=2;k++)oval(x+(u-x)*k/3,y+(v-y)*k/3,i===36?2:3,5,found&&[34,40].includes(i)?'#e06541':ink,a,false);
    }
    eye(126,46);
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
