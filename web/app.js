'use strict';
const $=id=>document.getElementById(id), main=$('main');
const day=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
let db,rows=[],tab='Home',date=day(),editing=null;
const fields={Profile:['name','age','height','start','goal','sex','activity','diet','aim','equipment','mode','until','review','protein'],Food:['name','grams','kcal','protein','carbs','fat','fiber','meal'],Catalog:['name','kcal','protein','carbs','fat','fiber','barcode','source','retrieved'],Weight:['kg'],Water:['ml'],Activity:['name','minutes','steps','distance'],Strength:['name','sets','reps','seconds','effort'],Sleep:['hours','quality'],Wellness:['mood','stress','energy','soreness'],Journal:['note'],Measurements:['waist','chest','hips','arm','thigh'],Habit:['name'],Meditation:['minutes']};
const labels={height:'Height (cm)',start:'Starting weight (kg)',goal:'Target weight (kg)',sex:'BMR equation',activity:'Activity multiplier',calories:'Daily calorie target',protein:'Protein (g)',kcal:'Energy (kcal per 100 g)',grams:'Serving (g)',diet:'Dietary preferences',kg:'Weight (kg)',ml:'Water (ml)'};
const strings=new Set(['name','diet','meal','note','barcode','sex','aim','equipment','mode','until','review','source','retrieved']);
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function validateBackup(backup) {
  if (!isObject(backup) || backup.version !== 1 || !Array.isArray(backup.records)) {
    throw Error('Invalid backup: expected a VITAL version 1 export.');
  }
  const ids = new Set();
  let profiles = 0;
  for (const record of backup.records) {
    if (!isObject(record) || typeof record.id !== 'string' || !record.id.trim() ||
        typeof record.kind !== 'string' || !Object.hasOwn(fields, record.kind) ||
        typeof record.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(record.day) ||
        !isObject(record.data)) {
      throw Error('Invalid backup: a record has an invalid structure.');
    }
    const date = new Date(record.day + 'T00:00:00Z');
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== record.day) {
      throw Error('Invalid backup: a record date does not exist.');
    }
    if (ids.has(record.id)) throw Error('Invalid backup: duplicate record ID.');
    ids.add(record.id);
    if (record.kind === 'Profile' && ++profiles > 1) {
      throw Error('Invalid backup: multiple profiles are not supported.');
    }
    for (const [key, value] of Object.entries(record.data)) {
      if (!fields[record.kind].includes(key) ||
          (strings.has(key) ? typeof value !== 'string' :
            value !== null && (typeof value !== 'number' || !Number.isFinite(value)))) {
        throw Error('Invalid backup: a record contains an invalid field.');
      }
    }
  }
  return backup.records;
}

const encryptedBackupFormat = 'VITAL encrypted backup';
const backupByteLimit = 100 * 1024 * 1024;
const backupContext = new TextEncoder().encode('VITAL encrypted backup v1');

function backupCrypto() {
  if (!globalThis.crypto?.subtle) {
    throw Error('Encrypted backups require a supported browser on a secure VITAL address.');
  }
  return globalThis.crypto;
}

function encodeBackupBytes(bytes) {
  const chunks = [];
  for (let offset = 0; offset < bytes.length; offset += 16384) {
    chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 16384)));
  }
  return btoa(chunks.join(''));
}

function decodeBackupBytes(value) {
  if (typeof value !== 'string') throw Error('Invalid encrypted backup.');
  try {
    return Uint8Array.from(atob(value), c => c.charCodeAt(0));
  } catch {
    throw Error('Invalid encrypted backup.');
  }
}

async function backupKey(passphrase, salt, usage) {
  const subtle = backupCrypto().subtle;
  const material = await subtle.importKey('raw', new TextEncoder().encode(passphrase),
    'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({name:'PBKDF2', hash:'SHA-256', salt, iterations:600000},
    material, {name:'AES-GCM', length:256}, false, [usage]);
}

function backupCipher(iv) {
  return {name:'AES-GCM', iv, additionalData:backupContext, tagLength:128};
}

async function lockBackup(contents, passphrase) {
  const crypto = backupCrypto();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await backupKey(passphrase, salt, 'encrypt');
  const ciphertext = await crypto.subtle.encrypt(backupCipher(iv), key,
    new TextEncoder().encode(contents));
  return {format:encryptedBackupFormat, version:1, salt:encodeBackupBytes(salt),
    iv:encodeBackupBytes(iv), ciphertext:encodeBackupBytes(new Uint8Array(ciphertext))};
}

