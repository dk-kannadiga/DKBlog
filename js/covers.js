const ArticleImages=(()=>{
  const keys=['coverImage','thumbnailImage'];
  const field=key=>document.getElementById('article-'+key);
  function source(value){
    const raw=String(value||'').trim();
    if(/^data:image\/webp;base64,[a-zA-Z0-9+/]+=*$/.test(raw))return raw;
    if(!/^(https:\/\/|\/(?!\/))/i.test(raw))return '';
    try{
      const url=new URL(raw,location.origin);
      if(url.protocol==='https:'&&!url.username&&!url.password)return url.href;
    }catch{}
    return '';
  }
  function thumbnail(post){
    const src=source(post.thumbnailImage)||source(post.coverImage)||source(findCollection(post.collectionId)?.coverImage);
    return src?'<img loading="lazy" alt="" style="display:block;width:100%;aspect-ratio:1200/630;object-fit:cover;border-radius:10px;margin-bottom:12px" src="'+esc(src)+'" onerror="this.remove()">':'';
  }
  function form(){
    return keys.map((key,i)=>`<div class="frow">
      <label for="article-${key}">${i?'Custom thumbnail (optional)':'Cover photo (optional)'}</label>
      <small>${i?'Leave blank to use the cover for cards and link previews.':'Upload a photo or paste an HTTPS link. 1200 × 630 works well.'}</small>
      <input type="text" id="article-${key}" placeholder="https://… or /assets/…" oninput="ArticleImages.refresh('${key}')">
      <input aria-label="Upload ${i?'thumbnail':'cover'}" type="file" accept="image/jpeg,image/png,image/webp" onchange="ArticleImages.upload('${key}',this)">
      <button type="button" class="cancelbtn" onclick="ArticleImages.clear('${key}')">Remove</button>
      <small role="status" id="${key}-status"></small>
      <img hidden id="${key}-preview" alt="Selected photo" style="max-width:100%;max-height:190px;border-radius:8px">
    </div>`).join('');
  }
  function refresh(key){
    const input=field(key),img=document.getElementById(key+'-preview'),status=document.getElementById(key+'-status');
    delete input.dataset.upload;
    input.placeholder='https://… or /assets/…';
    const url=source(input.value);
    img.hidden=true;
    status.textContent=input.value.trim()&&!url?'Enter an HTTPS image URL or /assets/ path.':'';
    if(!url){img.onerror=null;img.removeAttribute('src');return}
    if(url.startsWith('data:')){
      input.dataset.upload=url;
      input.value='';
      input.placeholder='Uploaded photo · paste a link to replace';
    }
    img.onload=()=>{img.hidden=false};
    img.onerror=()=>{img.hidden=true;status.textContent='Could not load this image.'};
    img.src=url;
  }
  function restore(post){
    for(const key of keys)if(post[key]!==undefined){
      field(key).value=post[key]||'';
      refresh(key);
    }
  }
  function clear(key){restore({[key]:''});scheduleArticleDraftSave()}
  async function upload(key,picker){
    const file=picker.files[0],input=field(key);
    if(!file)return;
    const row=picker.closest('.frow'),status=row.querySelector('[role=status]');
    row.inert=true;input.dataset.busy='1';status.textContent='Preparing photo…';
    try{
      const url=await Publishing.compress(file);
      if(input.isConnected){restore({[key]:url});scheduleArticleDraftSave()}
    }catch(error){status.textContent=error.message}
    finally{delete input.dataset.busy;picker.value='';row.inert=false}
  }
  function read(){
    return Object.fromEntries(keys.map(key=>[key,field(key)?.dataset.upload||field(key)?.value.trim()||'']));
  }
  function valid(){
    for(const [key,value] of Object.entries(read())){
      if(field(key).dataset.busy){alert('Please wait for the photo to finish processing.');return false}
      if(value&&!source(value)){field(key).focus();alert('Use an HTTPS image link or /assets/ path.');return false}
    }
    return true;
  }
  return {form,read,valid,restore,clear,refresh,upload,source,thumbnail};
})();