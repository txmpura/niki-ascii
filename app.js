// Spotify lifetime plays checked 26 December 2026. See RANKINGS.md for sources and editions.
const albums = [
  {
    id:'zephyr', title:'Zephyr', year:2018,
    description:'NIKI with her eyes closed among white flowers in pink water.',
    songs:[
      {title:"Vintage", plays:89042589, spotify:'1dgXgUbDPavCqQoJ9sS6XP'},
      {title:"Around", plays:57498442, spotify:'3UIxHki9PY9pWZI925dPFr', explicit:true},
      {title:"Newsflash!", plays:29620300, spotify:'4O06hd5uspDmGI5mZA6wps', explicit:true}
    ]
  },
  {
    id:'moonchild', title:'MOONCHILD', year:2020,
    description:'NIKI in a white dress suspended in a shaft of blue light against a dark sky.',
    songs:[
      {title:"Lose", plays:183982389, spotify:'530l1XggFTVKZIM3khE10r', explicit:true},
      {title:"Plot Twist", plays:33396191, spotify:'3ELkZ8L1uKU644nsGJ2n5Q'},
      {title:"Switchblade", plays:19464315, spotify:'6ytcYC7YxvMZ7T9e02FxCS'}
    ]
  },
  {
    id:'nicole', title:'Nicole', year:2022,
    description:'A blurred portrait of NIKI with long dark hair against a cream background.',
    songs:[
      {title:"Backburner", plays:539216647, spotify:'4x2PkqSLtuwv53hLqq4GiY', explicit:true},
      {title:"Take A Chance With Me", plays:515342618, spotify:'4s5B70nF4StXSaCwP6C0AU'},
      {title:"Oceans & Engines", plays:412290189, spotify:'4hlLlZMGyNAarQYZSRTjHA'}
    ]
  },
  {
    id:'live-at-the-wiltern', title:'Live at The Wiltern', year:2023,
    description:'NIKI sings into a microphone with her guitar on a dark stage, lit in sepia.',
    songs:[
      {title:"The Apartment We Won't Share", plays:7037219, spotify:'2NoLe9O59LBDVKHgL79BZq'},
      {title:"Backburner", plays:6741919, spotify:'5hVsBYKTPt2dCjQcS1DjAa', explicit:true},
      {title:"Anaheim", plays:3556840, spotify:'3yKVlNNa2hr4XciZu1x3nN'}
    ]
  },
  {
    id:'buzz', title:'Buzz', year:2024,
    description:'NIKI walks past a red wall behind a streak of blue and white light.',
    songs:[
      {title:"Did You Like Her In The Morning?", plays:112257887, spotify:'5SwdrJLtyFyC926bXw5PCz'},
      {title:"Paths", plays:52399427, spotify:'68FHdrL6dbruEBrfLjR52a'},
      {title:"Tsunami", plays:48931078, spotify:'7fZ9GpxwteD6R1SNL8OPZa', explicit:true}
    ]
  },
];
const topTen = {
  title:"NIKI’s Top 10",
  songs:[
    {title:"lowkey", plays:769695943, spotify:'7ipqVwkp2MhZv0Ojzqy1NV', explicit:true},
    {title:"Every Summertime", plays:610133534, spotify:'68HocO7fx9z0MgDU0ZPHro'},
    {title:"You'll Be in My Heart", plays:562731331, spotify:'1UPB5rYJ0bzn6mNSoAHrZC'},
    albums[2].songs[0],
    albums[2].songs[1],
    {title:"La La Lost You - Acoustic Version", plays:418480634, spotify:'0e2wfbDK7ppotqyUWD7qs8', explicit:true},
    albums[2].songs[2],
    {title:"I Like U", plays:237082744, spotify:'1ctbkptXLNIoEVTNAFYV4d', explicit:true},
    {title:"High School in Jakarta", plays:234280851, spotify:'6fNQDsCq6LWfwTZnXl2Xsg', explicit:true},
    {title:"La La Lost You", plays:213347065, spotify:'0QZLSImbxep9NyhhlCGOWh', explicit:true}
  ]
};