async function unlockBackup(backup, passphrase) {
  if (backup.version !== 1) throw Error('Unsupported encrypted backup version.');
  const salt = decodeBackupBytes(backup.salt);
  const iv = decodeBackupBytes(backup.iv);
  const ciphertext = decodeBackupBytes(backup.ciphertext);
  if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 16) {
    throw Error('Invalid encrypted backup.');
  }
  const key = await backupKey(passphrase, salt, 'decrypt');
  let plain;
  try {
    plain = await backupCrypto().subtle.decrypt(backupCipher(iv), key, ciphertext);
  } catch {
    throw Error('Could not unlock the backup. Check the passphrase or use an undamaged file.');
  }
  return JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(plain));
}

function requestBackupPassphrase(creating) {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    const form = document.createElement('form');
    const title = document.createElement('h2');
    title.id = 'backup-passphrase-title';
    title.textContent = creating ? 'Encrypt backup' : 'Unlock backup';
    dialog.setAttribute('aria-labelledby', title.id);
    function field(text) {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'password';
      input.autocomplete = creating ? 'new-password' : 'current-password';
      input.required = true;
      input.maxLength = 1024;
      if (creating) input.minLength = 12;
      label.append(text, input);
      form.append(label);
      return input;
    }
    form.append(title);
    if (creating) {
      const help = document.createElement('p');
      help.textContent = 'Use at least 12 characters. VITAL cannot recover a lost passphrase.';
      form.append(help);
    }
    const password = field('Backup passphrase');
    const repeat = creating ? field('Confirm backup passphrase') : null;
    repeat?.addEventListener('input', () => repeat.setCustomValidity(''));
    password.addEventListener('input', () => repeat?.setCustomValidity(''));
    const submit = document.createElement('button');
    submit.textContent = creating ? 'Encrypt and download' : 'Unlock';
    submit.type = 'submit';
    let passphrase = null;
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (repeat && repeat.value !== password.value) {
        repeat.setCustomValidity('The passphrases do not match.');
        repeat.reportValidity();
        return;
      }
      passphrase = password.value;
      form.reset();
      dialog.close();
    });
    form.append(submit, button('Cancel', () => dialog.close()));
    form.lastElementChild.type = 'button';
    dialog.addEventListener('close', () => {
      form.reset();
      dialog.remove();
      resolve(passphrase);
    }, {once:true});
    dialog.append(form);
    document.body.append(dialog);
    dialog.showModal();
  });
}

function downloadBackup(contents, name) {
  const blob = new Blob([contents], {type:'application/json'});
  if (blob.size > backupByteLimit) throw Error('The backup exceeds the 100 MB restore limit.');
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(blob);
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
}

function backupSettings() {
  const tools = document.createElement('section');
  const heading = document.createElement('h2');
  heading.textContent = 'Local backups';
  const explanation = document.createElement('p');
  explanation.textContent = 'Encrypted backups need a passphrase. Standard backups contain readable health records; keep them private.';
  const plain = button('Export backup', async () => {
    downloadBackup(JSON.stringify({version:1, records:rows}), 'vital-backup.json');
  });
  const encrypted = button('Export encrypted backup', async () => {
    backupCrypto();
    encrypted.disabled = true;
    try {
      const passphrase = await requestBackupPassphrase(true);
      if (passphrase === null) return;
      const contents = JSON.stringify({version:1, records:rows});
      const sealed = await lockBackup(contents, passphrase);
      downloadBackup(JSON.stringify(sealed), 'vital-encrypted-backup.json');
    } finally {
      encrypted.disabled = false;
    }
  });
  const label = document.createElement('label');
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = '.json';
  label.append('Restore backup', file);
  file.onchange = async () => {
    const [selected] = file.files;
    if (!selected) return;
    file.disabled = true;
    try {
      if (selected.size > backupByteLimit) throw Error('The backup exceeds 100 MB.');
      let backup = JSON.parse(await selected.text());
      if (backup?.format === encryptedBackupFormat) {
        backupCrypto();
        const passphrase = await requestBackupPassphrase(false);
        if (passphrase === null) return;
        backup = await unlockBackup(backup, passphrase);
      }
      const records = validateBackup(backup);
      if (!confirm('Replace all local records?')) return;
      await tx('readwrite', async store => {
        await req(store.clear());
        for (const record of records) await req(store.add(record));
      });
      await refresh();
    } catch (error) {
      alert(error instanceof SyntaxError ? 'Invalid backup: the file is not valid JSON.' : error.message);
    } finally {
      file.value = '';
      file.disabled = false;
    }
  };
  tools.append(heading, explanation, plain, encrypted, label);
  return tools;
}

