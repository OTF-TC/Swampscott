// A small stand-in for Google Apps Script, so the backend can be tested without Google.
const vm=require('vm'),fs=require('fs'),crypto=require('crypto'),path=require('path');
module.exports=function({now,content}){
 const sheets={},props={},cache={},mail=[],sms=[],inbox=[];let clock=now;
 class D extends Date{constructor(...a){a.length?super(...a):super(clock)}static now(){return clock}}
 const un=v=>typeof v==='string'&&v[0]==="'"?v.slice(1):typeof v==='string'&&/^[=+]/.test(v)?'#FORMULA':typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)?new D(v+'T05:00Z'):v;
 const sheet=n=>({name:n,rows:[],getLastRow(){return this.rows.length},setFrozenRows(){},deleteRow(r){this.rows.splice(r-1,1)},getDataRange(){return{getValues:()=>this.rows.map(r=>[...r])}},getIndex:()=>1,setName(){},setColumnWidth(){},hideColumns(){},getRange(r,c,h=1,w=1){const S=this,o={getSheet:()=>S,getRow:()=>r,getColumn:()=>c,getLastRow:()=>r+h-1,getLastColumn:()=>c+w-1,getValues:()=>Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>S.rows[r-1+i]?.[c-1+j]??'')),clearContent(){S.rows.splice(r-1,h)},setValues:v=>{if(v.length!==h||v.some(x=>x.length!==w))throw Error('range size');v.forEach((x,i)=>{const R=S.rows[r-1+i]??=[];x.forEach((y,j)=>R[c-1+j]=un(y))});return o}};for(const k of['setFontWeight','setBackground','setNumberFormat','setNote','setDataValidation'])o[k]=()=>o;return o}});const books={};
 const ss={getSheetByName:n=>sheets[n]||null,insertSheet:n=>sheets[n]=sheet(n)};
 const ui={alert:()=>'Y',ButtonSet:{},Button:{YES:'Y'},createMenu:()=>({addItem(){return this},addToUi(){}})};
 const ctx={console,Date:D,JSON,Math,Object,String,Number,Array,Error,RegExp,parseInt,encodeURIComponent,
  SpreadsheetApp:{create:n=>{const s=sheet(n),id='B'+Object.keys(books).length;return books[id]={getSheets:()=>[s],getId:()=>id}},openById:i=>{if(!books[i])throw Error('no');return books[i]},newDataValidation:()=>{const o={};for(const k of['requireValueInList','setAllowInvalid','build'])o[k]=()=>o;return o},getActive:()=>ss,getUi:()=>ui,flush(){}},
  Utilities:{getUuid:()=>crypto.randomUUID(),DigestAlgorithm:{SHA_256:1},computeDigest:(_,s)=>[...crypto.createHash('sha256').update(s).digest()].map(b=>b>127?b-256:b),base64Encode:s=>Buffer.from(s).toString('base64'),formatDate:(d,tz,f)=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(d).map(x=>[x.type,x.value]));return f==='H'?String(+p.hour):`${p.year}-${p.month}-${p.day}`}},
  CacheService:{getScriptCache:()=>({get:k=>cache[k]&&cache[k].e>clock?cache[k].v:null,put:(k,v,s)=>cache[k]={v,e:clock+s*1000},remove:k=>delete cache[k]})},
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]??null,setProperty:(k,v)=>{props[k]=v},deleteProperty:k=>{delete props[k]}})},
  LockService:{getScriptLock:()=>({waitLock(){},tryLock:()=>true,releaseLock(){}})},
  Session:{getEffectiveUser:()=>({getEmail:()=>'melissa@example.com'})},
  ScriptApp:{getProjectTriggers:()=>[],deleteTrigger(){},newTrigger:()=>{const o={};for(const k of['forSpreadsheet','onEdit','create','timeBased','everyHours','everyMinutes'])o[k]=()=>o;return o}},
  MailApp:{sendEmail:m=>mail.push(m)},ContentService:{MimeType:{JSON:1},createTextOutput:t=>({t,setMimeType(){return this}})},
  UrlFetchApp:{fetch:(u,o)=>{const R=(c,b)=>({getResponseCode:()=>c,getContentText:()=>JSON.stringify(b)});if(u.includes('oauth'))return R(200,{access_token:'x',expires_in:3600});if(u.includes('message-store'))return R(200,{records:[...inbox].reverse()});sms.push(JSON.parse(o.payload));return R(200,{})}}};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(__dirname,'../backend/Code.gs'),'utf8'),ctx);if(content&&fs.existsSync(content))vm.runInContext(fs.readFileSync(content,'utf8'),ctx);
 ctx.setup();
 return{books,type:(row,col,vals)=>{const s=books[props.SIGNUPS].getSheets()[0],R=s.getRange(row,col,vals.length,vals[0].length);R.setValues(vals);ctx.onSignup({range:R})},ctx,sheets,props,mail,sms,inbox,call:q=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify(q)}}).t),raw:b=>ctx.doPost({postData:{contents:b}}).t,forward:ms=>clock+=ms,text:(from,x)=>{inbox.push({id:crypto.randomUUID(),from:{phoneNumber:'+1'+from},subject:x});clock+=60000;ctx.tick()}}};