const $ = selector => document.querySelector(selector);
const main = $('main');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const motion = $('#motion');
const full = $('#fullscreen');
const back = $('#back');
const actions = $('#album-actions');
const listen = $('.listen');
const chart = $('#top-ten');
const jump = $('#jump');
const player = $('#playback');
const chartSlot = $('#chart-player');
const albumSlot = $('#album-player');
const density = $('#density');
const previous = $('nav button:first-child');
const next = $('nav button:last-child');
const template = $('.stage');
let current = -1;
let movement,pendingPlayer,reveal;
let enabled = !reduced.matches;
// Respect reduced motion until the visitor opts in for this tab.
const motionOptIn='niki-ascii:motion';
try {
  if (reduced.matches) enabled=sessionStorage.getItem(motionOptIn)==='on';
} catch { /* Storage is optional in private browsers. */ }
const intro=$('#intro');
const signature=new IntroArt(intro.querySelector('canvas'),'intro');
let entered=false;
function pointAt(art,e) {
  if (!art.running) return;
  // Undo the 10% margin around the grid on both the intro and album canvases.
  const rect=art.canvas.getBoundingClientRect();
  const x=(e.clientX-rect.left)/rect.width*1.2-.1;
  const y=(e.clientY-rect.top)/rect.height*1.2-.1;
  art.pointer={x,y,until:art.time+.65};
}
const introReady=signature.start();
let origin;
intro.onpointerdown=e=>{
  origin=e.isPrimary?{x:e.clientX,y:e.clientY}:null;
  pointAt(signature,e);
};
intro.onpointermove=e=>{
  if (origin && Math.hypot(e.clientX-origin.x,e.clientY-origin.y)>10) origin=null;
  pointAt(signature,e);
};
intro.onpointerleave=intro.onpointercancel=()=>{
  signature.pointer=null;
  origin=null;
};
intro.onpointerup=e=>{
  signature.pointer=null;
  // Browsers can suppress the next synthetic click immediately after a drag.
  if (e.pointerType==='touch' && origin) enter();
};
async function enter() {
  if (intro.classList.contains('leaving')) return;
  intro.classList.add('leaving');
  if (enabled && !signature.cells) await introReady;
  if (!enabled || !signature.cells) finishEntry();
  else signature.scatter(0,1,680,finishEntry);
}
function finishEntry() {
  entered=true;
  signature.dispose();
  intro.remove();
  document.body.classList.remove('entering');
  renderView();
  albums.forEach(updateAnimation);
  if (enabled && current<0) albums[0].art.scatter(1,0,600);
  if (current<0) albums[0].cover.focus({preventScroll:true});
}
intro.onclick=e=>{
  if (e.detail && !origin) return;
  enter();
};

function updateAnimation(album) {
  const running = entered && enabled && album.visible && !album.stage.hidden;
  if (running!==album.art.running) album.art.setMotion(running);
}
const visibility = new IntersectionObserver(entries=>{
  for (const entry of entries) {
    const album = albums.find(item=>item.stage===entry.target);
    album.visible = entry.intersectionRatio>=.01;
    updateAnimation(album);
  }
},{threshold:.01});

for (const album of albums) {
  const stage = template.cloneNode(true);
  const find = selector=>stage.querySelector(selector);
  const cover = find('.cover'), caption = find('.caption'), print = find('.print');
  const canvas = find('canvas');
  const art = new AlbumArt(canvas,album.id);
  Object.assign(album,{stage,art,cover,caption,print,visible:false});
  stage.dataset.album=album.id;
  if (album.title.length>10) stage.classList.add('long');
  canvas.ariaLabel=album.title+' in ASCII. '+album.description;
  cover.ariaLabel=caption.ariaLabel='Open '+album.title+' and load '+album.songs[0].title;
  find('.title').textContent=album.title;
  find('.song').textContent=album.songs[0].title;
  find('.year').textContent=album.year;
  main.insertBefore(stage,listen);
  visibility.observe(stage);
  const status=find('.art-status');
  const filename = album.id;
  art.load('assets/covers/'+encodeURIComponent(filename)+'.jpg').then(()=>status.hidden=true).catch(()=>{
    status.textContent='Artwork unavailable. Reload to try again.';
  });

  let start,dragged;
  function interact(e) {
    if (start && Math.hypot(e.clientX-start.x,e.clientY-start.y)>7) dragged=true;
    pointAt(art,e);
  }
  print.onpointerdown=e=>{
    start={x:e.clientX,y:e.clientY};
    dragged=false;
    e.target.setPointerCapture(e.pointerId);
    interact(e);
  };
  print.onpointermove=interact;
  print.onpointerup=print.onpointercancel=print.onpointerleave=()=>{
    start=null;
    art.pointer=null;
  };
  cover.onclick=caption.onclick=e=>{
    if (e.currentTarget===cover && dragged && e.detail) return;
    album.trigger=e.currentTarget;
    history.pushState({fromGallery:true},'','#'+album.id);
    renderView();
  };
}
template.remove();

