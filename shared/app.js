'use strict';
// APP, TABS and TITLE come from the page's own script. V holds one function per page of the menu.
const $=i=>document.getElementById(i),E=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const KEY='tc.'+APP,store={get:()=>{try{return localStorage.getItem(KEY)}catch{return S.tok}},set:v=>{S.tok=v;snap.clear();try{v?localStorage.setItem(KEY,v):localStorage.removeItem(KEY)}catch{}}};
/** The last screen this person saw, kept on their own device so the app opens at once while fresh data loads. Signing out deletes it. Staff-only guide content is never kept. */
const snap={k:KEY+'.last',clear(){try{localStorage.removeItem(this.k)}catch{}},
 save(r){try{const{content,result,token,...d}=r;localStorage.setItem(this.k,JSON.stringify({at:Date.now(),d}))}catch{this.clear()}},
 get(){try{const s=JSON.parse(localStorage.getItem(this.k));if(s&&s.d.me&&Date.now()-s.at<6048e5)return{...s.d,today:new Date().toLocaleDateString('en-CA',{timeZone:'America/New_York'})}}catch{}this.clear();return null}};
let S={stage:'load',view:TABS[0][0],team:'',pf:'all',q:'',sort:'need',lf:{},tf:{},open:'',d:{},also:false,img:null,sel:'',posts:[],mem:[],out:[],me:{},today:'',er:''};
let T=[],CT={CN:[],FC:'',EM:[],SC:[],ST:[],XI:''};
const ALL={id:'all',n:'Everyone',w:'ALL',c:'#8a7f78'},NONE={id:'',n:'No team yet',c:'#8a7f78',pair:''},tm=i=>T.find(t=>t.id===i)||(i==='all'?ALL:NONE);
const role=()=>S.me.role,staff=()=>APP!=='member',mgr=()=>APP==='manage',me=()=>S.me.n,mem=i=>S.mem.find(m=>m.id===i)||{n:'Former member',t:'',w:[]};

/* ---------- dates ---------- */
const iso=(n,b='2027-01-25')=>{const d=new Date(b+'T12:00');d.setDate(d.getDate()+n);return d.toLocaleDateString('en-CA')};
const day=()=>Math.round((new Date(S.today+'T12:00')-new Date('2027-01-25T12:00'))/864e5),wk=()=>day()<0?0:Math.min(9,Math.floor(day()/7)+1),wi=()=>Math.min(8,Math.max(1,wk()))-1;
const fd=d=>new Date(d+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric'}),WK0=()=>iso(Math.floor(day()/7)*7);
const when=ts=>{const d=new Date(ts),k=d.toLocaleDateString('en-CA'),n=Math.round((new Date(S.today+'T12:00')-new Date(k+'T12:00'))/864e5),t=d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});return (n<=0?'Today':n===1?'Yesterday':n<7?d.toLocaleDateString('en-US',{weekday:'long'}):d.toLocaleDateString('en-US',{month:'short',day:'numeric'}))+', '+t};

/* ---------- talking to the backend ---------- */
let busy=0,timer=0,dirty={},saving=0;
async function api(a,q={}){
 if(!API)throw Error('This app is not connected to its database yet.');
 const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),45000);
 let r;try{r=await(await fetch(API,{method:'POST',body:JSON.stringify({a,app:APP,t:store.get(),have:CT.CN.length?1:0,...q}),signal:ctl.signal})).json()}catch{throw Error('No connection. Check your internet and try again.')}finally{clearTimeout(to)}
 if(r.signin){store.set('');S.stage='mail';render()}
 if(r.error)throw Error(r.error);return r}
function take(r,old){S.old=!!old;if(!old&&r.me)snap.save(r);if(r.join){S.stage='join';S.pre=r.pre||{};return}
 if(!r.me)return;S.stage='in';if(r.content)CT={...CT,...r.content,XI:r.content.XI||''};
 T=r.teams.map(t=>({...t,pair:[t.coach,t.sa].filter(Boolean).join(' and ')||'No leaders yet'}));
 for(const k of['me','mem','posts','today','out','texts','replies','texting','number','waiting','staff','signups'])if(r[k]!==undefined)S[k]=r[k];
 if(r.st&&!Object.keys(dirty).length&&!saving)S.st={wk:{},ww:{},log:{},bm:{},five:{},goal:{p:'muscle'},hb:{n:[],d:{}},...r.st};
 if(r.st&&!S.st)S.st=r.st;
 const ok=[...teams().map(t=>t.id),'all'];if(!ok.includes(S.team))S.team=S.me.team||T[0]?.id||'all'}
