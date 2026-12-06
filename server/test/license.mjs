// 이용 등급 검사. 서버를 띄운 뒤 관리자 계정을 환경 변수로 주고 돌린다.
//   PB_ADMIN_EMAIL=... PB_ADMIN_PASSWORD=... node server/test/license.mjs
// 검사 계정은 끝나면 지운다.
import { randomBytes } from 'node:crypto'
import PocketBase from 'pocketbase'

const U = process.env.PB_URL ?? 'http://127.0.0.1:8090'
const tag = randomBytes(4).toString('hex')
let failed = 0
const root=new PocketBase(U); await root.collection('_superusers').authWithPassword(process.env.PB_ADMIN_EMAIL,process.env.PB_ADMIN_PASSWORD)
const st=(p)=>p.then(()=>200,(e)=>e.status)
const res=(name,ok,d='')=>{if(!ok)failed+=1;console.log(ok?'PASS':'FAIL',name,d)}
const users=(await root.collections.getOne('users'))
res('createRule/updateRule 잠금', /plan:isset/.test(users.createRule)&&/plan:isset/.test(users.updateRule), users.createRule+' | '+users.updateRule)
const anon=new PocketBase(U)
res('가입 때 등급 지정 거절', (await st(anon.collection('users').create({email:`lic-a1-${tag}@example.com`,password:'password-123',passwordConfirm:'password-123',plan:'lifetime'})))===400)
let u
try {
u=await root.collection('users').create({email:`lic-${tag}@example.com`,password:'password-123',passwordConfirm:'password-123',verified:true})
res('새 계정 기본값 free(비어 있음 포함)', !u.plan||u.plan==='free', JSON.stringify(u.plan))
const me=new PocketBase(U); me.autoCancellation(false)
me.beforeSend=(url,o)=>{o.headers={...o.headers,'X-Device-Id':'device-0001','X-Device-Name':'T'};return {url,options:o}}
await me.collection('users').authWithPassword(`lic-${tag}@example.com`,'password-123')
const sp=await st(me.collection('users').update(u.id,{plan:'lifetime'})); res('본인이 등급 수정 거절', sp===400||sp===404, String(sp))
const form=()=>{const f=new FormData();f.append('name','x');f.append('owner',u.id);f.append('document',new File(['{}'],'document.json',{type:'application/json'}));return f}
const sess=()=>me.send('/api/app/session',{method:'POST'})
let s=await sess(); res('세션에 free 판정', s.plan.tier==='free'&&!s.plan.canSave, JSON.stringify(s.plan))
res('free 저장 거절(403)', (await st(me.collection('projects').create(form())))===403)
const set=(d)=>root.collection('users').update(u.id,d)
await set({plan:'lifetime'}); s=await sess(); res('lifetime 판정', s.plan.canSave)
const rec=await me.collection('projects').create(form()); res('lifetime 저장 허용', !!rec.id)
await set({plan:'monthly',planExpires:new Date(Date.now()+864e5).toISOString().replace('T',' ')}); s=await sess()
res('만료 전 monthly 허용', s.plan.canSave&&s.plan.tier==='monthly', JSON.stringify(s.plan))
res('monthly 고치기 허용', (await st(me.collection('projects').update(rec.id,{name:'y',baseVersion:1})))===200)
await set({planExpires:new Date(Date.now()-864e5).toISOString().replace('T',' ')}); s=await sess()
res('만료된 monthly 거절 판정', !s.plan.canSave, JSON.stringify(s.plan))
res('만료 후 새로 저장 403', (await st(me.collection('projects').create(form())))===403)
res('만료 후 고치기 403', (await st(me.collection('projects').update(rec.id,{name:'z',baseVersion:2})))===403)
res('만료 후 열기(목록·보기)', (await st(me.collection('projects').getList()))===200&&(await st(me.collection('projects').getOne(rec.id)))===200)
res('만료 후 파일 받기', (await st(me.files.getToken().then(t=>fetch(me.files.getURL(rec,rec.document,{token:t})).then(r=>{if(!r.ok)throw {status:r.status}}))))===200)
await set({plan:'monthly',planExpires:''}); s=await sess(); res('만료일 없는 monthly는 이용권 아님', !s.plan.canSave)
await set({plan:'free'}); await set({plan:'monthly',planExpires:new Date(Date.now()+864e5).toISOString().replace('T',' ')})

} finally {
  if (u) await root.collection('users').delete(u.id).catch(() => {})
}
process.exit(failed ? 1 : 0)
