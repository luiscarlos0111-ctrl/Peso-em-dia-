import {STORAGE_KEY, today, dayNumber, parseWeight, validateEntry, sorted, upsert, removeEntry, periodEntries, stats, encodeBackup, decodeBackup, mergeEntries, csv, chartScale} from './model.mjs';
const $=id=>document.getElementById(id), fmt=n=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:2}).format(n);
const dateFmt=d=>d.split('-').reverse().join('/');
const signed=n=>n===null?'—':(n>0?'+':n<0?'−':'')+fmt(Math.abs(n));
let entries=[], editing=null, period='all', storageOkay=true, toastTimer, confirmBusy=false;
const form=$('entryForm'), date=$('date'), weight=$('weight'), note=$('note');
const nativeStorage=window.AndroidBridge && typeof window.AndroidBridge.loadEntries==='function' && typeof window.AndroidBridge.storeEntries==='function';
function toast(message){clearTimeout(toastTimer);$('toast').textContent=message;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,3500);}
function alertStorage(message){$('storageAlert').hidden=false;$('storageAlert').textContent=message;}
try {
 const raw=nativeStorage?window.AndroidBridge.loadEntries():localStorage.getItem(STORAGE_KEY);
 if(raw) entries=decodeBackup(raw);
} catch(e) {
 storageOkay=false;alertStorage('Não foi possível ler seus dados salvos. Os registros não serão sobrescritos. Verifique se o navegador permite armazenamento local.');
}
function save(next) {
 if(!storageOkay){toast('Armazenamento indisponível. Nenhuma alteração foi salva.');return false;}
 try {const data=encodeBackup(next);if(nativeStorage){if(!window.AndroidBridge.storeEntries(data))throw new Error('Falha no armazenamento');}else localStorage.setItem(STORAGE_KEY,data);entries=next;return true;}
 catch {alertStorage('Não foi possível salvar. Verifique o espaço e as permissões do navegador. Seus registros anteriores foram preservados.');return false;}
}
function confirm(title,details,accept='Confirmar',danger=false){
 if(confirmBusy) return Promise.resolve(false);
 const dialog=$('confirmDialog');
 $('dialogTitle').textContent=title;$('dialogText').textContent=details;$('dialogAccept').textContent=accept;$('dialogAccept').classList.toggle('danger',danger);
 if(typeof dialog.showModal!=='function')return Promise.resolve(window.confirm(title+'\n'+details));
 confirmBusy=true;dialog.returnValue='cancel';dialog.showModal();return new Promise(resolve=>dialog.addEventListener('close',()=>{confirmBusy=false;resolve(dialog.returnValue==='ok');},{once:true}));
}
function resetForm(){
 editing=null;date.max=today();date.value=today();weight.value='';note.value='';
 $('formTitle').textContent='Registrar peso';$('saveBtn').textContent='Salvar registro';$('cancelEdit').hidden=true;$('formError').hidden=true;updateNote();
}
function updateNote(){$('noteCount').textContent=note.value.length.toLocaleString('pt-BR')+' / 2.000';}
note.addEventListener('input',updateNote);
$('cancelEdit').addEventListener('click',resetForm);
form.addEventListener('submit',async ev=>{
 ev.preventDefault();$('formError').hidden=true;date.max=today();let record;
 try {record=validateEntry({date:date.value,weight:weight.value,note:note.value});}
 catch(e){$('formError').textContent=e.message;$('formError').hidden=false;return;}
 const collision=entries.find(e=>e.date===record.date);
 if(collision && record.date!==editing){
  if(!await confirm('Já existe um registro nessa data.', 'Substituir a medição e a anotação de '+dateFmt(record.date)+'?', 'Substituir'))return;
 }
 if(save(upsert(entries,record,editing))){resetForm();render();toast('Registro salvo com sucesso.');}
});
function editEntry(e){
 editing=e.date;date.value=e.date;weight.value=fmt(e.weight).replaceAll('.','');note.value=e.note;updateNote();$('formTitle').textContent='Editar registro';$('saveBtn').textContent='Salvar alterações';$('cancelEdit').hidden=false;$('formError').hidden=true;$('registro').scrollIntoView({behavior:'smooth',block:'start'});weight.focus({preventScroll:true});
}
async function deleteEntry(e){
 if(!await confirm('Excluir registro?', 'A medição de '+dateFmt(e.date)+' e suas anotações serão removidas.', 'Excluir',true))return;
 if(save(removeEntry(entries,e.date))){if(editing===e.date)resetForm();render();toast('Registro excluído.');}
}
function renderOverview(){
 const s=stats(entries);
 $('latestWeight').textContent=s.latest?fmt(s.latest.weight):'—';
 $('firstWeight').textContent=s.first?fmt(s.first.weight):'—';
 $('latestDate').textContent=s.latest?dateFmt(s.latest.date):'Nenhum registro';
 $('firstDate').textContent=s.first?dateFmt(s.first.date):'Primeira medição';
 $('totalDelta').textContent=signed(s.delta);$('lastDelta').textContent=signed(s.previousDelta);
 $('historyCount').textContent=s.count===0?'Nenhuma medição cadastrada':s.count+' '+(s.count===1?'medição cadastrada':'medições cadastradas');
}
function renderHistory(){
 const query=$('search').value.trim().toLocaleLowerCase('pt-BR');
 const rows=sorted(entries).filter(e=>!query||dateFmt(e.date).includes(query)||e.date.includes(query)||fmt(e.weight).includes(query)||e.note.toLocaleLowerCase('pt-BR').includes(query));
 if($('historyOrder').value==='newest')rows.reverse();
 const list=$('historyList');list.replaceChildren();
 $('historyEmpty').hidden=rows.length!==0;
 $('historyEmpty').querySelector('strong').textContent=entries.length?'Nenhum resultado':'Nenhum registro ainda';
 $('historyEmpty').querySelector('p').textContent=entries.length?'Tente buscar outra data ou anotação.':'Suas medições e anotações aparecerão aqui.';
 for(const e of rows){
  const row=document.createElement('article');row.className='history-row';
  const d=document.createElement('div');d.className='record-date';d.textContent=dateFmt(e.date);
  const w=document.createElement('div');w.className='record-weight';w.append(fmt(e.weight)+' ');const kg=document.createElement('small');kg.textContent='kg';w.append(kg);
  const n=document.createElement('div');n.className='record-note';n.textContent=e.note||'Sem anotação';
  const actions=document.createElement('div');actions.className='record-actions';
  const edit=document.createElement('button');edit.type='button';edit.textContent='Editar';edit.setAttribute('aria-label','Editar registro de '+dateFmt(e.date));edit.addEventListener('click',()=>editEntry(e));
  const del=document.createElement('button');del.type='button';del.className='danger';del.textContent='Excluir';del.setAttribute('aria-label','Excluir registro de '+dateFmt(e.date));del.addEventListener('click',()=>deleteEntry(e));
  actions.append(edit,del);row.append(d,w,n,actions);list.append(row);
 }
}
function drawChart(){
 const rows=periodEntries(entries,period), cvs=$('chart'), empty=$('chartEmpty');
 const s=stats(rows);
 $('chartSummary').textContent=rows.length?rows.length+' '+(rows.length===1?'medição':'medições')+' · média '+fmt(s.average)+' kg':'0 medições';
 empty.hidden=rows.length!==0;cvs.hidden=rows.length===0;
 if(!rows.length){empty.querySelector('strong').textContent=entries.length?'Sem registros no período':'Seu gráfico começa aqui';empty.querySelector('span').textContent=entries.length?'Escolha outro período para visualizar suas medições.':'Adicione seu primeiro registro para acompanhar a evolução.';return;}
 const box=$('chartArea').getBoundingClientRect(),width=box.width,height=box.height;
 if(width<10||height<10)return;
 const dpr=Math.min(window.devicePixelRatio||1,3);cvs.width=Math.round(width*dpr);cvs.height=Math.round(height*dpr);
 const ctx=cvs.getContext('2d');if(!ctx)return;ctx.scale(dpr,dpr);
 const scale=chartScale(rows), {start,end,low,high,step}=scale;
 const p={l:57,r:15,t:21,b:40},w=width-p.l-p.r,h=height-p.t-p.b;
 const x=e=>start===end?p.l+w/2:p.l+(dayNumber(e.date)-start)/(end-start)*w;
 const y=e=>p.t+(high-e.weight)/(high-low)*h;
 cvs.setAttribute('aria-label','Gráfico de '+rows.length+' '+(rows.length===1?'medição':'medições')+'. Primeiro peso no período: '+fmt(s.first.weight)+' kg; último: '+fmt(s.latest.weight)+' kg; média: '+fmt(s.average)+' kg.');
 ctx.font='12px system-ui';ctx.textBaseline='middle';ctx.textAlign='right';ctx.fillStyle='#60736e';ctx.strokeStyle='#e4ede8';ctx.lineWidth=1;
 for(let i=0;i<=Math.min(20,Math.round((high-low)/step));i++){
  const value=low+step*i, yy=y({weight:value});ctx.beginPath();ctx.moveTo(p.l,yy);ctx.lineTo(width-p.r,yy);ctx.stroke();ctx.fillText(fmt(value),p.l-8,yy);
 }
 const labelCount=Math.min(rows.length,width<380?3:5);
 const indices=[...new Set(Array.from({length:labelCount},(_,i)=>labelCount===1?0:Math.round(i*(rows.length-1)/(labelCount-1))))];
 // Date labels use equal positions only when actual time spacing allows.
 let lastX=-Infinity;
 for(let j=0;j<indices.length;j++){
  const e=rows[indices[j]],xx=x(e),label=e.date.slice(8)+'/'+e.date.slice(5,7)+(end-start>365?'/'+e.date.slice(2,4):'');
  const labelW=ctx.measureText(label).width;
  const desired=Math.max(labelW/2+2,Math.min(width-labelW/2-2,xx));
  if(desired-lastX<55)continue;ctx.textAlign='center';ctx.fillText(label,desired,height-17);lastX=desired;
 }
 if(rows.length>1){
  const gradient=ctx.createLinearGradient(0,p.t,0,p.t+h);gradient.addColorStop(0,'#a6dfcda8');gradient.addColorStop(1,'#e7f6ef12');
  ctx.beginPath();ctx.moveTo(x(rows[0]),y(rows[0]));rows.slice(1).forEach(e=>ctx.lineTo(x(e),y(e)));ctx.lineTo(x(rows.at(-1)),p.t+h);ctx.lineTo(x(rows[0]),p.t+h);ctx.closePath();ctx.fillStyle=gradient;ctx.fill();
  ctx.beginPath();ctx.moveTo(x(rows[0]),y(rows[0]));rows.slice(1).forEach(e=>ctx.lineTo(x(e),y(e)));ctx.strokeStyle='#126c59';ctx.lineWidth=2.5;ctx.lineJoin='round';ctx.stroke();
 }
 rows.forEach((e,i)=>{if(rows.length>70&&i!==0&&i!==rows.length-1)return;ctx.beginPath();ctx.arc(x(e),y(e),rows.length>30?2.5:4,0,Math.PI*2);ctx.fillStyle='#176b57';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.stroke();});
}
function render(){renderOverview();renderHistory();drawChart();$('csvBtn').disabled=entries.length===0;$('backupBtn').disabled=entries.length===0;}
$('search').addEventListener('input',renderHistory);$('historyOrder').addEventListener('change',renderHistory);
document.querySelectorAll('[data-period]').forEach(button=>{button.setAttribute('aria-pressed',String(button.dataset.period===period));button.addEventListener('click',()=>{period=button.dataset.period;document.querySelectorAll('[data-period]').forEach(b=>{b.classList.toggle('selected',b===button);b.setAttribute('aria-pressed',String(b===button));});drawChart();});});
function download(data,type,name){if(window.AndroidBridge && typeof window.AndroidBridge.saveFile==='function'){window.AndroidBridge.saveFile(name,type,data);return;}const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
$('backupBtn').addEventListener('click',()=>download(encodeBackup(entries),'application/json','Peso_em_Dia_backup_'+today()+'.json'));
$('csvBtn').addEventListener('click',()=>download(csv(entries),'text/csv;charset=utf-8','Peso_em_Dia_'+today()+'.csv'));
$('importBtn').addEventListener('click',()=>$('importFile').click());
$('importFile').addEventListener('change',async ev=>{
 const file=ev.target.files[0];ev.target.value='';if(!file)return;
 try {if(file.size>10*1024*1024)throw new Error('O arquivo é grande demais.');
 const incoming=decodeBackup(await file.text());
 if(!incoming.length){toast('O backup está vazio.');return;}
 const duplicates=incoming.filter(e=>entries.some(x=>x.date===e.date)).length;
 if(!await confirm('Importar backup?',incoming.length+' registro(s) serão importados. '+(duplicates?duplicates+' data(s) coincidem e serão substituídas.':'Os registros existentes serão mantidos.'),'Importar'))return;
 if(save(mergeEntries(entries,incoming))){resetForm();render();toast('Backup importado com sucesso.');}
 } catch (e){toast('Não foi possível importar: '+(e instanceof SyntaxError?'arquivo JSON inválido':e.message));}
});
window.addEventListener('resize',drawChart);if('ResizeObserver' in window)new ResizeObserver(drawChart).observe($('chartArea'));
window.addEventListener('focus',()=>{date.max=today();});
window.addEventListener('storage',ev=>{if(ev.key!==STORAGE_KEY)return;try{entries=ev.newValue?decodeBackup(ev.newValue):[];resetForm();render();toast('Registros atualizados.');}catch{alertStorage('Não foi possível ler os registros atualizados.');}});
$('todayLabel').textContent=new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date());
resetForm();render();