const mem_=n=>n+(n===1?' member':' members');
const teams=()=>mgr()?T:T.filter(t=>t.id===S.me.team);
function toast(x){const t=$('toast');t.textContent=x;t.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>t.hidden=true,4200)}
/** Sends one change, then shows the saved result. */
async function act(a,q,done){if(busy)return false;busy=1;$('main').classList.add('busy');try{const r=await api(a,q);take(r);if(done)toast(typeof done==='function'?done(r.result||{}):done);return r}catch(e){toast(e.message);return false}finally{busy=0;$('main').classList.remove('busy');render()}}
async function pull(){if(busy||saving||Object.keys(dirty).length||S.stage!=='in'||document.hidden)return;try{const r=await api('load');if(busy||saving||Object.keys(dirty).length)return;take(r);const f=document.activeElement;if(!(f&&/^(INPUT|SELECT|TEXTAREA)$/.test(f.tagName)&&f.dataset.s))render()}catch{}}
/** Typing and taps are saved a moment after the person stops. */
function save(k,m){dirty[k+'|'+(m||'')]=1;clearTimeout(timer);timer=setTimeout(flush,900)}
async function flush(){if(saving)return void(timer=setTimeout(flush,400));const L=Object.keys(dirty);if(!L.length)return;dirty={};saving=1;try{for(const x of L){const[k,m]=x.split('|');await api('save',{k,m,v:m?mem(m).five:S.st[k]})}}catch(e){toast('Not saved. '+e.message);for(const x of L)dirty[x]=1;if(S.stage==='in')timer=setTimeout(flush,15000)}finally{saving=0}}
addEventListener('visibilitychange',()=>document.hidden?flush():pull());setInterval(pull,60000);
addEventListener('beforeunload',e=>{if(Object.keys(dirty).length){flush();e.preventDefault()}});