const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=x=>Number(x)||0;
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
async function tx(mode, fn) {
  const transaction = db.transaction('records', mode);
  // Wait for the transaction itself, not just its requests. Resolve with an
  // error on abort so an early failure cannot create an unhandled rejection.
  const completion = new Promise(resolve => {
    transaction.oncomplete = () => resolve(null);
    transaction.onabort = () => resolve(transaction.error ??
      new DOMException('The record transaction was aborted.', 'AbortError'));
  });
  let result;
  try {
    // Callbacks must await only requests on this transaction; unrelated awaits
    // can let IndexedDB commit automatically before the callback completes.
    result = await fn(transaction.objectStore('records'));
  } catch (error) {
    try {
      transaction.abort();
    } catch (abortError) {
      if (abortError.name !== 'InvalidStateError') throw abortError;
    }
    await completion;
    throw error;
  }
  const error = await completion;
  if (error) throw error;
  return result;
}
async function refresh(){rows=await tx('readonly',s=>req(s.getAll()));render()}
const kind=k=>rows.filter(r=>r.kind===k), today=k=>kind(k).filter(r=>r.day===date), profile=()=>kind('Profile')[0]?.data;
const sum=(k,f)=>today(k).reduce((a,r)=>a+num(r.data[f]),0);
function nutritionTotal(field) {
  const logs = today('Food');
  const known = logs.filter(({data}) =>
    Number.isFinite(data[field]) && data[field] >= 0 &&
    Number.isFinite(data.grams) && data.grams > 0,
  );
  return {
    logs: logs.length,
    known: known.length,
    total: known.reduce((total, {data}) => total + data[field] * data.grams / 100, 0),
  };
}
function nutrientText({logs, known, total}, digits, unit) {
  if (!logs) return 'No food logged';
  if (!known) return 'Unknown';
  return total.toFixed(digits) + ' ' + unit + (known < logs ? ' (partial)' : '');
}
async function save(k,data,id,entryDay){await tx('readwrite',async s=>{if(k==='Profile')for(const r of kind(k))await req(s.delete(r.id));await req(s.put({id:id||crypto.randomUUID(),kind:k,day:entryDay,data}));});await refresh()}
function button(label,fn){const b=document.createElement('button');b.textContent=label;b.onclick=()=>Promise.resolve(fn()).catch(e=>alert(e.message));return b}
function tile(title,value,cls=''){const d=document.createElement('div');d.className='tile '+cls;d.innerHTML=`<small>${esc(title)}</small><div class="big">${esc(value)}</div>`;return d}
function heading(t){const h=document.createElement('h1');h.textContent=t;main.append(h)}
function section(k,all=false){const h=document.createElement('h2');h.textContent=k;main.append(h,button('Add '+k,()=>form(k)));const list=all?kind(k):today(k);if(!list.length)main.append(document.createTextNode(' No records yet.'));for(const r of list){const d=document.createElement('div');d.className='entry';const text=document.createElement('span');text.textContent=r.day+' · '+Object.entries(r.data).map(([k,v])=>`${k}: ${v}`).join(' · ');d.append(text,button('Edit',()=>form(k,r.data,r.id,r.day)),button('Delete',async()=>{if(confirm('Delete this record?')){await tx('readwrite',s=>req(s.delete(r.id)));await refresh()}}));main.append(d)}}
function form(k,data={},id,entryDay=date){editing={k,id,entryDay};$('formTitle').textContent=k;$('fields').replaceChildren();for(const f of fields[k]){const l=document.createElement('label');l.textContent=labels[f]||f;let i=document.createElement(f==='note'?'textarea':'input');if(['aim','equipment','mode','review'].includes(f)){i=document.createElement('select');for(const v of ({aim:['maintenance','gain','loss','fat','muscle','recomposition','strength','endurance','mobility'],equipment:['home','bands','dumbbells','gym','outdoor'],mode:['normal','vacation','busy','illness','injury','recovery'],review:['no','yes']}[f]))i.add(new Option(v,v));}else if(f==='until'){i.type='date';}else if(f==='sex'){i=document.createElement('select');for(const v of ['male','female'])i.add(new Option(v,v));}else if(!strings.has(f)){i.type='number';i.step='any';i.min='0';if(['age','height','start','goal','grams','kg','calories'].includes(f))i.min='1';if(f==='age'){i.min=18;i.max=100;}if(f==='activity'){i.min=1.2;i.max=1.9;}if(['quality','mood','stress','energy','soreness','effort'].includes(f))i.max=10;if(f==='hours')i.max=24;}i.name=f;if(data[f]!=null)i.value=data[f];i.required=!['barcode','diet','meal','note','until','source','retrieved','kcal','fiber','protein','carbs','fat'].includes(f);l.append(i);$('fields').append(l)}$('dialog').showModal()}
$('form').onsubmit=async e=>{e.preventDefault();try{const {k,id,entryDay}=editing;const d=Object.fromEntries(new FormData(e.target));for(const f of fields[k])if(!strings.has(f))d[f]=d[f]===''?null:Number(d[f]);if(k==='Profile'&&(!Number.isFinite(d.height)||d.height<100||d.height>250||d.start<30||d.start>350||d.goal<30||d.goal>350))throw Error('Check adult height and weight ranges');await save(k,d,id,entryDay);$('dialog').close()}catch(e){alert(e.message)}};$('cancel').onclick=()=>$('dialog').close();
function render(){main.replaceChildren();$('nav').replaceChildren();const p=profile();if(!p){heading('Feel strong.');main.append(document.createTextNode('Your health. Your goals. Create a profile to begin.'),button('GET STARTED',()=>form('Profile')));return}for(const t of ['Home','Food','Training','Progress','Wellness','Settings']){const b=button(t,()=>{tab=t;render()});if(t===tab)b.className='active';$('nav').append(b)}const dt=document.createElement('input');dt.type='date';dt.setAttribute('aria-label','Log date');dt.value=date;dt.max=day();dt.onchange=()=>{if(!dt.value||!dt.validity.valid){dt.value=date;return;}date=dt.value;render()};main.append(dt);const w=kind('Weight').filter(r=>r.day<=date).sort((a,b)=>b.day.localeCompare(a.day))[0]?.data.kg??p.start;const bmr=10*w+6.25*p.height-5*p.age+(p.sex==='male'?5:-161);
const plan=vitalPlan(p,w,date);
const energy = nutritionTotal('kcal');
if(tab==='Home'){heading('Feel strong. Live well.');main.append(tile('Calories remaining',plan.target===null?'Professional review needed':energy.known < energy.logs ? 'Incomplete food energy data' : Math.round(plan.target-energy.total)+' kcal','green'),tile('Protein',nutrientText(nutritionTotal('protein'),1,'g')+(Number.isFinite(p.protein) && p.protein>0 ? ' / '+p.protein+' g goal' : ''),'lime'),tile('Weight',w+' kg','orange'),tile('BMI',(w/(p.height/100)**2).toFixed(1)),tile('Estimated BMR',Math.round(bmr)+' kcal','lavender'),tile('Estimated maintenance',Math.round(bmr*p.activity)+' kcal','lime'));main.append(tile('Current goal',plan.goal),tile('Programme',plan.paused?'Paused / recovery':'Active'));section('Water');section('Habit')}
if(tab==='Food'){heading('Fuel your body.');main.append(tile('Logged energy',nutrientText(energy,0,'kcal'),'orange'),document.createTextNode(['protein','carbs','fat','fiber'].map(f=>f+': '+nutrientText(nutritionTotal(f),1,'g')).join(' · ')));main.append(button('Look up packaged food barcode',lookupFood));section('Food');section('Catalog',true);for(const r of kind('Catalog'))main.append(button('Log '+r.data.name,()=>form('Food',r.data)));}
if(tab==='Training'){heading('Move with purpose.');section('Activity');section('Strength');if(plan.paused||plan.blocked){main.append(document.createTextNode('Automatic training suggestions paused. Resume or update your profile when appropriate.'));return;}const moves=[['Chair squat','Sit back toward a stable chair, keep heels down, then stand.'],['Wall push-up','Hands on wall, body straight; bend elbows and push back.'],['Supported reverse lunge','Hold a stable support, step back and bend gently.'],['Glute bridge','Lie on back with knees bent, lift hips gently.'],['Bird dog','On hands and knees extend opposite arm and leg.'],['Calf raise','Hold support, lift heels slowly and lower.']];if(['gym','dumbbells'].includes(p.equipment))moves.push(['Dumbbell row','Use a comfortable load and controlled motion.'],['Dumbbell squat','Keep a comfortable range and controlled motion.']);if(p.equipment==='gym')moves.push(['Leg press','Ask gym staff to demonstrate setup and safe range.']);if(p.equipment==='bands')moves.push(['Band row','Use a secure anchor and controlled motion.']);for(const [name,guide] of moves){const d=tile(name,guide,'lime');d.querySelector('.big').style.fontSize='18px';d.append(button('Log exercise',()=>form('Strength',{name})));main.append(d)}}
if(tab==='Progress'){heading('Every step counts.');main.append(tile('Current / goal',w+' / '+p.goal+' kg'));section('Weight',true);section('Measurements',true)}
if(tab==='Wellness'){heading('Mind over noise.');for(const k of ['Sleep','Wellness','Journal','Meditation'])section(k)}
if(tab==='Settings'){heading('Make it yours.');main.append(button('Edit profile',()=>form('Profile',p)),backupSettings(),button('Delete all records',async()=>{if(confirm('Permanently delete all local records?')){await tx('readwrite',s=>req(s.clear()));await refresh()}}));}}
$('theme').onclick=()=>{document.body.classList.toggle('dark');localStorage.setItem('theme',document.body.classList.contains('dark')?'dark':'light')};document.body.classList.toggle('dark',localStorage.getItem('theme')==='dark');
const installButton = $('install-app');
const installStatus = $('install-status');
let deferredInstall = null;
let installed = matchMedia('(display-mode: standalone)').matches;

