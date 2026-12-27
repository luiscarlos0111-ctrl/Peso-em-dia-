export const STORAGE_KEY = 'peso-em-dia-v1';
export const MAX_NOTE = 2000;
export function today(d = new Date()) {
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}
export function dayNumber(date) { return Date.parse(date+'T00:00:00Z')/86400000; }
export function validDate(date, current=today()) {
  return typeof date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(dayNumber(date)) && new Date(dayNumber(date)*86400000).toISOString().slice(0,10)===date && date >= '1900-01-01' && date <= current;
}
export function parseWeight(value) {
  const s=String(value).trim().replace(',', '.');
  if(!/^\d+(?:\.\d{1,2})?$/.test(s)) return null;
  const n=Number(s);
  return Number.isFinite(n) && n>0 && n<=1000 ? Math.round(n*100)/100 : null;
}
export function validateEntry(entry,current=today()) {
  if(!entry || !validDate(entry.date,current)) throw new Error('Informe uma data válida, sem datas futuras.');
  const weight=parseWeight(entry.weight);
  if(weight===null) throw new Error('Informe um peso válido em kg, com até duas casas decimais.');
  const note=String(entry.note??'').trim();
  if(note.length>MAX_NOTE) throw new Error('A anotação deve ter até 2.000 caracteres.');
  return {date:entry.date,weight,note};
}
export function sorted(entries) { return [...entries].sort((a,b)=>a.date.localeCompare(b.date)); }
export function upsert(entries,entry,originalDate=null,current=today()) {
  const next=validateEntry(entry,current);
  return sorted([...entries.filter(e=>e.date!==next.date && e.date!==originalDate),next]);
}
export function removeEntry(entries,date) { return entries.filter(e=>e.date!==date); }
export function periodEntries(entries,period,current=today()) {
  const rows=sorted(entries);
  if(period==='all') return rows;
  const n=Number(period);
  return rows.filter(e=>dayNumber(e.date)>=dayNumber(current)-(n-1) && e.date<=current);
}
export function stats(entries) {
  const rows=sorted(entries);
  if(!rows.length) return {count:0,latest:null,first:null,delta:null,previousDelta:null,average:null};
  const first=rows[0], latest=rows.at(-1);
  const round=n=>Math.round((n+Number.EPSILON)*100)/100;
  return {count:rows.length,latest,first,delta:rows.length>1?round(latest.weight-first.weight):null,previousDelta:rows.length>1?round(latest.weight-rows.at(-2).weight):null,average:round(rows.reduce((s,e)=>s+e.weight,0)/rows.length)};
}
export function decodeBackup(text,current=today()) {
  const data=JSON.parse(text);
  if(!data || data.version!==1 || !Array.isArray(data.entries)) throw new Error('Arquivo de backup incompatível.');
  if(data.entries.length>100000) throw new Error('Arquivo grande demais.');
  const mapped=data.entries.map(e=>validateEntry(e,current));
  if(new Set(mapped.map(e=>e.date)).size!==mapped.length) throw new Error('O backup contém datas duplicadas.');
  return sorted(mapped);
}
export function encodeBackup(entries) { return JSON.stringify({version:1,entries:sorted(entries)},null,2); }
export function mergeEntries(existing,incoming) {
  const result=new Map(existing.map(e=>[e.date,e]));
  incoming.forEach(e=>result.set(e.date,e));
  return sorted([...result.values()]);
}
export function csv(entries) {
  const escape=v=>'"'+String(v).replace(/^[=+\-@\t\r\n]/,"'$&").replace(/"/g,'""')+'"';
  return '\uFEFFData;Peso (kg);Anotação\r\n'+sorted(entries).map(e=>[e.date,e.weight.toFixed(2).replace('.',','),escape(e.note)].join(';')).join('\r\n');
}
export function chartScale(entries) {
  if(!entries.length) return null;
  const dates=entries.map(e=>dayNumber(e.date)), weights=entries.map(e=>e.weight);
  const min=Math.min(...weights),max=Math.max(...weights);
  const baseStep= Math.max((max-min)/4,0.25);
  const magnitude=10**Math.floor(Math.log10(baseStep));
  const step=([1,2,2.5,5,10].find(x=>x*magnitude>=baseStep)??10)*magnitude;
  const low=Math.max(0,Math.floor((min-step*.5)/step)*step);
  const high=Math.ceil((max+step*.5)/step)*step;
  return {start:Math.min(...dates),end:Math.max(...dates),low,high,step};
}
