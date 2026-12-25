import {readFile,writeFile} from 'node:fs/promises';
const host='dkblog-6c5e5.web.app', key='46f8989b41354103a2ef07f99ced8c22', site='https://'+host;
const file='scripts/indexnow-queue.json';
const get=async path=>fetch(site+'/'+path,{signal:AbortSignal.timeout(20000),cache:'no-store'});
if(process.argv[2]==='prepare'){
  const res=await get('writing-revisions.json');
  if(!res.ok && res.status!==404)throw Error('Revision fetch '+res.status);
  const previous=res.ok?await res.json():{};
  const current=JSON.parse(await readFile('writing-revisions.json','utf8'));
  const ids=Object.keys({...previous,...current}).filter(id=>/^[\w-]+$/.test(id)&&previous[id]!==current[id]);
  const urls=ids.length?[site+'/',...ids.map(id=>site+'/post/'+id+'/')]:[];
  await writeFile(file,JSON.stringify(urls));
}else{
  const urlList=JSON.parse(await readFile(file,'utf8'));
  if(urlList.length){
    const res=await get(key+'.txt');
    if(!res.ok||(await res.text()).trim()!==key)throw Error('Key not yet live');
    const result=await fetch('https://api.indexnow.org/indexnow',{method:'POST',headers:{'Content-Type':'application/json; charset=utf-8'},body:JSON.stringify({host,key,urlList}),signal:AbortSignal.timeout(30000)});
    console.log('IndexNow',urlList.length,'URLs',result.status);
    if(!result.ok)throw Error('IndexNow submission failed');
  }
}
