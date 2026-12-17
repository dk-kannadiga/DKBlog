window.DKReader=(()=>{
  const key='dk-reading-v1';
  let data={},cleanup;
  try{data=JSON.parse(localStorage.getItem(key))||{}}catch{}
  const marks=(data.marks??={}),positions=(data.positions??={}),done=(data.done??={});
  function save(){
    try{localStorage.setItem(key,JSON.stringify(data));return true}catch{return false}
  }
  function leave(){cleanup?.();cleanup=null}
  function shelf(){
    const host=document.getElementById('reading-shelf');
    if(!host)return;
    const saved=Object.entries(marks).reverse();
    host.innerHTML='<div class="read-controls"><button class="sbtn">ಯಾವುದಾದರೂ ಒಂದು ಬರಹ</button>'+
      '<button class="sbtn" aria-expanded="false">ಉಳಿಸಿದ ಬರಹಗಳು ('+saved.length+')</button></div><div class="saved-list" hidden></div>';
    const [random,show]=host.querySelectorAll('button'),list=host.querySelector('.saved-list');
    random.onclick=async()=>{
      random.disabled=true;
      try{
        await ensureAllPosts();
        if(POSTS.length&&host.closest('.page.on')&&random.isConnected)go('post',POSTS[Math.floor(Math.random()*POSTS.length)].id);
      }catch{alert('ಬರಹಗಳನ್ನು ತರಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.')}finally{random.disabled=false}
    };
    show.onclick=()=>{
      list.hidden=!list.hidden;
      show.setAttribute('aria-expanded',String(!list.hidden));
    };
    if(!saved.length)list.textContent='ಬರಹವನ್ನು ಇಲ್ಲಿ ಉಳಿಸಲು ಓದುವಾಗ ☆ ಒತ್ತಿ.';
    for(const [id,title] of saved){
      const row=document.createElement('div');
      row.innerHTML='<a></a><button class="editbtn">ತೆಗೆದುಹಾಕಿ</button>';
      row.firstChild.textContent=title;
      row.firstChild.href='/post/'+encodeURIComponent(id);
      row.lastChild.onclick=()=>{
        delete marks[id];save();shelf();host.querySelector('[aria-expanded]').click();
      };
      list.append(row);
    }
    const last=positions[data.last];
    if(last){
      const link=document.createElement('a');
      link.href='/post/'+encodeURIComponent(data.last)+'?resume=1';
      link.textContent='ಓದು ಮುಂದುವರಿಸಿ · '+last.title;
      host.append(link);
    }
  }
  function collection(posts,host){
    if(!posts.length)return;
    const list=host.querySelector('.collection-post-list');
    let completed=0;
    [...list.children].forEach((row,i)=>{
      const id=posts[i].id;
      if(done[id])completed++;
      const status=done[id]?'✓ ಓದಿದೆ':positions[id]?'ಓದುತ್ತಿದ್ದೀರಿ':'';
      if(status)row.querySelector('small').append(' · '+status);
    });
    list.insertAdjacentHTML('beforebegin','<p class="series-count">'+posts.length+' ಬರಹಗಳಲ್ಲಿ '+completed+' ಓದಿದ್ದೀರಿ</p>');
  }
  function open(post,host){
    leave();
    if(!host.closest('.page.on'))return;
    const body=host.querySelector('.pbody'),id=post.id;
    const words=body.innerText.trim().split(/\s+/).filter(Boolean).length;
    const bar=document.createElement('div');
    bar.className='reader-bar';
    bar.innerHTML='<div class="read-controls"><small>ಸುಮಾರು '+Math.max(1,Math.ceil(words/180))+' ನಿಮಿಷ ಓದು</small><button class="sbtn mark"></button><button class="sbtn settings" aria-expanded="false">ಅಕ್ಷರ ಗಾತ್ರ</button></div>'+
      '<div class="read-options" hidden><label>ಗಾತ್ರ <input type="range" min="90" max="160" step="10"></label><label>ಸಾಲಿನ ಅಂತರ <input type="range" min="16" max="26"></label><label>ಅಗಲ <input type="range" min="70" max="100" step="5"></label><button class="editbtn">ಮರುಹೊಂದಿಸಿ</button></div>';
    body.before(bar);
    const controls=bar.firstChild,mark=bar.querySelector('.mark'),settings=bar.querySelector('.settings'),options=bar.lastChild;
    function reflect(){
      mark.textContent=marks[id]?'★ ಉಳಿಸಲಾಗಿದೆ':'☆ ಉಳಿಸಿ';
      mark.setAttribute('aria-pressed',String(!!marks[id]));
    }
    reflect();
    mark.onclick=()=>{
      if(marks[id])delete marks[id];else marks[id]=post.title;
      if(!save())alert('ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.');
      reflect();
    };
    settings.textContent='ಓದುವ ಆಯ್ಕೆಗಳು';
    settings.onclick=()=>{options.hidden=!options.hidden;settings.setAttribute('aria-expanded',String(!options.hidden))};
    const focus=document.createElement('button');
    focus.className='sbtn quiet-reading';
    function quiet(on){
      document.body.classList.toggle('reading-only',on);
      focus.textContent=on?'× ಮುಚ್ಚಿ':'ಏಕಾಗ್ರ ಓದು';
      focus.setAttribute('aria-pressed',String(on));
    }
    quiet(false);
    focus.onclick=()=>quiet(!document.body.classList.contains('reading-only'));
    const escape=e=>{if(e.key==='Escape')quiet(false)};
    document.addEventListener('keydown',escape);
    options.append(focus);
    const [size,spacing,width]=options.querySelectorAll('input');
    function apply(){
      body.style.fontSize=size.value/100+'rem';
      body.style.lineHeight=spacing.value/10;
      body.style.maxWidth=width.value+'%';
      body.style.marginInline='auto';
    }
    function defaults(){
      size.value=100;spacing.value=post.cc==='poem'?21:20;width.value=100;
      body.style.cssText='';
    }
    defaults();
    if(data.layout){
      [size.value,spacing.value,width.value]=data.layout;
      apply();
    }
    options.oninput=()=>{apply();data.layout=[size.value,spacing.value,width.value];save()};
    options.querySelector('button').onclick=()=>{defaults();delete data.layout;save()};
    const offset=()=>document.querySelector('header').offsetHeight+16;
    const jump=top=>scrollTo({top,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    const headings=[...body.querySelectorAll('h2,h3,h4')].filter(h=>h.textContent.trim());
    if(headings.length>=2){
      const toc=document.createElement('details');
      toc.innerHTML='<summary>ಈ ಬರಹದಲ್ಲಿ · '+headings.length+' ವಿಭಾಗಗಳು</summary>';
      for(const h of headings){
        const link=document.createElement('button');
        link.textContent=h.textContent.trim();
        link.onclick=()=>{toc.open=false;jump(scrollY+h.getBoundingClientRect().top-offset())};
        toc.append(link);
      }
      bar.append(toc);
    }
    const up=document.createElement('button');
    up.className='reader-top';up.textContent='↑ ಮೇಲಕ್ಕೆ';up.hidden=true;
    up.onclick=()=>jump(0);
    bar.append(up);
    const resume=positions[id];
    if(resume){
      const button=document.createElement('button');
      button.className='sbtn';button.textContent='ಓದು ಮುಂದುವರಿಸಿ';
      button.onclick=()=>{
        const rect=body.getBoundingClientRect();
        jump(scrollY+rect.top+resume.fraction*rect.height-offset());
      };
      controls.append(button);
      if(new URLSearchParams(location.search).has('resume')){
        history.replaceState(history.state,'',location.pathname);
        requestAnimationFrame(()=>{if(button.isConnected)button.click()});
      }
    }
    let timer,dirty=false,manual=false;
    function record(){
      clearTimeout(timer);
      if(!dirty||!body.isConnected||!body.offsetHeight)return;
      dirty=false;
      const rect=body.getBoundingClientRect(),fraction=(offset()-rect.top)/rect.height;
      if(rect.bottom<=innerHeight+8){
        if(!manual)done[id]=true;
        delete positions[id];showDone();
      }else if(fraction>0.02&&!done[id]){
        positions[id]={title:post.title,fraction};data.last=id;
      }else return;
      save();
    }
    function scroll(){
      up.hidden=scrollY<650;
      dirty=true;clearTimeout(timer);timer=setTimeout(record,350);
    }
    window.addEventListener('scroll',scroll,{passive:true});
    window.addEventListener('pagehide',record);
    const end=document.createElement('button');
    end.className='sbtn';
    function showDone(){end.textContent=done[id]?'✓ ಓದಿದೆ':'ಓದಿದೆ ಎಂದು ಗುರುತಿಸಿ'}
    showDone();
    end.onclick=()=>{manual=true;if(done[id])delete done[id];else{done[id]=true;delete positions[id]}save();showDone()};
    body.after(end);
    cleanup=()=>{
      quiet(false);document.removeEventListener('keydown',escape);
      record();window.removeEventListener('scroll',scroll);window.removeEventListener('pagehide',record);
    };
  }
  function filters(){
    const host=document.getElementById('index-filters');
    const sections=[...document.querySelectorAll('#idxc .icat')];
    const rows=sections.flatMap(section=>[...section.querySelectorAll('.ii')]);
    const year=p=>String(p.date||'').match(/\b(?:19|20)\d\d\b/)?.[0]||'';
    const choices=(label,values)=>'<select aria-label="'+label+'"><option value="">'+label+'</option>'+
      [...new Set(values.filter(Boolean))].sort().reverse().map(v=>'<option>'+esc(v)+'</option>').join('')+'</select>';
    host.innerHTML='<input type="search" aria-label="ಬರಹ ಹುಡುಕಿ" placeholder="ಬರಹ ಹುಡುಕಿ">'+
      choices('ಎಲ್ಲ ವರ್ಷಗಳು',POSTS.map(year))+choices('ಎಲ್ಲ ವಿಭಾಗಗಳು',POSTS.map(p=>p.cat))+
      choices('ಎಲ್ಲ ಭಾಷೆಗಳು',POSTS.map(p=>p.lang))+'<button class="sbtn">ತೆರವುಗೊಳಿಸಿ</button><output></output>';
    const [q,y,c,l]=host.querySelectorAll('input,select');
    function update(){
      const needle=q.value.trim().toLowerCase();
      let n=0;
      for(const row of rows){
        const p=findPost(row.dataset.post);
        row.hidden=!p||!!(y.value&&year(p)!==y.value||c.value&&p.cat!==c.value||l.value&&p.lang!==l.value||
          needle&&![p.title,p.body,p.subcat].some(t=>String(t||'').toLowerCase().includes(needle)));
        if(!row.hidden)n++;
      }
      sections.forEach(s=>s.hidden=!s.querySelector('.ii:not([hidden])'));
      host.querySelector('output').textContent=n+' ಬರಹಗಳು';
    }
    host.oninput=update;
    host.querySelector('button').onclick=()=>{q.value=y.value=c.value=l.value='';update()};
    update();
  }
  return {open,leave,shelf,collection,filters};
})();
