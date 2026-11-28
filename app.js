(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const scene = $('scene');
  const hero = $('hero');
  const video = $('film');
  const params = new URLSearchParams(location.search);
  const forcedStatic = params.get('mode') === 'static';
  const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const mobileQuery = matchMedia('(hover: none), (pointer: coarse), (max-width: 900px)');
  const saveData = Boolean(navigator.connection && navigator.connection.saveData);
  const lowPower = saveData || (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2);
  let staticMode = forcedStatic || reducedQuery.matches || mobileQuery.matches || lowPower;
  let target = staticMode ? 1 : 0;
  let current = target;
  let raf = 0;
  let active = true;
  let pageVisible = !document.hidden;
  let interacted = false;
  let videoRequested = false;
  let userPaused = false;
  let manualPlay = false;
  let lastStep = -1;
  let touchStart = null;
  let toastTimer;

  const states = ['CLI 輸入', '製作結構', '三鏡分鏡', '合成渲染', '完整影片'];
  const anchors = [
    {p:0, ry:-12, rx:4, rz:-1.5, z:-72, x:56, y:-44},
    {p:.3, ry:-8, rx:3, rz:-1, z:-60, x:46, y:-38},
    {p:.5, ry:-4, rx:2, rz:-.5, z:-46, x:36, y:-32},
    {p:.7, ry:-2, rx:1, rz:0, z:-34, x:28, y:-28},
    {p:1, ry:0, rx:0, rz:0, z:-28, x:24, y:-24}
  ];
  const clamp = (v,a=0,b=1) => Math.min(b,Math.max(a,v));
  const smooth = (a,b,p) => { const t=clamp((p-a)/(b-a)); return t*t*(3-2*t); };
  const mix = (a,b,t) => a+(b-a)*t;
  const setOpacity = (id,v) => { $(id).style.opacity = clamp(v).toFixed(4); };

  function transformAt(p){
    if (staticMode) return anchors[4];
    let i=0;
    while(i<anchors.length-2 && p>anchors[i+1].p) i++;
    const a=anchors[i], b=anchors[i+1], t=smooth(a.p,b.p,p);
    return {ry:mix(a.ry,b.ry,t),rx:mix(a.rx,b.rx,t),rz:mix(a.rz,b.rz,t),z:mix(a.z,b.z,t),x:mix(a.x,b.x,t),y:mix(a.y,b.y,t)};
  }

  function render(p){
    const cli = 1-smooth(.12,.28,p);
    const structure = smooth(.12,.28,p)*(1-smooth(.32,.48,p));
    const storyboard = smooth(.32,.48,p)*(1-smooth(.52,.68,p));
    const composite = smooth(.52,.68,p)*(1-smooth(.72,.88,p));
    const film = smooth(.72,.88,p);
    setOpacity('cli-state',cli);
    setOpacity('structure-state',structure);
    setOpacity('storyboard-state',storyboard);
    setOpacity('composite-state',composite);
    setOpacity('film-state',film);

    const tf=transformAt(p);
    $('front-panel').style.transform=`rotateX(${tf.rx.toFixed(3)}deg) rotateY(${tf.ry.toFixed(3)}deg) rotateZ(${tf.rz.toFixed(3)}deg)`;
    $('rear-panel').style.transform=`translate3d(${tf.x.toFixed(2)}px,${tf.y.toFixed(2)}px,${tf.z.toFixed(2)}px) rotateY(${mix(-4,0,p).toFixed(3)}deg)`;
    $('rear-panel').style.opacity=(staticMode?0:mix(.62,.38,smooth(.68,.88,p))).toFixed(3);

    const collapse=smooth(.52,.68,p);
    document.querySelector('.shot-left').style.transform=`translateX(${(collapse*100).toFixed(3)}%)`;
    document.querySelector('.shot-right').style.transform=`translateX(${(-collapse*100).toFixed(3)}%)`;
    document.querySelector('.shot-left').style.opacity=(1-collapse).toFixed(3);
    document.querySelector('.shot-right').style.opacity=(1-collapse).toFixed(3);

    const r=clamp((p-.52)/.36);
    $('resolved').style.clipPath=`inset(0 ${((1-r)*100).toFixed(3)}% 0 0)`;
    $('scan-line').style.transform=`translate3d(${((-8+116*r)/100*$('screen').clientWidth).toFixed(2)}px,0,0)`;
    $('scan-line').style.opacity=(smooth(.52,.60,p)*(1-smooth(.80,.88,p))).toFixed(3);
    $('render-percent').textContent=`${Math.round(r*100)}%`;

    $('timeline-fill').style.transform=`scaleX(${p.toFixed(5)})`;
    $('timeline-thumb').style.transform=`translateX(${(p*$('timeline-track').clientWidth).toFixed(2)}px)`;
    $('progress-value').textContent=p.toFixed(2);
    $('progress-label').textContent=`${Math.round(p*100)}%`;

    const step=p<.15?0:p<.4?1:p<.6?2:p<.8?3:4;
    if(step!==lastStep){
      lastStep=step;
      $('status-index').textContent=String(step+1).padStart(2,'0');
      $('status-name').textContent=states[step];
      document.querySelectorAll('[data-progress]').forEach((button,i)=>{
        button.classList.toggle('active',i===step);
        button.setAttribute('aria-pressed',String(i===step));
      });
    }
    syncVideo(p);
  }

  function syncVideo(p){
    const canLoad=!staticMode && !saveData && active && pageVisible && p>=.68;
    if(canLoad && !videoRequested){
      videoRequested=true;
      video.preload='metadata';
      video.load();
    }
    const shouldPlay=(interacted && !userPaused && !staticMode && active && pageVisible && p>=.88) || (manualPlay && !userPaused && pageVisible);
    if(shouldPlay){
      const promise=video.play();
      if(promise) promise.then(()=>{video.classList.add('ready');$('play-button').style.opacity='0';}).catch(()=>{video.pause();video.classList.remove('ready');$('play-button').style.opacity='1';});
    }else if(!video.paused){ video.pause(); }
  }

  function tick(){
    raf=0;
    if(!active || !pageVisible) return;
    const delta=target-current;
    if(Math.abs(delta)<.0004){ current=target; render(current); return; }
    current += delta*.18;
    render(current);
    raf=requestAnimationFrame(tick);
  }
  function requestTick(){ if(!raf && active && pageVisible && !staticMode) raf=requestAnimationFrame(tick); }
  function setProgress(value,immediate=false){
    target=clamp(value);
    if(immediate || staticMode){ current=target; cancelAnimationFrame(raf); raf=0; render(current); }
    else requestTick();
  }

  scene.addEventListener('pointermove',(event)=>{
    if(staticMode || event.pointerType==='touch') return;
    interacted=true;
    const rect=scene.getBoundingClientRect();
    setProgress((event.clientX-rect.left)/rect.width);
  },{passive:true});
  scene.addEventListener('pointerleave',()=>{ if(!staticMode) setProgress(1); });
  scene.addEventListener('pointerdown',(event)=>{
    if(event.pointerType==='touch' && !reducedQuery.matches && !lowPower){ touchStart={x:event.clientX,p:target}; interacted=true; }
  },{passive:true});
  scene.addEventListener('pointermove',(event)=>{
    if(!touchStart || event.pointerType!=='touch') return;
    const delta=(event.clientX-touchStart.x)/Math.max(scene.clientWidth*.75,1);
    setProgress(touchStart.p+delta,true);
  },{passive:true});
  scene.addEventListener('pointerup',()=>{touchStart=null;},{passive:true});
  scene.addEventListener('pointercancel',()=>{touchStart=null;},{passive:true});
  scene.addEventListener('keydown',(event)=>{
    let next=null;
    if(event.key==='ArrowRight') next=target+.05;
    if(event.key==='ArrowLeft') next=target-.05;
    if(event.key==='Home') next=0;
    if(event.key==='End') next=1;
    if(next!==null){event.preventDefault();interacted=true;setProgress(next,true);}
  });
  document.querySelectorAll('[data-progress]').forEach(button=>button.addEventListener('click',()=>{
    interacted=true;
    setProgress(Number(button.dataset.progress),true);
    scene.focus({preventScroll:true});
  }));

  $('play-button').addEventListener('click',()=>{
    interacted=true;userPaused=false;manualPlay=true;
    videoRequested=true;video.preload='auto';video.load();
    const promise=video.play();
    if(promise) promise.then(()=>{video.classList.add('ready');$('play-button').style.opacity='0';}).catch(()=>{$('play-button').style.opacity='1';showToast('瀏覽器暫未允許播放，請再按一次播放鍵。');});
  });
  video.addEventListener('click',()=>{userPaused=true;video.pause();$('play-button').style.opacity='1';});
  video.addEventListener('error',()=>{showToast('影片暫時未能載入，海報與其他操作仍可正常使用。');$('play-button').style.opacity='1';});
  document.querySelectorAll('[data-demo]').forEach(button=>button.addEventListener('click',()=>showToast('這是獨立視覺原型，按鈕尚未連接官網。')));

  function showToast(text){const el=$('toast');el.textContent=text;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2600);}
  function updateMode(){
    staticMode=forcedStatic || reducedQuery.matches || mobileQuery.matches || lowPower;
    document.body.classList.toggle('static-mode',staticMode);
    $('mode-label').textContent=reducedQuery.matches?'REDUCED MOTION':staticMode?'STATIC / TOUCH':'LIVE INTERACTION';
    $('input-hint').textContent=reducedQuery.matches?'減少動態模式：以按鈕即時切換':staticMode?'手機模式：以按鈕或左右滑動查看':'在右側畫面左右移動滑鼠';
    target=staticMode?1:target;
    current=target;render(current);
  }
  reducedQuery.addEventListener('change',updateMode);
  mobileQuery.addEventListener('change',updateMode);
  new IntersectionObserver(([entry])=>{active=entry.isIntersecting;if(!active){video.pause();cancelAnimationFrame(raf);raf=0;}else{render(current);requestTick();}},{threshold:.05}).observe(hero);
  document.addEventListener('visibilitychange',()=>{pageVisible=!document.hidden;if(!pageVisible){video.pause();cancelAnimationFrame(raf);raf=0;}else{render(current);requestTick();}});
  addEventListener('resize',()=>render(current),{passive:true});
  updateMode();
  if(params.has('p')){
    interacted=true;
    setProgress(Number(params.get('p')),true);
  }
})();