function setMotion(value) {
  enabled=value;
  if (!enabled) { movement?.cancel(); reveal?.cancel(); }
  if (!entered) {
    if (!value && signature.flight) finishEntry();
    else signature.setMotion(value);
  }
  motion.setAttribute('aria-checked',String(enabled));
  $('.hint').style.visibility=enabled?'visible':'hidden';
  albums.forEach(updateAnimation);
}
setMotion(enabled);
function rememberMotion() {
  try {
    if (enabled && reduced.matches) sessionStorage.setItem(motionOptIn,'on');
    else sessionStorage.removeItem(motionOptIn);
  } catch { /* Keep the current page interactive when storage is blocked. */ }
}
reduced.addEventListener('change',()=>{
  setMotion(!reduced.matches);
  rememberMotion();
});
motion.onclick=e=>{
  setMotion(!enabled);
  rememberMotion();
  if (!entered && e.detail) intro.focus({preventScroll:true});
};
let densityFrame;
density.oninput=()=>{
  cancelAnimationFrame(densityFrame);
  densityFrame=requestAnimationFrame(()=>{
    for (const {art} of albums) {
      art.density=Number(density.value);
      art.build();
    }
  });
};

let spotifyReady, activePlayer;
function spotifyAPI() {
  if (spotifyReady) return spotifyReady;
  spotifyReady=new Promise(resolve=>{
    const script=document.createElement('script');
    window.onSpotifyIframeApiReady=resolve;
    script.src='https://open.spotify.com/embed/iframe-api/v1';
    script.onerror=()=>resolve(null);
    document.head.append(script);
  });
  return spotifyReady;
}

function unmountPlayer() {
  const old=activePlayer;
  activePlayer=null;
  if (!old) return;
  clearTimeout(old.timeout);
  setPlaying(old.album,false);
  old.controller?.destroy();
  $('#embed').hidden=false;
  $('#embed').replaceChildren();
}

function setPlaying(collection,playing) {
  // A chart song can keep playing while the visitor scrolls back through the gallery.
  if (collection===topTen) albums.forEach(({art})=>{art.playing=playing;});
  else collection.art.playing=playing;
}

async function mountPlayer(album,song) {
  const session={album};
  activePlayer=session;
  const api=await Promise.race([spotifyAPI(),new Promise(resolve=>setTimeout(()=>resolve(null),5000))]);
  if (session!==activePlayer) return;
  const embed=$('#embed');
  const uri='spotify:track:'+song.spotify;
  const show=()=>{
    if (session===activePlayer) {
      embed.hidden=false;
      $('#player p').hidden=true;
      clearTimeout(session.timeout);
    }
  };
  session.timeout=setTimeout(()=>{
    if (session!==activePlayer) return;
    embed.hidden=true;
    $('#player p').textContent='Player unavailable. Use the Spotify link below.';
  },10000);
  if (api) {
    const slot=document.createElement('div');
    embed.replaceChildren(slot);
    try {
      api.createController(slot,{uri,width:'100%',height:80,theme:'dark'},controller=>{
        if (session!==activePlayer) return controller.destroy();
        session.controller=controller;
        controller.addListener('ready',show);
        controller.addListener('playback_update',({data})=>{
          if (session!==activePlayer || (data.playingURI && data.playingURI!==uri)) return;
          setPlaying(album,data.isPaused===false && !data.isBuffering);
        });
      });
      const frame=embed.querySelector('iframe');
      if (frame) {
        frame.title='Spotify player — '+song.title;
      }
      return;
    } catch {
      // Preserve the ordinary paused embed if the API is unavailable.
    }
  }
  const iframe=document.createElement('iframe');
  iframe.title='Spotify player — '+song.title;
  iframe.allow='encrypted-media; fullscreen; picture-in-picture';
  iframe.src='https://open.spotify.com/embed/track/'+song.spotify+'?theme=0';
  iframe.onload=show;
  embed.replaceChildren(iframe);
}

