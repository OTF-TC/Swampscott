'use strict';
// The front-desk iPad page. A manager signs it in once. After that it can only add people.
const $=i=>document.getElementById(i),E=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`),KEY='tc.kiosk';
let tok='',idle=0,em='';try{if(location.search==='?reset'){localStorage.removeItem(KEY);history.replaceState(null,'',location.pathname)}tok=localStorage.getItem(KEY)||''}catch{}
const keep=t=>{tok=t;try{t?localStorage.setItem(KEY,t):localStorage.removeItem(KEY)}catch{}};
async function api(a,q={}){const c=new AbortController(),to=setTimeout(()=>c.abort(),45000);let r;
 try{r=await(await fetch(API,{method:'POST',body:JSON.stringify({a,app:'kiosk',t:tok,...q}),signal:c.signal})).json()}catch{throw Error('No connection. Check the Wi-Fi and try again.')}finally{clearTimeout(to)}
 if(r.signin){keep('');setup();throw Error('This iPad needs a manager to sign it in again.')}if(r.error)throw Error(r.error);return r}
const side=`<section class="hero side">${SCENE}<div><h1>Transformation Challenge</h1><p>Eight weeks. One team. Sign up here and we’ll match you with yours.</p><dl><div><dt>First scan</dt><dd>January 22 to 25</dd></div><div><dt>Challenge</dt><dd>January 25 to March 21</dd></div><div><dt>Final scan</dt><dd>March 19 to 21</dd></div></dl></div></section>`;
const show=h=>{clearTimeout(idle);$('main').innerHTML=side+h;scrollTo(0,0)};
const radios=(n,l,L)=>`<fieldset><legend>${l}</legend><div class="opt">${L.map(([v,t,s])=>`<label><input type="radio" name="${n}" value="${v}">${t}${s?`<span>${s}</span>`:''}</label>`).join('')}</div></fieldset>`;
// autocomplete is off so the iPad never suggests the last person's details
const inp=(i,l,x='')=>`<label for="${i}">${l}</label><input id="${i}" autocomplete="off" autocorrect="off" spellcheck="false" ${x}>`;
function form(){show(`<form data-f="reg" novalidate><h2>Sign up</h2><div class="pairs"><div>${inp('fn','First name','maxlength="24" autocapitalize="words"')}</div><div>${inp('ln','Last name','maxlength="40" autocapitalize="words"')}</div><div class="all">${inp('em','Email','type="email" inputmode="email" autocapitalize="none" maxlength="120"')}</div></div>
 ${radios('sms','Do you want weekly text check-ins from your coach?',[['1','Yes'],['0','No']])}
 <div id="tel" hidden>${inp('ph','Mobile number','type="tel" maxlength="20"')}<p class="mut">By choosing Yes, you agree to get texts from OTF Swampscott at this number. Message frequency varies. Message and data rates may apply. Reply STOP to opt out.</p></div>
 ${radios('option','What are you signing up for?',[['tc','Challenge only','$40'],['bundle','2027 Fitness Event Bundle','$89']])}
 ${radios('goal','What’s your goal?',[['fat','Lose fat'],['muscle','Gain muscle'],['','Not sure yet','Decide at your first scan']])}
 <p role="alert" class="er" id="er"></p><button class="go">Sign me up</button><p class="mut" style="margin:14px 0 0">The studio uses this to run the challenge. Staff can see it, and teammates see only your first name and last initial.</p></form>`)}
function done(r,d){show(`<section class="done" role="status"><h2>You’re in, ${E(d.first)}.</h2>${r.team?`<p>You’re on <b>${E(r.team)}</b>.</p>`:''}<p><b>Check your email for instructions on how to get registered in the app.</b> ${r.sent?'We just sent them to':'They’ll arrive within a day at'} ${E(d.email)}.</p><p>Don’t see it? Check your spam or junk folder, then ask the front desk.</p><button type="button" id="next">Done</button></section>`);$('next').focus({preventScroll:true});idle=setTimeout(form,45000)}
function setup(code){show(code?`<form data-f="code"><h2>Enter the code</h2><p>If ${E(em)} is a manager, a 6-digit code is on its way.</p>${inp('cd','Sign-in code','class="code" inputmode="numeric" maxlength="6" required')}<p role="alert" class="er" id="er"></p><button class="go">Set up this iPad</button></form>`:`<form data-f="mail"><h2>Set up this iPad</h2><p>A manager signs in once. After that, this page only takes sign-ups. It can’t show member information.</p>${inp('em','Manager email','type="email" autocapitalize="none" required')}<p role="alert" class="er" id="er"></p><button class="go">Email me a code</button></form>`)}
const SEND={
 async mail(){em=$('em').value.trim().toLowerCase();await api('start',{email:em});setup(1)},
 async code(){keep((await api('verify',{email:em,code:$('cd').value.trim()})).token);form()},
 async reg(f){const v=n=>f.querySelector(`[name=${n}]:checked`)?.value,g=i=>$(i).value.trim(),d={first:g('fn'),last:g('ln'),email:g('em').toLowerCase(),phone:g('ph'),sms:v('sms')==='1',option:v('option'),goal:v('goal')||''};
  const no=(i,m)=>{(typeof i==='string'?$(i):i).focus();throw Error(m)};
  if(!d.first)no('fn','Enter your first name.');if(!d.last)no('ln','Enter your last name.');if(!/^\S+@\S+\.\S{2,}$/.test(d.email))no('em','Enter your full email address.');
  if(v('sms')===undefined)no(f.sms[0],'Choose Yes or No for text check-ins.');if(d.sms&&d.phone.replace(/\D/g,'').replace(/^1/,'').length!==10)no('ph','Enter a 10-digit mobile number.');if(!d.option)no(f.option[0],'Choose the challenge or the bundle.');
  done((await api('register',d)).result,d)}};
document.addEventListener('submit',async e=>{e.preventDefault();const f=e.target,b=f.querySelector('.go'),t=b.textContent;if(b.disabled)return;b.disabled=true;b.textContent='One moment…';$('er').textContent='';try{await SEND[f.dataset.f](f)}catch(x){if($('er'))$('er').textContent=x.message}finally{b.disabled=false;b.textContent=t}});
document.addEventListener('input',()=>{if($('er'))$('er').textContent=''});
document.addEventListener('change',e=>{if(e.target.name==='sms'){$('tel').hidden=e.target.value!=='1';if(!$('tel').hidden)$('ph').focus()}});
document.addEventListener('click',e=>{if(e.target.id==='next')form()});
// A half-filled form clears itself after three quiet minutes, so the next person never sees it.
for(const k of['input','pointerdown'])document.addEventListener(k,()=>{if(document.querySelector('[data-f=reg]')){clearTimeout(idle);idle=setTimeout(()=>{if(!document.querySelector('.go')?.disabled)form()},180000)}});
tok?form():setup();
