const $ = (id) => document.getElementById(id);
let rows = [];
let validating = false;
const phoneHeaders = ['telefone','celular','whatsapp','fone','phone','numero','número','contato','mobile'];

function digits(v){ return String(v ?? '').replace(/\D/g,''); }
function normalizePhone(v){
  let n = digits(v);
  if (!n) return '';
  // Para números brasileiros locais com DDD, adiciona DDI 55.
  if ((n.length === 10 || n.length === 11) && !n.startsWith('55')) n = '55' + n;
  return n;
}
function classify(payload){
  if (!payload?.upstreamOk) return {status:'review',label:'Erro na consulta'};
  const d = payload.data;
  const candidates = [d?.valid,d?.isValid,d?.is_valid,d?.exists,d?.isWhatsapp,d?.is_whatsapp,d?.result?.valid,d?.result?.isValid,d?.data?.valid,d?.data?.isValid];
  if (candidates.some(v => v === true)) return {status:'valid',label:'Válido'};
  if (candidates.some(v => v === false)) return {status:'invalid',label:'Inválido'};
  const text = JSON.stringify(d ?? {}).toLowerCase();
  if (/"(valid|isvalid|is_valid|exists|iswhatsapp|is_whatsapp)"\s*:\s*true/.test(text)) return {status:'valid',label:'Válido'};
  if (/"(valid|isvalid|is_valid|exists|iswhatsapp|is_whatsapp)"\s*:\s*false/.test(text)) return {status:'invalid',label:'Inválido'};
  return {status:'review',label:'Revisar retorno'};
}
function updateDashboard(){
  const total=rows.length, valid=rows.filter(r=>r.status==='valid').length, invalid=rows.filter(r=>r.status==='invalid').length, review=rows.filter(r=>r.status==='review').length;
  $('mTotal').textContent=total; $('mValid').textContent=valid; $('mInvalid').textContent=invalid; $('mReview').textContent=review;
  $('pValid').textContent=`${total?Math.round(valid/total*100):0}% da base`; $('pInvalid').textContent=`${total?Math.round(invalid/total*100):0}% da base`;
  const done=rows.filter(r=>r.status!=='pending').length, pct=total?Math.round(done/total*100):0;
  $('progressBar').style.width=pct+'%'; $('progressPct').textContent=pct+'%'; $('progressText').textContent=`${done} de ${total} consultas concluídas`;
  $('queueInfo').textContent=total?`${total} contatos carregados · ${done} consultados`:'Aguardando lista de contatos.';
  $('validateBtn').disabled=!total||validating||!rows.some(r=>r.status==='pending'); $('exportBtn').disabled=!total;
}
function render(){
  const body=$('resultsBody');
  if(!rows.length){body.innerHTML='<tr><td colspan="5" class="empty">Importe uma base para visualizar os contatos.</td></tr>';updateDashboard();return;}
  body.innerHTML=rows.map((r,i)=>`<tr><td>${escapeHtml(r.company||r.name||'—')}</td><td>${escapeHtml(r.original||'—')}</td><td>${escapeHtml(r.number||'—')}</td><td><span class="badge ${r.status}">${r.label}</span></td><td>${escapeHtml(r.detail||'—')}</td></tr>`).join('');
  updateDashboard();
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function setRows(newRows){
  const seen=new Set(); rows=[];
  for(const r of newRows){const original=String(r.phone??r.telefone??r.whatsapp??r.celular??r.fone??r.number??'').trim();const number=normalizePhone(original);if(!number||seen.has(number))continue;seen.add(number);rows.push({company:r.company??r.empresa??'',name:r.name??r.nome??'',cnpj:r.cnpj??'',original,number,status:'pending',label:'Pendente',detail:''});}
  $('loadedInfo').textContent=`${rows.length} contatos preparados`;
  render();
}
function parseCSV(text){
  const first=text.split(/\r?\n/,1)[0]||''; const delimiter=(first.match(/;/g)||[]).length>(first.match(/,/g)||[]).length?';':',';
  const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/).filter(x=>x.trim());
  const parseLine=line=>{let out=[],cur='',q=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'&&line[i+1]==='"'&&q){cur+='"';i++;}else if(c==='"')q=!q;else if(c===delimiter&&!q){out.push(cur);cur='';}else cur+=c;}out.push(cur);return out;};
  const headers=parseLine(lines.shift()||'').map(x=>x.trim().toLowerCase());
  const phoneIndex=headers.findIndex(h=>phoneHeaders.some(k=>h===k||h.includes(k)));
  const idx=phoneIndex>=0?phoneIndex:headers.length-1;
  return lines.map(line=>{const a=parseLine(line);const o={};headers.forEach((h,i)=>o[h]=a[i]||'');o.phone=a[idx]||'';o.company=o.empresa||o['razão social']||o.razao_social||'';o.name=o.nome||o.name||'';o.cnpj=o.cnpj||'';return o;});
}
$('fileInput').addEventListener('change',async e=>{
  const f=e.target.files[0];if(!f)return;
  try{
    let data;
    if(/\.csv$/i.test(f.name)){data=parseCSV(await f.text());}
    else {if(!window.XLSX)throw new Error('Biblioteca de leitura Excel indisponível.');const wb=XLSX.read(await f.arrayBuffer(),{type:'array'});data=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:''}).map(o=>{const normalized={};for(const [k,v] of Object.entries(o))normalized[String(k).trim().toLowerCase()]=v;const key=Object.keys(normalized).find(h=>phoneHeaders.some(p=>h===p||h.includes(p)));return {...normalized,phone:key?normalized[key]:''};});}
    setRows(data);$('manualInput').value='';
  }catch(err){alert(err.message||'Não foi possível ler o arquivo.');}
  e.target.value='';
});
$('prepareBtn').addEventListener('click',()=>{const values=$('manualInput').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);setRows(values.map(phone=>({phone})));});
$('clearBtn').addEventListener('click',()=>{if(validating)return;rows=[];$('manualInput').value='';$('loadedInfo').textContent='Nenhum contato carregado';render();});
$('validateBtn').addEventListener('click',async()=>{
  if(validating)return;validating=true;updateDashboard();
  // Sequencial para reduzir risco de sobrecarga/limites na conta TalkMi.
  for(let i=0;i<rows.length;i++){
    const r=rows[i];if(r.status!=='pending')continue;
    r.status='review';r.label='Consultando';r.detail='Aguardando retorno';render();
    try{
      const response=await fetch('/api/validate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({number:r.number})});
      const payload=await response.json();
      if(!response.ok)throw new Error(payload.error||`Erro HTTP ${response.status}`);
      const result=classify(payload);r.status=result.status;r.label=result.label;
      r.detail=JSON.stringify(payload.data).slice(0,240);
      // Se a API devolver um número formatado conhecido, registra sem substituir o original.
      const formatted=payload.data?.number||payload.data?.formattedNumber||payload.data?.formatted_number||payload.data?.result?.number;
      if(formatted)r.validatedNumber=String(formatted);
    }catch(err){r.status='review';r.label='Erro na consulta';r.detail=err.message;}
    render();
  }
  validating=false;updateDashboard();
});
$('exportBtn').addEventListener('click',()=>{
  const headers=['empresa','nome','cnpj','telefone_original','numero_consultado','numero_retornado','status','retorno_talkmi'];
  const lines=[headers,...rows.map(r=>[r.company,r.name,r.cnpj,r.original,r.number,r.validatedNumber||'',r.label,r.detail||''])];
  const csv='\uFEFF'+lines.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(';')).join('\r\n');
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='selere-whatsapp-validator.csv';a.click();URL.revokeObjectURL(url);
});
(async()=>{try{const r=await fetch('/api/health');const d=await r.json();$('apiStatus').className='status-pill '+(d.configured?'ok':'bad');$('apiStatus').innerHTML=`<i></i>${d.configured?'Integração configurada':'Aguardando configuração TalkMi'}`;}catch{$('apiStatus').className='status-pill bad';$('apiStatus').innerHTML='<i></i> Backend indisponível';}})();
render();
