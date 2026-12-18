// 沿街看上海 · 分区加载和弱网恢复
window.PJNetwork = function createNetwork(){
'use strict'
// HTTP edition. Recover original compressed bytes directly from same-origin static storage.
// Four to six simultaneous reads hide latency. Mesh creation stays sequential on the game clock.
const available=window.PJBooks.files
const inflight=new Map(),warm=new Map(),pending=[]
const log={loaded:0,hits:0,failed:0,read:0,high:0,requests:0,active:0,latest:'',recent:[]}
const debug=false
const safe=key=>Object.hasOwn(available,key)
const slots=navigator.connection?.saveData||navigator.connection?.effectiveType==='2g'?3:6
const limit=slots===3?6500000:13600000
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const hex=b=>[...new Uint8Array(b)].map(v=>v.toString(16).padStart(2,'0')).join('')
let lastNote=0,received=0
const ledger=log
function note(status,force=false){
 if(performance.now()-lastNote<110&&!force)return
 const msg=document.getElementById('loadBytes')
 if(!msg||document.getElementById('splash')?.hidden)return
 msg.textContent=(status||'街区加载中')+'　'+(received/1e6).toFixed(1)+' MB'
 lastNote=performance.now()
}
async function fetchPage(key,retrying){
 const [hash,length]=available[key]
 if(!/^[\da-f]{64}$/.test(hash)||!Number.isSafeInteger(length)||length<=0)throw Error('街区索引不完整')
 const route=window.PJBooks.dir+hash.slice(0,32)+'.bin'
 return fetchAdaptive(route,length,hash,retrying)
}
// GitHub Pages transport. The second URL reads the very same public git tree.
// Split only a slow transfer. A strong route or a normal HTTP cache hit stays a single GET.
const originTree='https://raw.githubusercontent.com/buruqu/pujiang-after-rain/ef58ed77c0057050725a46c7d1454b4d2d26ed36/'
const hosted=location.hostname==='buruqu.github.io'&&location.pathname.startsWith('/pujiang-after-rain/')
const stamp=performance.getEntriesByType('resource').find(e=>e.name.includes('/walk-')&&e.name.endsWith('.js'))
let gentle=hosted&&!!stamp&&stamp.duration>3200
let rawBlocked=false,lastHost=0,netActive=0
const born=performance.now()
function slowLink(){
 const elapsed=performance.now()-born
 return elapsed<5000?stamp?.duration>9200:received/elapsed<240
}
const waiter=[], routes=[{open:0,avg:0},{open:0,avg:0}]
const sliceBytes=96*1024
const shelfName='pujiang-after-rain-tiles-1'
const sizes=new Map(Object.values(available).map(([hash,size])=>[hash.slice(0,32),size]))
let shelfTask,pruning=Promise.resolve()
async function shelf(){
 if(!hosted||!crypto.subtle)return
 try{
  if(!shelfTask)shelfTask=caches.open(shelfName)
  return await shelfTask
 }catch{return null}
}
// Only validated, complete public assets are eligible for reuse. Do not cache player state.
function saveToShelf(path,data){
 if(!hosted||!crypto.subtle||data.length<11000)return
 pruning=pruning.then(async()=>{
  const c=await shelf()
  if(!c)return
  const existing=await c.keys()
  const key=req=>sizes.get(new URL(req.url).pathname.split('/').pop().slice(0,32))||0
  let n=existing.reduce((t,r)=>t+key(r),data.length)
  for(const r of existing){
   if(n<=72*1024*1024)break
   if(await c.delete(r))n-=key(r)
  }
  await c.put(path,new Response(data,{headers:{'Content-Type':'application/octet-stream'}}))
 }).catch(()=>{})
}
async function throttle(){
 if(netActive>=6)await new Promise(ok=>waiter.push(ok))
 else netActive++
}
function unlock(){
 const wake=waiter.shift()
 if(wake)wake()
 else netActive--
}
function host(avoid){
 if(!hosted||rawBlocked||!gentle||!crypto.subtle)return 0
 // Start with a single connection to the repository on slow routes. A healthy
 // Pages download never waits on a second hostname.
 if(avoid===1||(!routes[1].avg&&routes[1].open)||(!slowLink()&&avoid==null))return 0
 if(avoid===0)return 1
 const cost=routes.map(x=>(x.open+1)*(x.avg||1600))
 if(cost[0]===cost[1])return lastHost++%2
 return cost[1]<cost[0]?1:0
}
// 先校验完整缓存。慢网时分段读取，拼回后仍按索引校验。
async function fetchAdaptive(route,length,hash,retrying){
 const cache=await shelf()
 if(cache&&!retrying){
  try{
   const item=await cache.match(route)
   if(item){
    const bytes=new Uint8Array(await item.arrayBuffer())
    if(bytes.byteLength===length&&hex(await crypto.subtle.digest('SHA-256',bytes))===hash){
     log.hits++;received+=length;note('正在读取街景');return bytes
    }
    await cache.delete(route)
   }
  }catch{}
 }
 const data=new Uint8Array(length)
 let end=0,cancelled=false,all=false,partial=false,remote=false
 const claim=()=>{
  const from=end
  end=Math.min(length,end+(gentle?(slowLink()?sliceBytes:3*sliceBytes):length))
  return [from,end]
 }
 async function worker(){
  while(!cancelled&&!all&&end<length){
   let [at,to]=claim(),avoid=null,failures=0
   while(!cancelled&&!all&&at<to){
    await throttle()
    if(cancelled||all){unlock();return}
    const channel=host(avoid),pool=routes[channel]
    const url=channel?originTree+route:route
    const start=performance.now()
    const ctrl=new AbortController()
    let timer,watch,bytes=0
    const reset=()=>{
     clearTimeout(timer)
     timer=setTimeout(()=>ctrl.abort(),channel&&pool.avg===0?7200:21000)
    }
    pool.open++
    reset()
    if(!gentle&&hosted)watch=setTimeout(()=>{if(slowLink())gentle=true},6000)
    try{
     const range=at>0||to!==length
     const headers=range?{Range:'bytes='+at+'-'+(to-1)}:{}
     const res=await fetch(url,{headers,signal:ctrl.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:range?'no-store':retrying?'reload':'force-cache'})
     if(!res.ok||![200,206].includes(res.status)){await res.body?.cancel();throw Error('街景响应异常 '+res.status)}
     if(channel)remote=true
     if(res.status===206){
      const cr=res.headers.get('Content-Range')
      if(cr&&cr!=='bytes '+at+'-'+(to-1)+'/'+length){await res.body?.cancel();throw Error('区块位置不符')}
      partial=true
     }else if(range){
      // Some caches ignore Range. A validated complete response can satisfy the whole job.
      const full=new Uint8Array(await res.arrayBuffer())
      if(full.length!==length)throw Error('街区文件被截断')
      data.set(full);received+=full.length;all=true;note();return
     }
     const reader=res.body.getReader()
     reset()
     for(;;){
      const {done,value}=await reader.read()
      if(done)break
      if(cancelled||all){await reader.cancel();return}
      if(at+value.length>to){await reader.cancel();throw Error('数据页长度超出')}
      data.set(value,at);at+=value.length;received+=value.length;bytes+=value.length
      reset();note()
     }
     if(at!==to)throw Error('街区文件被截断')
     const cost=(performance.now()-start)*Math.min(1,sliceBytes/Math.max(1,bytes))
     pool.avg=pool.avg?pool.avg*.78+cost*.22:cost
    }catch(e){
     if(cancelled||all)return
     if(!hosted)throw e
     gentle=true
     if(channel&&(e.name==='TypeError'||e.name==='AbortError'||!pool.avg&&!bytes))rawBlocked=true
     avoid=channel
     pool.avg=Math.max(pool.avg,8000)
     if(++failures>2||at>=to)throw e
     // Keep every good prefix in this job, even across a switch of GitHub endpoints.
     note('网络波动，正在续传',true)
     await pause(250*failures)
    }finally{
     clearTimeout(timer);clearTimeout(watch);pool.open--;unlock()
    }
   }
  }
 }
 try{
  const workers=gentle&&length>sliceBytes?2:1
  await Promise.all(Array.from({length:workers},worker))
  if(crypto.subtle&&hex(await crypto.subtle.digest('SHA-256',data))!==hash){
   if(remote)rawBlocked=true
   throw Error('街区数据校验失败')
  }
  if(partial||remote)saveToShelf(route,data)
  return data
 }finally{cancelled=true}
}

async function run(job){
 const {key}=job
 log.active++;log.requests++;log.high=Math.max(log.high,log.active);log.latest=key
 try{
  let data
  try{data=await fetchPage(key,false)}catch{
   note('网络波动，正在重试',true);await pause(380)
   data=await fetchPage(key,true)
  }
  log.read+=data.length;log.loaded++
  if(debug){log.recent.push([key,data.length,Math.round(performance.now())]);if(log.recent.length>4096)log.recent.shift()}
  if(job.prefetch&&warm.has(key))warm.get(key).bytes=data
  job.resolve(data)
 }catch(err){
  warm.delete(key);log.failed++;job.reject(Error('未能加载街区，请检查网络',{cause:err}))
 }finally{log.active--;inflight.delete(key);pump()}
}
function pump(){
 while(pending.length&&log.active<slots)run(pending.shift())
}
function request(key,prefetch){
 const hit=inflight.get(key)
 if(hit){
  log.hits++
  if(!prefetch){
   hit.prefetch=false
   const i=pending.indexOf(hit)
   if(i>0){pending.splice(i,1);pending.unshift(hit)}
  }
  return hit.promise
 }
 let resolve,reject
 const promise=new Promise((ok,no)=>{resolve=ok;reject=no})
 const job={key,promise,resolve,reject,prefetch}
 inflight.set(key,job)
 if(prefetch)pending.push(job);else pending.unshift(job)
 pump()
 return promise
}
function forget(k){
 warm.delete(k)
 const job=inflight.get(k)
 if(!job?.prefetch)return
 const i=pending.indexOf(job)
 if(i>=0){pending.splice(i,1);inflight.delete(k);job.resolve(null)}
}
// The scene queue passes concrete names even for texture groups. Keep only its current lookahead.
// 预取只排入字节队列。场景主循环按需解压、建网格。
function anticipate(keys,clear=false){
 if(clear){
  const keep=new Set(keys)
  for(const k of warm.keys())if(!keep.has(k))forget(k)
 }
 let total=0
 for(const k of warm.keys())total+=available[k][1]
 for(const key of keys){
  if(warm.size>=slots+3)break
  if(!safe(key)||warm.has(key)||inflight.has(key))continue
  const size=available[key][1]
  if(total+size>limit)break
  warm.set(key,{bytes:null});total+=size
  request(key,true).catch(()=>{})
 }
}
async function compressed(key){
 if(!safe(key))throw Error('缺少分区索引 '+key)
 const item=warm.get(key)
 warm.delete(key)
 if(item?.bytes){log.hits++;return item.bytes}
 return request(key,false)
}


return {ledger, anticipate, compressed}
}
