// Compare paragraphs in reading order. Bound memory for unusually long manuscripts.
function changedParagraphs(a,b){
  const lines=s=>s.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
  const left=lines(a),right=lines(b);
  if(left.length*right.length>1000000)return '<p>Large article. Compare the formatted versions below.</p>';
  const lengths=Array.from({length:left.length+1},()=>new Uint32Array(right.length+1));
  for(let i=left.length-1;i>=0;i--)for(let j=right.length-1;j>=0;j--)
    lengths[i][j]=left[i]===right[j]?1+lengths[i+1][j+1]:Math.max(lengths[i+1][j],lengths[i][j+1]);
  let i=0,j=0,html='';
  while(i<left.length||j<right.length){
    if(left[i]===right[j]){i++;j++;continue}
    if(j===right.length||i<left.length&&lengths[i+1][j]>=lengths[i][j+1])
      html+='<p class="old-text">− '+esc(left[i++])+'</p>';
    else html+='<p class="new-text">+ '+esc(right[j++])+'</p>';
  }
  return html||'<p>No wording changes found. Check formatting below.</p>';
}
function previewVersion(backup,when){
  if(!adminAuth)return;
  const old=backup.article;
  const current=(backup.articleType==='sandbox'?SANDBOX_POSTS:POSTS).find(p=>String(p.id)===String(backup.articleId));
  const dialog=document.createElement('dialog');
  dialog.className='version-review';
  dialog.setAttribute('aria-label','Compare saved version');
  const article=(label,p)=>'<section><h3>'+label+'</h3>'+(p?
    '<h2>'+esc(p.title)+'</h2><small>'+esc([p.date,p.cat,p.subcat,p.lang].filter(Boolean).join(' · '))+'</small><div class="pbody '+(p.html?'richbody':'')+'">'+postContent(p)+'</div>':
    '<p>Current article unavailable.</p>')+'</section>';
  dialog.innerHTML='<form method="dialog"><strong>Backup · '+esc(when)+'</strong><button class="editbtn">Close</button></form>'+
    '<div class="version-pair">'+article('Saved version',old)+article('Current article',current)+'</div>';
  document.body.append(dialog);
  dialog.onclose=()=>dialog.remove();
  dialog.showModal();
  if(current&&old){
    const [before,after]=dialog.querySelectorAll('.version-pair section');
    const changes=changedParagraphs(before.innerText.split('\n').slice(1).join('\n'),after.innerText.split('\n').slice(1).join('\n'));
    dialog.querySelector('form').insertAdjacentHTML('afterend','<details open><summary>Text changes · − saved only / + current only</summary>'+changes+'</details>');
  }
}
async function downloadWritings(button){
  if(!adminAuth)return;
  button.disabled=true;
  button.textContent='Preparing file…';
  try{
    const data=await window.exportWritings();
    if(!adminAuth||!window.isFirebaseOwner())return;
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    link.download='DKBlog-'+data.exportedAt.slice(0,10)+'.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
  }catch(error){console.error(error);alert('Could not download all writings. Check your connection and try again.')}
  finally{button.disabled=false;button.textContent='Download writings (.json)'}
}
function mailActivity(entry){
  if(!adminAuth)return;
  const host=document.getElementById('mail-activity');
  const key='dk-mail-log-'+window.getCurrentFirebaseUser().uid;
  try{
    const list=JSON.parse(localStorage.getItem(key)||'[]');
    if(entry){
      list.unshift({...entry,time:new Date().toLocaleString()});
      list.length=Math.min(list.length,50);
      localStorage.setItem(key,JSON.stringify(list));
    }
    host.innerHTML=list.length?'<details><summary>Recent sends from this browser</summary>'+
      list.map(item=>'<p>'+esc(item.time)+' · '+esc(item.subject)+' · '+esc(item.status)+'</p>').join('')+'</details>':'';
  }catch{host.textContent='Local send history unavailable.'}
}
function articleStats(views){
  const articles=new Map();
  for(const view of views){
    const id=/^\/post\/(\d+)\/?$/.exec(view.path)?.[1];
    if(!id)continue;
    if(!articles.has(id))articles.set(id,{id,views:0,readers:new Set()});
    const item=articles.get(id);
    item.views++;
    if(view.visitorId)item.readers.add(view.visitorId);
  }
  const rows=[...articles.values()].sort((a,b)=>b.views-a.views).map(item=>
    '<tr><td><a href="/post/'+item.id+'">'+esc(POSTS.find(p=>String(p.id)===item.id)?.title||item.id)+'</a></td><td>'+item.views+'</td><td>'+item.readers.size+'</td></tr>');
  return '<section class="analytics-card"><h4>Article views · selected period</h4>'+(rows.length?
    '<table class="analytics-table"><thead><tr><th>Article</th><th>Views</th><th>Browsers</th></tr></thead><tbody>'+rows.join('')+'</tbody></table>':'<p>No recorded article views.</p>')+'</section>';
}
