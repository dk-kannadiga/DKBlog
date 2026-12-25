async function checkWritingLinks(button){
  if(!adminAuth)return;
  const host=document.getElementById('link-report');
  button.disabled=true;
  host.textContent='Checking published articles…';
  try{
    await ensureAllPosts();
    const targets=new Map();
    let external=0;
    for(const p of POSTS){
      const tpl=document.createElement('template');
      tpl.innerHTML=postContent(p);
      for(const el of tpl.content.querySelectorAll('a[href],img[src]')){
        const image=el.tagName==='IMG';
        const url=new URL(el.getAttribute(image?'src':'href'),location.origin);
        const label=(image?el.alt:el.textContent).trim()||el.parentElement?.textContent.trim().slice(0,100)||'(unlabelled)';
        const key=(image?'image ':'link ')+url.href.split('#')[0];
        if(url.protocol==='data:')continue;
        if(url.origin!==location.origin){external++;continue}
        url.hash='';
        if(!targets.has(key))targets.set(key,{url,refs:[],image});
        targets.get(key).refs.push({p,label:label.slice(0,150),kind:image?(el.classList.contains('post-cover')?'Cover image':'Image'):'Link'});
      }
    }
    const issues=[];
    for(const {url,refs,image} of targets.values()){
      if(!adminAuth)return;
      const [,page,id]=url.pathname.split('/');
      let ok=false;
      try{
        if(/^\/(null|undefined)\/?$/i.test(url.pathname))ok=false;
        else if(page==='post'&&id&&!image)ok=!!findPost(id);
        else if(page==='collection'&&id&&!image)ok=!!findCollection(id);
        else{
          const response=await fetch(url,{method:'HEAD',signal:AbortSignal.timeout(8000),redirect:'error'});
          ok=response.ok&&(!image||response.headers.get('content-type')?.startsWith('image/'));
        }
      }catch{}
      if(!ok)issues.push({url,refs});
    }
    host.textContent=targets.size+' site links and images checked. '+issues.length+' need review. External references skipped: '+external+'.';
    for(const {url,refs} of issues)for(const {p,label,kind} of refs){
      const row=document.createElement('div'),title=document.createElement('strong'),detail=document.createElement('p'),edit=document.createElement('button');
      row.style.cssText='margin:1em 0;overflow-wrap:anywhere';
      title.textContent=p.title;
      detail.textContent=kind+' — '+label+' — '+url.href;
      edit.type='button';edit.className='editbtn';edit.textContent='Edit Article';
      edit.onclick=()=>{if(adminAuth&&confirm('Open this article in the editor? Save any current edits first.'))startEdit(p.id)};
      row.append(title,detail,edit);host.append(row);
    }
  }catch{host.textContent='Unable to check the articles. Please try again.'}
  finally{button.disabled=false}
}
function foldOldVersions(panel){
  if(!panel.id.startsWith('backups-'))return;
  const rows=[...panel.querySelectorAll('.article-backups__row')];
  let more=panel.querySelector('.older-versions');
  if(!more){
    more=document.createElement('button');
    more.className='editbtn older-versions';
    more.onclick=()=>{more.dataset.open=String(more.dataset.open!=='true');foldOldVersions(panel)};
    panel.append(more);
  }
  const open=more.dataset.open==='true';
  let older=0;
  rows.forEach((row,i)=>{
    const extra=i>=10&&row.dataset.pinned!=='true';
    if(extra)older++;
    row.hidden=extra&&!open;
  });
  more.hidden=!older;
  more.textContent=open?'Hide older versions':'Show older versions ('+older+')';
}
function bindPin(row,backup){
  const button=row.querySelector('.pin-version');
  row.dataset.pinned=String(!!backup.pinned);
  button.textContent=backup.pinned?'Unpin':'Pin';
  button.onclick=async()=>{
    const pinned=row.dataset.pinned!=='true';
    const id=backup.backupId;
    if(!adminAuth||pendingBackupActions.has(id))return;
    setBackupAction(id,'pin');
    try{
      await window.pinBackup(id,pinned);
      for(const copy of backupRows(id)){
        copy.dataset.pinned=String(pinned);
        copy.querySelector('.pin-version').textContent=pinned?'Unpin':'Pin';
        foldOldVersions(copy.parentElement);
      }
    }catch{alert('Unable to change the pin. Please try again.')}
    finally{setBackupAction(id)}
  };
}
const Publishing=(()=>{
  const zone='Asia/Kolkata';
  function format(date){
    return date.toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:zone})+' IST';
  }
  async function queue(){
    const host=document.getElementById('queued-writings');
    if(!host||!adminAuth)return;
    host.textContent='Checking scheduled posts…';
    try{
      const items=await window.scheduledWritings();
      if(!adminAuth)return;
      host.replaceChildren();
      for(const {article,publishAt} of items){
        const row=document.createElement('div');
        row.className='apost';
        row.innerHTML='<div class="apost-info"><strong>'+esc(article.title)+'</strong><p>'+format(publishAt.toDate())+'</p></div><button class="editbtn">Move to Sandbox</button>';
        const button=row.querySelector('button');
        button.onclick=async()=>{
          if(!confirm('Cancel publication of “'+article.title+'” and keep it as a private Sandbox article?'))return;
          button.disabled=true;
          try{
            await window.withdrawWriting(article.id);
            row.remove();
            SANDBOX_POSTS=await window.getFirestoreSandboxPosts();
            renderAdSandboxPosts();
          }catch{alert('Could not confirm cancellation. Refresh the page to see the current status.');button.disabled=false}
        };
        host.append(row);
      }
    }catch{host.textContent='Unable to load scheduled posts. Refresh to check the queue.'}
  }
  async function schedule(article,field){
    const date=new Date(field.value+':00+05:30');
    if(!Number.isFinite(date.getTime())||date<=new Date()){
      alert('Choose a future date and time in India.');field.focus();return;
    }
    if(!confirm('Schedule “'+article.title+'” for '+format(date)+'? Subscriber email will still need your approval.'))return;
    const form=field.closest('.aform');
    form.inert=true;
    try{
      if(article.date===todayStr())article.date=date.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:zone});
      // Home sorts by numeric ID. Keep scheduled posts near their release time.
      article.id=date.getTime()+crypto.getRandomValues(new Uint16Array(1))[0]%60000;
      await window.scheduleWriting(article,date);
      if(form.isConnected){clearArticleDraft();cancelForm(false)}
      await queue();
    }finally{form.inert=false}
  }
  async function compress(file){
    if(!file||!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>15000000)
      throw Error('Choose a JPG, PNG or WebP under 15 MB.');
    const image=await createImageBitmap(file);
    try{
      const canvas=document.createElement('canvas');
      for(const edge of [1440,1080,800,600,400]){
        const ratio=Math.min(1,edge/Math.max(image.width,image.height));
        canvas.width=Math.max(1,Math.round(image.width*ratio));
        canvas.height=Math.max(1,Math.round(image.height*ratio));
        canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
        const src=canvas.toDataURL('image/webp',0.82);
        if(src.length<165000&&src.startsWith('data:image/webp;base64,'))return src;
      }
      throw Error('This image is too large. Try a smaller file.');
    }finally{image.close()}
  }
  function images(){
    captureRichSelection();
    const dialog=document.createElement('dialog');
    dialog.className='version-review image-library';
    dialog.innerHTML='<form method="dialog"><strong>Article images</strong><button class="editbtn">Close</button></form>'+
      '<p>Upload a JPG, PNG or WebP. Select a picture to insert a compressed copy.</p>'+
      '<input type="file" accept="image/jpeg,image/png,image/webp"><button class="editbtn">Insert from link</button>'+
      '<p role="status"></p><div class="photo-grid"></div>';
    document.body.append(dialog);
    dialog.onclose=()=>dialog.remove();
    dialog.showModal();
    const status=dialog.querySelector('[role=status]'),grid=dialog.lastChild,input=dialog.querySelector('input');
    const insert=src=>{
      const alt=prompt('Image description for screen readers','');
      if(alt===null)return;
      dialog.close();
      richCommand('insertHTML','<img src="'+esc(src)+'" alt="'+esc(alt)+'">');
    };
    input.nextElementSibling.onclick=()=>{
      const url=prompt('Image link (https://…)');
      if(url===null)return;
      const src=safeContentUrl(url);
      if(src)insert(src);else status.textContent='Enter a valid image link.';
    };
    function show({id,name,src}){
      const card=document.createElement('div');
      card.innerHTML='<button type="button"><img loading="lazy" alt=""><span></span></button><button class="delbtn">Remove</button>';
      card.querySelector('img').src=src;
      card.querySelector('span').textContent=name;
      card.firstChild.onclick=()=>insert(src);
      card.lastChild.onclick=async()=>{
        if(!confirm('Remove this picture from the image library? Existing article copies will stay visible.'))return;
        try{await window.removeEditorImage(id);card.remove()}catch{status.textContent='Could not remove the picture.'}
      };
      grid.prepend(card);
    }
    input.disabled=true;
    window.listEditorImages().then(items=>items.forEach(show)).catch(()=>status.textContent='Could not load images.').finally(()=>input.disabled=false);
    input.onchange=async()=>{
      const file=input.files[0];if(!file)return;
      input.disabled=true;status.textContent='Preparing image…';
      try{
        const src=await compress(file);
        const {id}=await window.saveEditorImage(src,file.name);
        show({src,id,name:file.name});status.textContent='Saved. Select the picture to insert it.';
      }catch(e){status.textContent=e.message||'Upload failed.'}
      finally{input.disabled=false;input.value=''}
    };
  }
  return {queue,schedule,images,compress};
})();