let messageTimer;
function feedback(message) {
  clearTimeout(messageTimer);
  $('#feedback').textContent=message;
  if (message) messageTimer=setTimeout(()=>feedback(''),2000);
}
$('#share').onclick=async()=>{
  const album=albums[current];
  const url=new URL('#'+album.id,location.href).href;
  try {
    await navigator.clipboard.writeText(url);
    if (albums[current]===album) feedback('Link copied');
  } catch {
    if (albums[current]===album) window.prompt('Copy album link',url);
  }
};
const save=$('#save');
save.onclick=async()=>{
  const album=albums[current];
  if (!album.art.cells) return feedback('Art is loading');
  save.disabled=true;
  try {
    const png=await album.art.exportPNG();
    const link=document.createElement('a');
    link.href=URL.createObjectURL(png);
    link.download=album.id+'-ascii.png';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    if (albums[current]===album) feedback('PNG ready');
  } catch {
    if (albums[current]===album) feedback('Save failed. Try again.');
  } finally {
    save.disabled=false;
  }
};

let selected=0;
const waveform=albums[0].caption.querySelector('svg');
const countFormat=new Intl.NumberFormat('en-US');

function renderSongs(album,list) {
  list.replaceChildren();
  album.songs.forEach((song,index)=>{
    const li=document.createElement('li');
    const button=document.createElement('button');
    button.setAttribute('aria-label',
      'Select '+(index+1)+'. '+song.title+(song.explicit?', explicit':'')+', '+countFormat.format(song.plays)+' plays');
    button.innerHTML='<span class="rank"></span><span class="track-name"></span>'+
      '<span class="selector"></span><span class="count"></span>';
    button.querySelector('.rank').textContent=String(index+1).padStart(2,'0');
    const name=button.querySelector('.track-name');
    name.textContent=song.title;
    if (song.explicit) {
      const badge=document.createElement('span');
      badge.textContent='E';
      badge.title='Explicit';
      name.append(badge);
    }
    button.querySelector('.selector').append(waveform.cloneNode(true));
    button.querySelector('.count').textContent=countFormat.format(song.plays);
    button.onclick=()=>{
      if (index!==selected || !activePlayer || $('#embed').hidden) selectTrack(index);
      const bottom=album===topTen?main.getBoundingClientRect().bottom:innerHeight;
      if ($('#player').getBoundingClientRect().bottom>bottom) {
        player.scrollIntoView({block:'nearest',behavior:enabled && !reduced.matches?'smooth':'instant'});
      }
    };
    li.append(button);
    list.append(li);
  });
}

function selectTrack(index,initial=false) {
  const gallery=current<0;
  const album=gallery?topTen:albums[current];
  const list=gallery?$('#chart-songs'):$('#songs');
  const song=album.songs[index];
  clearTimeout(pendingPlayer);
  unmountPlayer();
  selected=index;
  list.querySelectorAll('button').forEach((row,i)=>row.setAttribute('aria-pressed',String(i===index)));
  if (gallery) topTen.selected=index;
  else listen.ariaLabel='Listen to '+song.title;
  const slot=gallery?chartSlot:albumSlot;
  if (player.parentElement!==slot) slot.append(player);
  const link=player.querySelector('a');
  link.href='https://open.spotify.com/track/'+song.spotify;
  link.firstChild.textContent=song.title+' on Spotify ';
  $('#player p').textContent='Loading '+song.title+'…';
  $('#player p').hidden=false;
  if (!gallery && !initial && enabled && album.art.running) {
    album.art.flight=null;
    album.art.spread=0;
    album.art.assembleFrom(album.art);
  }
  pendingPlayer=setTimeout(()=>mountPlayer(album,song),initial && enabled && !gallery?400:0);
}

renderSongs(topTen,$('#chart-songs'));
jump.onclick=()=>{
  chart.scrollIntoView({block:'start'});
  $('#chart-title').focus({preventScroll:true});
};
// The chart only needs a live embed when it comes into view after entry.
const chartVisibility=new IntersectionObserver(([entry])=>{
  if (entry.isIntersecting && entered && current<0 && !activePlayer) {
    selectTrack(topTen.selected??0,true);
  }
},{root:main});
chartVisibility.observe(chart);