/* ---------- small parts ---------- */
const btn=(a,v,l,x='')=>`<button type="button" data-a="${a}" data-v="${E(v)}" ${x}>${l}</button>`,dot=t=>`<i class="dot" style="background:${E(t.c)}"></i>`;
const chips=(a,L,cur)=>`<div class="chips">${L.map(t=>btn(a,t.id,(t.c?dot(t):'')+E(t.n),`aria-pressed="${cur===t.id}"`)).join('')}</div>`;
const ini=n=>n.replace(/^Coach /,'').split(' ').map(w=>w[0]).join('').slice(0,2),dl=L=>`<dl>${L.map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
const weeks=()=>`<div class="weeks">${W.map((_,i)=>`<i><b style="width:${Math.max(0,Math.min(100,(day()+1-i*7)/7*100))}%"></b></i>`).join('')}</div><div class="wl"><span>${wk()===0?`Starts in ${-day()} ${day()===-1?'day':'days'}`:wk()>8?'Complete':`Week ${wk()} of 8`}</span><span>Jan 25 to Mar 21, 2027</span></div>`;
const banner=(h,p,b)=>`<div class="hero">${SCENE}<div><h2>${h}</h2>${p}${b||''}${weeks()}</div></div>`;
let hero=()=>wk()>8?banner('You did it, together.','<p>Eight weeks of showing up. Choose one habit to keep and book your next class.</p>'):banner(W[wi()][0]+'.',`<p>${W[wi()][2]}</p>`,btn('view','plan','See the weekly plan','class="go"'));

/* ---------- mentions ---------- */
const leads=t=>[t.coach,t.sa].filter(Boolean),people=t=>[...(t==='all'?T.flatMap(leads):[tm(t).n,...leads(tm(t))]),...S.mem.filter(m=>m.j&&m.t&&(t==='all'||m.t===t)).map(m=>m.n)].filter(n=>n!==me());
function AT(x){const N=[...new Set([...T.map(t=>t.n),...T.flatMap(leads),...S.mem.filter(m=>m.j).map(m=>m.n),me()])].filter(Boolean).sort((a,b)=>b.length-a.length).map(n=>E(n).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));return N.length?E(x).replace(new RegExp('@('+N.join('|')+')','g'),(_,n)=>`<b class="at ${n===E(me())?'me':''}">@${n}</b>`):E(x)}
const ment=()=>{const h=['@'+me(),...(S.me.team?['@'+tm(S.me.team).n]:[])],has=x=>h.some(k=>x.includes(k)),wkAgo=Date.now()-6048e5,L=S.posts.filter(p=>Date.parse(p.ts)>wkAgo&&((!p.own&&has(p.x))||p.cm.some(c=>c.by!==me()&&has(c.x)))).slice(0,3);return L.length?`<div class="panel mn"><div><b>You were mentioned</b><br>${L.map(p=>{const c=p.cm.find(c=>c.by!==me()&&has(c.x))||p;return `${E(c.by)}: ${AT(c.x.slice(0,140))}`}).join('<br>')}</div>${btn('jump',L[0].t+':'+L[0].id,'Show me')}</div>`:''};
let mi=0;const men=()=>document.querySelector('.men');
function menu(el){men()?.remove();if(!/^(np|c_\w+)$/.test(el.id))return;const q=el.value.slice(0,el.selectionStart).match(/(?:^|\s)@([\p{L}. ]{0,20})$/u);if(!q)return;const L=people(S.team).filter(n=>n.toLowerCase().includes(q[1].toLowerCase())).slice(0,6);if(!L.length)return;mi=0;
 const d=document.createElement('div');d.className='men';d.setAttribute('role','listbox');d.setAttribute('aria-label','Mention someone');d.innerHTML=L.map((n,i)=>`<button type="button" role="option" data-at="${E(n)}" data-in="${el.id}" aria-selected="${!i}">${E(n)}</button>`).join('');(el.id==='np'?el:el.closest('form')).after(d)}
function pick(b){const e=$(b.dataset.in),c=e.selectionStart,a=e.value.slice(0,c).replace(/@[^@]*$/,'@'+b.dataset.at+' ');e.value=a+e.value.slice(c);S.d[e.id]=e.value;men()?.remove();e.focus();e.setSelectionRange(a.length,a.length)}

/* ---------- pages everyone shares ---------- */
const V={
board(){const can=mgr()||S.team!=='all',max=Math.max(3,...T.map(t=>t.avg));
 const ps=S.posts.filter(p=>p.t===S.team).sort((a,b)=>b.pin-a.pin);
 return `${hero()}${ment()}<div class="two"><section>${chips('team',[...teams(),ALL],S.team)}
 ${can?`<div class="comp"><label for="np">${staff()?'Post to '+E(tm(S.team).n):'Share something with '+E(tm(S.team).n)}</label><textarea id="np" maxlength="1500" placeholder="Type @ to mention someone"></textarea>${S.img?`<p class="mut" style="margin-top:8px">Photo added. ${btn('noimg','','Remove')}</p>`:''}
 <div class="row"><label class="c file">Add photo<input type="file" id="pic" accept="image/*"></label>${staff()?`<label class="c"><input type="checkbox" id="also" ${S.also?'checked':''}>Also text ${mem_(S.team==='all'?T.reduce((s,t)=>s+t.texts,0):tm(S.team).texts)}</label>`:''}${btn('post','','Post','class="go"')}</div></div>`:'<p class="mut">Studio-wide news from the managers. You can cheer and comment.</p>'}
 ${ps.map(p=>`<article id="p_${p.id}"><div class="by"><span class="av ${p.s?'s':''}">${E(ini(p.by))}</span><div><b>${E(p.by)}</b><br><span class="mut">${when(p.ts)}${p.pin?', pinned':''}${p.txt?`, texted to ${p.txt}`:''}</span></div></div>${p.x?`<p>${AT(p.x)}</p>`:''}${p.ph?`<img data-ph="${E(p.ph)}" alt="Photo from ${E(p.by)}">`:''}
 <div class="act">${btn('cheer',p.id,`Cheer ${p.ch||''}`,`aria-pressed="${p.me}"`)}${staff()&&can?btn('pin',p.id,p.pin?'Unpin':'Pin'):''}${(staff()&&can)||p.own?btn('del',p.id,S.sure===p.id?'Tap again to delete':'Delete'):''}</div>
 ${p.cm.map(c=>`<div class="cm"><b>${E(c.by)}</b> ${AT(c.x)}</div>`).join('')}<form class="cf" data-f="cm" data-v="${p.id}"><input id="c_${p.id}" maxlength="600" aria-label="Comment on this post" placeholder="Comment, or @ a teammate" autocomplete="off"><button>Send</button></form></article>`).join('')||'<p>No posts yet. Start the conversation.</p>'}</section>
 <aside><h2>Classes per member this week</h2>${T.map(t=>`<div class="bar"><div><span>${E(t.n)}</span><span>${t.avg.toFixed(1)}</span></div><div class="track"><i style="width:${t.avg/max*100}%;background:${E(t.c)}"></i></div></div>`).join('')}<p class="mut">For encouragement only. The challenge has no winners, because every member’s progress counts.</p>
 ${S.team==='all'?'':`<h3>${E(tm(S.team).n)}, led by ${E(tm(S.team).pair)}</h3><ul class="names">${S.mem.filter(m=>m.t===S.team&&m.j).map(m=>`<li>${E(m.n)}</li>`).join('')}</ul>`}</aside></div>`},
plan(){const c=wk();return `<h2>Eight weeks, one focus at a time</h2>${staff()?`<div class="rt">${[['Monday','Introduce the activity'],['Wednesday','Check in personally with your group'],['Friday','Recognize effort, with permission'],['Sunday','Preview the next activity']].map(([a,b])=>`<div><b>${a}</b><br>${b}</div>`).join('')}</div>`:'<p>Missed a week? Jump back in with this week’s activity and tell your coach what got in the way.</p>'}
 ${W.map((w,i)=>{const n=i+1,C=CT.CN[i],M=CT.EM[i],off=n>c?'disabled':'';return `<section class="pw ${n===c?'now':''}"><div><b>Week ${n}</b><br><span>${w[1]}</span>${n===c?'<br><b>This week</b>':''}</div><div><h3>${w[0]}</h3><p>${w[2]}</p><p><b>Win the week:</b> ${WW[i]}</p>${M?`<p><b>Weekly email, ${M[0]}:</b> ${M[1]}</p>`:''}${staff()?`${C?`<ul>${C[0].map(x=>`<li>${x}</li>`).join('')}</ul><p><b>Ask:</b> “${C[1]}”</p>`:''}${btn('use',i,'Turn into a post')}`:btn('tick','wk.'+n,S.st.wk[n]?'Done':'Mark as done',`aria-pressed="${!!S.st.wk[n]}" ${off}`)+' '+btn('tick','ww.'+n,S.st.ww[n]?'Week won':'I won the week',`aria-pressed="${!!S.st.ww[n]}" ${off}`)}</div></section>`}).join('')}`},
five(){const L=S.mem.filter(m=>m.five&&m.j);if(staff()&&!L.some(m=>m.id===S.sel))S.sel=L[0]?.id||'';if(staff()&&!S.sel)return '<h2>The Swampscott Five</h2><p>Member sheets appear here once people on your team sign in.</p>';
 const v=staff()?mem(S.sel).five:S.st.five;v.m??={};v.s??={};const p=staff()?'F':'st.five',n=F.filter((_,i)=>v.m[i]).length;
 return `<h2>The Swampscott Five</h2><p>Optional milestones, in any order, any time from January 25 to March 21. Complete each one in a single Open Studio visit. Open Studio visits do not count toward your challenge classes.</p>
 ${staff()?`<label for="sel">Member sheet</label><select id="sel" style="max-width:320px;margin-bottom:16px">${L.map(m=>`<option value="${m.id}" ${m.id===S.sel?'selected':''}>${E(m.n)}</option>`).join('')}</select>`:''}
 <div class="five">${F.map((f,i)=>btn('five',i,`<b>${f}</b><span>${v.m[i]?(i===4?'Complete, signed off':'Done'):(i===4?'Your coach or SA signs this off':'Not yet')}</span>`,`aria-pressed="${!!v.m[i]}" ${i===4&&!staff()?'disabled style="opacity:1"':''}`)).join('')}</div><p class="mut">${n} of 5 complete</p>
 <div class="two" style="margin-top:28px"><section><h2>Season of Strength sheet</h2><p>Six reps per set. Write pounds per dumbbell. For the goblet squat, log the single weight. Your heaviest set in each row is marked. Leave warm-up sets off.</p>
 <div class="st"><span></span><b>Set 1</b><b>Set 2</b><b>Set 3</b>${LF.map((l,i)=>`<span>${l}</span>${[0,1,2].map(j=>`<input id="w${i}${j}" data-s="${p}.s.${i}-${j}" data-r="${i}" inputmode="decimal" maxlength="6" aria-label="${l}, set ${j+1}, pounds" placeholder="lb" value="${E(v.s[i+'-'+j])}">`).join('')}`).join('')}</div>
 <label for="mod">Modifications</label><input id="mod" maxlength="300" data-s="${p}.mod" value="${E(v.mod)}"></section>
 <aside>${staff()&&CT.FC?CT.FC:`<h2>How to do it</h2><ul><li>Warm up with movement, then try each lift with a lighter weight.</li><li>Choose a weight you could lift for about two more reps after six controlled reps.</li><li>Rest 90 to 180 seconds between sets. Take longer if needed. There’s no time limit.</li><li>Ask your coach for a modification if needed.</li><li><b>Stop if you feel pain or lose control.</b></li></ul>`}</aside></div>`},
info(){return `<h2>Key dates and rules</h2><div style="max-width:760px">${dl([['Sign up','December 21, 2026 to February 7, 2027, at the front desk or in the OTF app. The fee is $40, plus normal class fees.'],['First InBody scan','January 22 to 25. If you join later, do it before your first challenge class. Bring your phone.'],['Challenge','January 25 to March 21, 2027. Eight weeks.'],['To complete it','Take at least three classes a week for six of the eight weeks, and do both scans.'],['Final scan','March 19 to 21, 2027. Book it in week 7.'],['1-Mile Benchmark','January 25 and March 22. Optional, and a good way to see your fitness change.'],['Same studio','Do both scans at the studio where you registered. Take classes at any studio.'],['What counts','Every class type except Open Studio, up to one class a day.'],['Official class count','Your OTF app logs classes automatically under the Transformation Challenge badge once you’re registered.'],['Under 18','A parent or guardian gives permission on the InBody consent form.']])}</div>${CT.XI}`}};

/* ---------- sign-in ---------- */
const JOIN=()=>`<form data-f="join"><h2>You’re on the list</h2><p>Tell your team who you are.</p><div class="fg"><div class="wide"><label for="fn">First name</label><input id="fn" required maxlength="24" autocomplete="given-name" value="${E(S.pre?.f)}"></div><div><label for="li">Last initial</label><input id="li" required maxlength="1" value="${E(S.pre?.l)}"></div></div><div style="margin-top:12px"><label for="ph">Mobile number</label><input id="ph" type="tel" required autocomplete="tel" value="${E(S.pre?.ph)}"></div>
 <label class="c" style="align-items:flex-start;margin-top:14px"><input type="checkbox" id="ok" ${S.pre?.ok?'checked':''}><span>Text me team updates from OTF Swampscott at this number. Message frequency varies. Message and data rates may apply. Reply STOP to opt out. You can join without this.</span></label>
 <p class="mut">Teammates see your name only. Coaches, SAs and managers use your number for the challenge. We store your name, email, number and what you log here, and delete it after the challenge.</p><p role="alert" class="er" id="er"></p><div class="row"><button class="go">Join my team</button></div></form>`;
const LOGIN=()=>`<div class="hero">${SCENE}<div><h2>Eight weeks. One team.</h2><p>${staff()?'Sign in with the email your manager added for you.':'Sign in with the email you used to register for the Transformation Challenge.'}</p></div></div><section class="panel" style="max-width:560px;margin-inline:auto">${
 !API?'<h2>Almost ready</h2><p>This app is not connected to its database yet. Follow the setup steps in the README.</p>':S.stage==='join'?JOIN():S.stage==='code'?
 `<form data-f="code"><h2>Check your email</h2><p>If <b>${E(S.em)}</b> is on the list, a 6-digit code is on its way. It works for 10 minutes.</p><label for="cd">Sign-in code</label><input id="cd" class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required><p role="alert" class="er" id="er"></p><div class="row">${btn('back','','Use another email')}<button class="go">Sign in</button></div></form><p class="mut" style="margin:14px 0 0">Nothing after a minute? Check spam, then ${staff()?'ask a manager':'ask the front desk'} to confirm your email is on the list.</p>`:
 `<form data-f="mail"><h2>Sign in</h2><label for="em">Email</label><input id="em" type="email" required autocomplete="email" value="${E(S.em)}"><p role="alert" class="er" id="er"></p><div class="row"><span class="mut">No password needed</span><button class="go">Email me a code</button></div></form>`}</section>`;
const sub=async(f,fn)=>{const b=f.querySelector('.go');b.disabled=true;$('er').textContent='';try{await fn()}catch(e){if($('er'))$('er').textContent=e.message}finally{b.disabled=false}};
const FORMS={
 mail:f=>sub(f,async()=>{S.em=$('em').value.trim().toLowerCase();await api('start',{email:S.em});S.stage='code';render();$('cd').focus()}),
 code:f=>sub(f,async()=>{const r=await api('verify',{email:S.em,code:$('cd').value.trim()});store.set(r.token);take(r.me||r.join?r:await api('load'));render()}),
 join:f=>sub(f,async()=>{take(await api('join',{first:$('fn').value,last:$('li').value,phone:$('ph').value,ok:$('ok').checked}));render()}),
 cm:f=>{const i=f.querySelector('input'),x=i.value.trim();if(x)act('comment',{id:f.dataset.v,text:x}).then(r=>{if(r){delete S.d[i.id];render()}})}};

/* ---------- drawing and events ---------- */
function mark(){for(let i=0;i<4;i++){const R=[...document.querySelectorAll(`[data-r="${i}"]`)],m=Math.max(...R.map(e=>parseFloat(e.value)||0));R.forEach(e=>e.classList.toggle('mx',m>0&&parseFloat(e.value)===m))}}
const pics={};function photos(){document.querySelectorAll('img[data-ph]').forEach(async i=>{const k=i.dataset.ph;try{pics[k]??=api('photo',{id:k}).then(r=>r.data);i.src=await pics[k]}catch{delete pics[k];i.alt='Photo did not load'}})}
function render(){const a=document.activeElement,f=a?.id,at=a&&/^(text|search|tel|textarea)$/.test(a.type)?a.selectionStart:null,inn=S.stage==='in';
 $('mw').hidden=!inn;$('cur').textContent=inn?TABS.find(k=>k[0]===S.view)[1]+(S.old?', updating…':''):'OTF Swampscott';$('main').inert=inn&&!!S.old; // look but don't change until the fresh data is in

 if(!inn){$('main').innerHTML=S.stage==='load'?'<p>Loading…</p>':LOGIN();return}
 $('sess').innerHTML=`<span class="mut">${E(me())}${S.me.team?', '+E(tm(S.me.team).n):''}</span>${btn('out','','Sign out')}`;
 $('nav').innerHTML=TABS.map(([k,l])=>btn('view',k,l,S.view===k?'aria-current="page"':'')).join('');
 $('main').innerHTML=(!mgr()&&!S.me.team?'<div class="panel notice"><b>You’re not on a team yet.</b><br>A manager will add you soon. Check back later.</div>':'')+V[S.view]();
 for(const k in S.d){const e=$(k);if(e)e.value=S.d[k]}mark();photos();
 if(f&&$(f)){$(f).focus({preventScroll:true});if(at!==null)try{$(f).setSelectionRange(at,at)}catch{}}}
const setAt=(p,v)=>{const k=p.split('.');let o=S;if(k[0]==='F'){o=mem(S.sel).five;k.shift()}const z=k.pop();for(const q of k)o=o[q]??={};o[z]=v;if(p[0]==='F')save('five',S.sel);else if(p.startsWith('st.'))save(p.split('.')[1])};
const A={view(v){S.view=v;S.open=''},team(v){S.team=v},back(){S.stage='mail'},noimg(){S.img=null},
 async out(){await flush();try{await api('signout')}catch{}store.set('');location.reload()},
 jump(v){const[t,i]=v.split(':');S.team=t;S.view='board';setTimeout(()=>$('p_'+i)?.scrollIntoView({block:'center'}))},
 tick(v){const[k,n]=v.split('.');S.st[k][n]=S.st[k][n]?0:1;save(k)},
 five(v){const m=(staff()?mem(S.sel).five:S.st.five).m;m[v]=m[v]?0:1;save('five',staff()?S.sel:'')},
 use(v){S.d.np=`Week ${+v+1}: ${W[v][0]}. ${W[v][2]}`;S.view='board'},
 post(){const x=(S.d.np||'').trim();if(!x&&!S.img)return;act('post',{team:S.team,text:x,photo:S.img||'',also:S.also}).then(r=>{if(r){delete S.d.np;S.img=null;S.also=false;render();toast(r.result.texted?`Posted. Texting ${mem_(r.result.texted)}.`:'Posted.')}});return 1},
 cheer(v){const p=S.posts.find(p=>p.id===v);if(p){p.ch+=p.me?-1:1;p.me=!p.me;render()}act('cheer',{id:v});return 1},pin(v){act('pin',{id:v});return 1},
 del(v){if(S.sure!==v){S.sure=v;return}S.sure='';act('del',{id:v},'Deleted.');return 1}};
function tog(o){$('mp').hidden=!o;$('mb').setAttribute('aria-expanded',o)}
document.addEventListener('mousedown',e=>{if(e.target.closest('[data-at]'))e.preventDefault()});
document.addEventListener('click',e=>{const t=e.target,at=t.closest('[data-at]');if(at)return pick(at);men()?.remove();
 if(t.closest('#mb'))return tog($('mp').hidden);if(t.closest('#nav button')){tog(false);scrollTo(0,0)}else if(!t.closest('#mp')&&!$('mp').hidden)tog(false);
 const b=t.closest('[data-a]');if(b&&!busy){if(b.dataset.a!=='del')S.sure='';if(!A[b.dataset.a](b.dataset.v))render()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('mp').hidden){tog(false);$('mb').focus()}const m=men();if(!m)return;const L=[...m.children];if(e.key==='ArrowDown'||e.key==='ArrowUp'){mi=(mi+(e.key==='ArrowDown'?1:L.length-1))%L.length;L.forEach((b,i)=>b.setAttribute('aria-selected',i===mi))}else if(e.key==='Enter'||e.key==='Tab')pick(L[mi]);else if(e.key==='Escape')m.remove();else return;e.preventDefault()});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='q'){S.q=t.value;return render()}if(t.dataset.s){setAt(t.dataset.s,t.value);mark()}if(/^(np|c_\w+)$/.test(t.id)){S.d[t.id]=t.value;menu(t)}});
/** Shrinks a photo until it is small enough to store. */
async function shrink(file){const b=await createImageBitmap(file);let w=1000,q=.75,d;do{const k=Math.min(1,w/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=b.width*k;c.height=b.height*k;c.getContext('2d').drawImage(b,0,0,c.width,c.height);d=c.toDataURL('image/jpeg',q);w*=.82;q=Math.max(.5,q-.06)}while(d.length>170000&&w>200);return d}
document.addEventListener('change',async e=>{const t=e.target;if(t.id==='also')S.also=t.checked;else if(t.id==='sel'){S.sel=t.value;render()}else if(t.id==='sort'){S.sort=t.value;render()}
 else if(t.id==='pic'&&t.files[0]){try{S.img=await shrink(t.files[0])}catch{toast('That photo could not be read. Try a JPEG or PNG.')}render()}});
document.addEventListener('submit',e=>{e.preventDefault();const f=FORMS[e.target.dataset.f];if(f&&!busy)f(e.target)});
async function boot(){if(!API||!store.get()){S.stage='mail';return render()}const o=snap.get();if(o)take(o,1);render();try{take(await api('load'))}catch(e){if(S.old&&S.stage==='in')return toast('Showing saved info. '+e.message);if(S.stage==='load'){$('main').innerHTML=`<p>${E(e.message)}</p>`+btn('again','','Try again');A.again=()=>{location.reload();return 1};return}}render()}
