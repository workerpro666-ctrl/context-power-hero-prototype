(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const scene = $('scene'), hero = $('hero'), video = $('film'), playButton = $('play-button');
  const params = new URLSearchParams(location.search);
  const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const mobileQuery = matchMedia('(hover: none), (pointer: coarse), (max-width: 900px)');
  const saveData = Boolean(navigator.connection?.saveData);
  const lowPower = saveData || (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2);
  const forcedStatic = params.get('mode') === 'static';
  const anchors = [
    {p:0,ry:-12,rx:4,rz:-1.5,z:-72,x:56,y:-44},
    {p:.3,ry:-8,rx:3,rz:-1,z:-60,x:46,y:-38},
    {p:.5,ry:-4,rx:2,rz:-.5,z:-46,x:36,y:-32},
    {p:.7,ry:-2,rx:1,rz:0,z:-34,x:28,y:-28},
    {p:1,ry:0,rx:0,rz:0,z:-28,x:24,y:-24}
  ];
  const names=['CLI 輸入','製作結構','三鏡分鏡','合成渲染','完整影片'];
  const stateNodes=['cli-state','structure-state','storyboard-state','composite-state','film-state'].map($);
  const buttons=[...document.querySelectorAll('[data-progress]')];
  const leftShot=document.querySelector('.shot-left'),rightShot=document.querySelector('.shot-right');
  const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,Number.isFinite(v)?v:0));
  const smooth=(a,b,p)=>{const t=clamp((p-a)/(b-a));return t*t*(3-2*t);};
  const mix=(a,b,t)=>a+(b-a)*t;
  let staticMode=false, target=0, current=0, velocity=0, raf=0, previousTime=0;
  let active=true,pageVisible=!document.hidden,interacted=false,videoRequested=false;
  let userPaused=false,manualPlay=false,playPending=false,autoplayDenied=false;
  let lastStep=-1,touchStart=null,toastTimer,sceneWidth=1,trackWidth=1;

  function measure(){sceneWidth=$('screen').clientWidth;trackWidth=$('timeline-track').clientWidth;render(current);}
  function transformAt(p){
    if(staticMode)return anchors[4];
    let i=0;while(i<anchors.length-2&&p>anchors[i+1].p)i++;
    const a=anchors[i],b=anchors[i+1],t=smooth(a.p,b.p,p),out={};
    for(const key of ['ry','rx','rz','z','x','y'])out[key]=mix(a[key],b[key],t);
    return out;
  }
  function render(p){
    const weights=[1-smooth(.12,.28,p),smooth(.12,.28,p)*(1-smooth(.32,.48,p)),smooth(.32,.48,p)*(1-smooth(.52,.68,p)),smooth(.52,.68,p)*(1-smooth(.72,.88,p)),smooth(.72,.88,p)];
    stateNodes.forEach((node,i)=>{node.style.opacity=weights[i].toFixed(4);node.setAttribute('aria-hidden',weights[i]<.5?'true':'false');});
    const tf=transformAt(p);
    $('front-panel').style.transform=`rotateX(${tf.rx}deg) rotateY(${tf.ry}deg) rotateZ(${tf.rz}deg)`;
    $('rear-panel').style.transform=`translate3d(${tf.x}px,${tf.y}px,${tf.z}px) rotateY(${mix(-4,0,p)}deg)`;
    $('rear-panel').style.opacity=staticMode?'0':mix(.62,.38,smooth(.68,.88,p)).toFixed(3);
    const collapse=smooth(.52,.68,p);
    leftShot.style.transform=`translateX(${collapse*100}%)`;rightShot.style.transform=`translateX(${-collapse*100}%)`;
    leftShot.style.opacity=rightShot.style.opacity=(1-collapse).toFixed(3);
    const r=clamp((p-.52)/.36);
    $('resolved').style.clipPath=`inset(0 ${(1-r)*100}% 0 0)`;
    $('scan-line').style.transform=`translate3d(${(-8+116*r)/100*sceneWidth}px,0,0)`;
    $('scan-line').style.opacity=staticMode?'0':(smooth(.52,.60,p)*(1-smooth(.80,.88,p))).toFixed(3);
    $('render-percent').textContent=`${Math.round(r*100)}%`;
    $('timeline-fill').style.transform=`scaleX(${p})`;
    $('timeline-thumb').style.transform=`translateX(${p*trackWidth}px)`;
    $('progress-value').textContent=p.toFixed(2);$('progress-label').textContent=`${Math.round(p*100)}%`;
    const step=p<.15?0:p<.4?1:p<.6?2:p<.8?3:4;
    if(step!==lastStep){lastStep=step;$('status-index').textContent=String(step+1).padStart(2,'0');$('status-name').textContent=names[step];buttons.forEach((button,i)=>{button.classList.toggle('active',i===step);button.setAttribute('aria-pressed',String(i===step));});}
    const complete=p>=.88;
    playButton.disabled=!complete;playButton.tabIndex=complete?0:-1;
    $('film-state').style.pointerEvents=complete?'auto':'none';
    syncVideo(p);
  }
  function ensureVideo(){if(!videoRequested){videoRequested=true;video.preload='metadata';video.load();}}
  function attemptPlay(explicit=false){
    if(playPending||(!explicit&&autoplayDenied)||!video.paused)return;
    playPending=true;
    video.play().then(()=>{playPending=false;video.classList.add('ready');updatePlayControl();}).catch(()=>{playPending=false;autoplayDenied=true;updatePlayControl();if(explicit)showToast('未能播放影片，請檢查連線後按播放鍵重試。');});
  }
  function syncVideo(p){
    if(!staticMode&&!saveData&&active&&pageVisible&&p>=.68)ensureVideo();
    const shouldPlay=p>=.88&&active&&pageVisible&&!userPaused&&(manualPlay||(!staticMode&&interacted));
    if(shouldPlay)attemptPlay();else if(!video.paused)video.pause();
  }
  function updatePlayControl(){
    const playing=!video.paused;
    playButton.setAttribute('aria-label',playing?'暫停完成影片':'播放完成影片');
    playButton.firstElementChild.textContent=playing?'Ⅱ':'▶';
    playButton.classList.toggle('is-playing',playing);
  }
  // Exact overdamped spring integration: stiffness 240, damping 34, mass 0.6.
  // Framerate-independent and no React state or layout read in this loop.
  function tick(time){
    raf=0;if(!active||!pageVisible||staticMode)return;
    const dt=previousTime?Math.min((time-previousTime)/1000,.05):1/60;previousTime=time;
    const k=240,c=34,m=.6,disc=Math.sqrt(c*c-4*m*k),r1=(-c+disc)/(2*m),r2=(-c-disc)/(2*m);
    const displacement=current-target,A=(velocity-r2*displacement)/(r1-r2),B=displacement-A;
    const e1=Math.exp(r1*dt),e2=Math.exp(r2*dt);
    current=clamp(target+A*e1+B*e2);velocity=A*r1*e1+B*r2*e2;
    if(Math.abs(current-target)<.0002&&Math.abs(velocity)<.002){current=target;velocity=0;previousTime=0;render(current);return;}
    render(current);raf=requestAnimationFrame(tick);
  }
  function requestTick(){if(!raf&&active&&pageVisible&&!staticMode)raf=requestAnimationFrame(tick);}
  function setProgress(value,immediate=false){
    target=clamp(value);
    if(target<.88){manualPlay=false;autoplayDenied=false;}
    if(immediate||staticMode){cancelAnimationFrame(raf);raf=0;previousTime=0;velocity=0;current=target;render(current);}else requestTick();
  }
  scene.addEventListener('pointermove',event=>{
    if(staticMode||event.pointerType==='touch'||event.target.closest('button'))return;
    interacted=true;const rect=scene.getBoundingClientRect();setProgress((event.clientX-rect.left)/rect.width);
  },{passive:true});
  // Leaving the scene retains the last progress; no unrequested auto-completion.
  scene.addEventListener('pointerdown',event=>{
    if(event.target.closest('button'))return;
    if(event.pointerType==='touch'&&!reducedQuery.matches&&!lowPower){touchStart={x:event.clientX,p:target};interacted=true;scene.setPointerCapture(event.pointerId);}
  },{passive:true});
  scene.addEventListener('pointermove',event=>{
    if(touchStart&&event.pointerType==='touch')setProgress(touchStart.p+(event.clientX-touchStart.x)/Math.max(scene.clientWidth*.75,1),true);
  },{passive:true});
  for(const name of ['pointerup','pointercancel'])scene.addEventListener(name,()=>{touchStart=null;},{passive:true});
  scene.addEventListener('keydown',event=>{
    const values={ArrowRight:target+.05,ArrowLeft:target-.05,Home:0,End:1};
    if(event.key in values){event.preventDefault();interacted=true;setProgress(values[event.key],true);}
  });
  buttons.forEach(button=>button.addEventListener('click',()=>{interacted=true;setProgress(Number(button.dataset.progress),true);scene.focus({preventScroll:true});}));
  playButton.addEventListener('click',event=>{
    event.stopPropagation();
    if(!video.paused){userPaused=true;manualPlay=false;video.pause();updatePlayControl();return;}
    interacted=true;userPaused=false;manualPlay=true;autoplayDenied=false;ensureVideo();
    if(video.error){video.load();}
    attemptPlay(true);
  });
  video.addEventListener('playing',()=>{video.classList.add('ready');updatePlayControl();});
  video.addEventListener('pause',updatePlayControl);
  video.addEventListener('error',()=>{autoplayDenied=true;video.classList.remove('ready');updatePlayControl();showToast('影片暫時未能載入，海報與其他操作仍可使用。');});
  document.querySelectorAll('[data-demo],.nav-links a').forEach(node=>node.addEventListener('click',event=>{event.preventDefault();showToast('獨立視覺原型：此入口未接駁正式官網。');}));
  function showToast(text){$('toast').textContent=text;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2600);}
  function updateMode(){
    staticMode=forcedStatic||reducedQuery.matches||mobileQuery.matches||lowPower;
    document.body.classList.toggle('static-mode',staticMode);
    $('mode-label').textContent=reducedQuery.matches?'REDUCED MOTION':staticMode?'STATIC / TOUCH':'LIVE INTERACTION';
    $('input-hint').textContent=reducedQuery.matches?'減少動態模式：以按鈕即時切換':staticMode?'手機模式：以按鈕或左右滑動查看':'在右側畫面左右移動滑鼠';
    userPaused=false;manualPlay=false;setProgress(staticMode?1:target,true);
  }
  reducedQuery.addEventListener('change',updateMode);mobileQuery.addEventListener('change',updateMode);
  new IntersectionObserver(([entry])=>{
    active=entry.isIntersecting;
    if(!active){video.pause();cancelAnimationFrame(raf);raf=0;previousTime=0;}else{render(current);requestTick();}
  },{threshold:.05}).observe(hero);
  document.addEventListener('visibilitychange',()=>{
    pageVisible=!document.hidden;
    if(!pageVisible){video.pause();cancelAnimationFrame(raf);raf=0;previousTime=0;}else{render(current);requestTick();}
  });
  new ResizeObserver(measure).observe(scene);
  addEventListener('resize',measure,{passive:true});
  sceneWidth=$('screen').clientWidth;trackWidth=$('timeline-track').clientWidth;
  updateMode();
  if(params.has('p'))setProgress(Number(params.get('p')),true);
})();