window.addEventListener('beforeinstallprompt', event => {
  if (installed || typeof event.prompt !== 'function') return;
  event.preventDefault();
  deferredInstall = event;
  installStatus.hidden = true;
  installButton.hidden = false;
});

window.addEventListener('appinstalled', () => {
  installed = true;
  deferredInstall = null;
  installButton.hidden = true;
  installStatus.hidden = true;
});

installButton.addEventListener('click', async () => {
  if (!deferredInstall || installed) return;
  const prompt = deferredInstall;
  deferredInstall = null;
  installButton.hidden = true;
  try {
    await prompt.prompt();
  } catch (_) {
    if (!installed) {
      installStatus.textContent = 'Could not open the install prompt. Try installing VITAL from your browser menu.';
      installStatus.hidden = false;
    }
  }
});

function showOfflineStatus(message) {
  const status = $('offline-status');
  status.textContent = message;
  status.hidden = false;
}

async function registerOfflineWorker() {
  if (!('serviceWorker' in navigator)) {
    showOfflineStatus('Offline launch is not supported in this browser. You can still use VITAL while this page is open.');
    return;
  }
  const offlineFailure = 'Offline setup failed. You can still use VITAL and access your saved records. Reload while connected to retry.';
  try {
    const registration = await navigator.serviceWorker.register('./sw.js');
    if (registration.active || registration.waiting) return;
    const worker = registration.installing;
    if (!worker) {
      showOfflineStatus(offlineFailure);
      return;
    }
    function checkInstallState() {
      if (worker.state === 'redundant' && !registration.active && !registration.waiting) {
        showOfflineStatus(offlineFailure);
      }
      if (worker.state === 'redundant' || worker.state === 'activated') {
        worker.removeEventListener('statechange', checkInstallState);
      }
    }
    worker.addEventListener('statechange', checkInstallState);
    checkInstallState();
  } catch (error) {
    console.warn('VITAL service worker registration failed.', error);
    showOfflineStatus(offlineFailure);
  }
}