function renderView() {
  if (!entered) return;
  const index=albums.findIndex(item=>'#'+item.id===location.hash);
  if (index===current) return;
  const open=index>=0, switching=open && current>=0;
  const album=albums[open?index:current];
  if (switching && enabled) album.art.assembleFrom(albums[current].art);
  const {print:printArea,caption,cover,title,year}=album;
  const from=printArea.getBoundingClientRect();
  current=index;
  movement?.cancel();
  reveal?.cancel();
  clearTimeout(pendingPlayer);
  unmountPlayer();
  document.body.classList.toggle('detail',open);
  $('.hint .touch').textContent=open?'Drag or swipe':'Drag on art';
  $('.brand').hidden=jump.hidden=chart.hidden=open;
  listen.hidden=back.hidden=actions.hidden=!open;
  feedback('');
  albums.forEach(item=>{
    item.stage.hidden=open && item!==album;
    item.cover.hidden=item.caption.hidden=open;
    item.art.pointer=null;
    updateAnimation(item);
  });
  main.ariaLabel=open?title:'Album gallery';
  document.title=open?title+' — NIKI ASCII Archive':'NIKI — ASCII Archive';
  if (open) {
    main.scrollTop=0;
    window.scrollTo(0,0);
    previous.disabled=index===0;
    next.disabled=index===albums.length-1;
    listen.classList.toggle('long',title.length>10);
    $('.listen .title').textContent=title;
    $('.credit .year').textContent=year;
    renderSongs(album,$('#songs'));
    selectTrack(0,true);
    if (enabled && !switching) album.art.scatter(.62,0,540);
    if (!switching) back.focus({preventScroll:true});
    else if (document.activeElement===document.body || document.activeElement.disabled) {
      (next.disabled?previous:next).focus({preventScroll:true});
    }
  } else {
    album.stage.scrollIntoView({block:'center'});
    (album.trigger||cover).focus({preventScroll:true});
  }
  const to=printArea.getBoundingClientRect();
  const duration = open ? 440 : 320;
  const ease = 'cubic-bezier(.2,0,0,1)';
  if (!switching && enabled) {
    const x=from.x-to.x+(from.width-to.width)/2;
    const y=from.y-to.y+(from.height-to.height)/2;
    movement=printArea.animate([
      {transform:'translate('+x+'px,'+y+'px) scale('+from.width/to.width+')'},
      {transform:'none'}
    ],{duration,easing:ease});
  }
  if (!enabled) return;
  const delay=reduced.matches||switching?0:(open?155:50);
  reveal=(open?listen:caption).animate(
    reduced.matches||switching?[{opacity:0},{opacity:1}]:
    [{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],
    {duration:reduced.matches?120:switching?200:duration-delay,delay,fill:'backwards',easing:ease}
  );
}
function step(delta) {
  const album=albums[current+delta];
  if (current<0 || !album) return;
  history.replaceState(history.state,'','#'+album.id);
  renderView();
}
// Only a quick, deliberate horizontal flick navigates. Slow drags keep
// sculpting the field and vertical movement belongs to the browser.
let swipe;
main.addEventListener('pointerdown',e=>{
  swipe=null;
  if (current<0 || !e.isPrimary || e.pointerType!=='touch' ||
      e.target.closest('button,a,input,#player')) return;
  swipe={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,index:current};
});
main.addEventListener('pointercancel',()=>swipe=null);
main.addEventListener('pointerup',e=>{
  const start=swipe;
  swipe=null;
  if (!start || start.id!==e.pointerId || start.index!==current) return;
  const dx=e.clientX-start.x, dy=e.clientY-start.y;
  const elapsed=e.timeStamp-start.time;
  if (Math.abs(dx)>Math.max(64,Math.abs(dy)*1.65,elapsed*.32) && elapsed<560) {
    step(dx<0?1:-1);
  }
});
previous.onclick=()=>step(-1);
next.onclick=()=>step(1);
back.onclick = () => {
  if (history.state?.fromGallery) history.back();
  else {
    history.replaceState(null,'',location.pathname+location.search);
    renderView();
  }
};
window.addEventListener('hashchange',renderView);
window.addEventListener('keydown',e => {
  if (!entered && e.key==='Enter' && e.target!==motion) {
    e.preventDefault();
    if (!e.repeat) enter();
    return;
  }
  if (current>=0 && !e.altKey && !e.metaKey && !e.ctrlKey && e.target!==density) {
    if (e.key==='ArrowRight' || e.key==='ArrowLeft') {
      e.preventDefault();
      step(e.key==='ArrowRight'?1:-1);
    }
  }
  if (e.key === 'Escape' && !back.hidden && !document.fullscreenElement) back.click();
});
renderView();

full.hidden = !document.fullscreenEnabled;
full.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    full.hidden = true;
  }
};
document.onfullscreenchange = () => {
  const active = !!document.fullscreenElement;
  full.classList.toggle('active',active);
  full.title = full.ariaLabel = active ? 'Exit fullscreen' : 'Enter fullscreen';
};