(async () => {
  try {
    const request = indexedDB.open('vital', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('records', { keyPath: 'id' });
    db = await req(request);
    await refresh();
  } catch (error) {
    main.textContent = 'Unable to open local VITAL storage: ' + error.message;
    return;
  }
  await registerOfflineWorker();
})();

async function lookupFood(){const code=prompt('Enter product barcode');if(!code)return;const barcode=code.trim();if(!/^\d{8,14}$/.test(barcode))throw Error('Invalid barcode');const saved=kind('Catalog').find(record=>record.data.barcode===barcode);if(saved){form('Food',saved.data);return;}const r=await fetch('https://world.openfoodfacts.org/api/v2/product/'+barcode+'.json?fields=product_name,nutriments');if(!r.ok)throw Error('Lookup unavailable');const x=await r.json();if(x.status!==1||!x.product)throw Error('Product not found');const n=x.product.nutriments||{},d={name:x.product.product_name||'',barcode,source:'Open Food Facts',retrieved:day()};for(const [k,v] of Object.entries({kcal:'energy-kcal_100g',protein:'proteins_100g',carbs:'carbohydrates_100g',fat:'fat_100g',fiber:'fiber_100g'})){if(typeof n[v]==='number'&&Number.isFinite(n[v]))d[k]=n[v];}alert('Source: Open Food Facts. Verify against packaging; fill missing fields only if known.');form('Catalog',d);}
