const $ = (id) => document.getElementById(id);
let rows = [];
let validating = false;
let tutorialStep = 0;
const phoneHeaders = ['telefone','celular','whatsapp','fone','phone','numero','número','contato','mobile'];
const tutorial = [
  {
    icon: '▤', title: 'Prepare sua planilha',
    text: 'Organize os contatos em uma planilha CSV ou Excel. Sempre que possível, utilize colunas separadas para empresa, CNPJ, nome e telefone. O telefone deve conter DDD e número.',
    tip: 'Dica: você também pode colar uma lista de telefones diretamente na plataforma, colocando um número por linha.'
  },
  {
    icon: '⇧', title: 'Importe seus contatos',
    text: 'Clique em “Selecionar arquivo” para escolher sua planilha. Se preferir, cole os telefones na área de texto e clique em “Preparar lista”.',
    tip: 'São aceitos arquivos CSV e Excel (.xlsx ou .xls). Em planilhas, utilize a primeira aba com os dados.'
  },
  {
    icon: '✓', title: 'Confira a lista preparada',
    text: 'Revise os nomes e telefones exibidos na tabela. A plataforma padroniza números brasileiros com DDD e remove registros duplicados com o mesmo número.',
    tip: 'Se algum telefone não aparecer, confira se a coluna está identificada como telefone, celular, WhatsApp ou outro nome equivalente.'
  },
  {
    icon: '▶', title: 'Inicie a validação',
    text: 'Quando estiver tudo certo, clique em “Iniciar validação”. O processamento acontece contato por contato. Acompanhe a barra de progresso e os status na tabela.',
    tip: 'Evite fechar ou atualizar a página enquanto a validação estiver em andamento.'
  },
  {
    icon: '▥', title: 'Entenda os resultados',
    text: '“WhatsApp identificado” indica que o número foi reconhecido como válido. “Não identificado” indica que não foi confirmado. “Precisa de revisão” representa uma consulta inconclusiva ou uma falha durante o processamento.',
    tip: 'Uma consulta inconclusiva não deve ser tratada automaticamente como número inválido. Confira os casos marcados para revisão.'
  },
  {
    icon: '↓', title: 'Exporte sua lista',
    text: 'Ao final, clique em “Exportar CSV” para baixar os contatos e seus respectivos resultados. O arquivo mantém os principais dados da empresa e do telefone original.',
    tip: 'A validação técnica não substitui o consentimento do contato nem autoriza automaticamente o envio de mensagens comerciais. Respeite a LGPD e as regras aplicáveis.'
  }
];

function digits(v){ return String(v ?? '').replace(/\D/g,''); }
function normalizePhone(v){
  let n = digits(v);
  if (!n) return '';
  if ((n.length === 10 || n.length === 11) && !n.startsWith('55')) n = '55' + n;
  return n;
}
function classify(payload){
  if (!payload?.upstreamOk) return {status:'review',label:'Precisa revisar'};
  const d = payload.data;
  const candidates = [d?.valid,d?.isValid,d?.is_valid,d?.exists,d?.isWhatsapp,d?.is_whatsapp,d?.result?.valid,d?.result?.isValid,d?.data?.valid,d?.data?.isValid];
  if (candidates.some(v => v === true)) return {status:'valid',label:'Identificado'};
  if (candidates.some(v => v === false)) return {status:'invalid',label:'Não identificado'};
  const text = JSON.stringify(d ?? {}).toLowerCase();
  if (/("(valid|isvalid|is_valid|exists|iswhatsapp|is_whatsapp)"\s*:\s*true)/.test(text)) return {status:'valid',label:'Identificado'};
  if (/("(valid|isvalid|is_valid|exists|iswhatsapp|is_whatsapp)"\s*:\s*false)/.test(text)) return {status:'invalid',label:'Não identificado'};
  return {status:'review',label:'Precisa revisar'};
}
function updateDashboard(){
  const total=rows.length, valid=rows.filter(r=>r.status==='valid').length, invalid=rows.filter(r=>r.status==='invalid').length, review=rows.filter(r=>r.status==='review').length;
  $('mTotal').textContent=total; $('mValid').textContent=valid; $('mInvalid').textContent=invalid; $('mReview').textContent=review;
  $('pValid').textContent=`${total?Math.round(valid/total*100):0}% da base`; $('pInvalid').textContent=`${total?Math.round(invalid/total*100):0}% da base`;
  const done=rows.filter(r=>r.status!=='pending').length, pct=total?Math.round(done/total*100):0;
  $('progressBar').style.width=pct+'%'; $('progressPct').textContent=pct+'%'; $('progressText').textContent=`${done} de ${total} consultas concluídas`;
  $('progressBar').parentElement.setAttribute('aria-valuenow', String(pct));
  $('queueInfo').textContent=total?`${total} contatos preparados · ${done} consultas concluídas`:'Aguardando lista de contatos.';
  $('validateBtn').disabled=!total||validating||!rows.some(r=>r.status==='pending'); $('exportBtn').disabled=!total;
}
function render(){
  const body=$('resultsBody');
  if(!rows.length){body.innerHTML='<tr><td colspan="5" class="empty">Importe uma lista para visualizar os contatos.</td></tr>';updateDashboard();return;}
  body.innerHTML=rows.map(r=>`<tr><td>${escapeHtml(r.company||r.name||'—')}</td><td>${escapeHtml(r.original||'—')}</td><td>${escapeHtml(r.number||'—')}</td><td><span class="badge ${r.status}">${escapeHtml(r.label)}</span></td><td>${escapeHtml(r.detail||'—')}</td></tr>`).join('');
  updateDashboard();
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function setRows(newRows){
  const seen=new Set(); rows=[];
  for(const r of newRows){
    const original=String(r.phone??r.telefone??r.whatsapp??r.celular??r.fone??r.number??'').trim();
    const number=normalizePhone(original);
    if(!number||seen.has(number))continue;
    seen.add(number);
    rows.push({company:r.company??r.empresa??r['razão social']??r.razao_social??'',name:r.name??r.nome??'',cnpj:r.cnpj??'',original,number,status:'pending',label:'Pendente',detail:''});
  }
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
    else {if(!window.XLSX)throw new Error('Não foi possível carregar o leitor de planilhas. Tente novamente ou utilize CSV.');const wb=XLSX.read(await f.arrayBuffer(),{type:'array'});data=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:''}).map(o=>{const normalized={};for(const [k,v] of Object.entries(o))normalized[String(k).trim().toLowerCase()]=v;const key=Object.keys(normalized).find(h=>phoneHeaders.some(p=>h===p||h.includes(p)));return {...normalized,phone:key?normalized[key]:''};});}
    setRows(data);$('manualInput').value='';
    if(!rows.length) alert('Nenhum telefone foi encontrado. Confira a coluna de telefones e tente novamente.');
  }catch(err){alert(err.message||'Não foi possível ler o arquivo.');}
  e.target.value='';
});
$('prepareBtn').addEventListener('click',()=>{
  const values=$('manualInput').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(!values.length){alert('Cole pelo menos um telefone ou selecione uma planilha.');return;}
  setRows(values.map(phone=>({phone})));
  if(!rows.length) alert('Não encontramos telefones válidos na lista informada. Confira os números e tente novamente.');
});
$('clearBtn').addEventListener('click',()=>{if(validating)return;rows=[];$('manualInput').value='';$('loadedInfo').textContent='Nenhum contato carregado';render();});
$('validateBtn').addEventListener('click',async()=>{
  if(validating)return;
  if(!confirm(`Você está prestes a iniciar a validação de ${rows.filter(r=>r.status==='pending').length} contato(s). Deseja continuar?`))return;
  validating=true;updateDashboard();
  for(let i=0;i<rows.length;i++){
    const r=rows[i];if(r.status!=='pending')continue;
    r.status='review';r.label='Consultando';r.detail='Consulta em andamento';render();
    try{
      const response=await fetch('/api/validate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({number:r.number})});
      const payload=await response.json();
      if(!response.ok)throw new Error(payload.error||'Não foi possível concluir esta consulta.');
      const result=classify(payload);r.status=result.status;r.label=result.label;
      r.detail=result.status==='valid'?'Número reconhecido como válido.':result.status==='invalid'?'Número não confirmado como WhatsApp válido.':'Não foi possível confirmar o resultado automaticamente.';
    }catch(err){r.status='review';r.label='Precisa revisar';r.detail=err.message||'Falha ao concluir a consulta. Tente novamente mais tarde.';}
    render();
  }
  validating=false;updateDashboard();
});
$('exportBtn').addEventListener('click',()=>{
  const headers=['empresa','nome','cnpj','telefone_original','numero_padronizado','status','detalhe_analise'];
  const lines=[headers,...rows.map(r=>[r.company,r.name,r.cnpj,r.original,r.number,r.label,r.detail||''])];
  const csv='\uFEFF'+lines.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(';')).join('\r\n');
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='selere-validacao-contatos.csv';a.click();URL.revokeObjectURL(url);
});

function renderTutorial(){
  const step=tutorial[tutorialStep];
  $('tutorialStepCount').textContent=`PASSO ${tutorialStep+1} DE ${tutorial.length}`;
  $('tutorialIcon').textContent=step.icon;
  $('tutorialStepTitle').textContent=step.title;
  $('tutorialStepText').textContent=step.text;
  $('tutorialTip').textContent=step.tip;
  $('tutorialProgressBar').style.width=`${((tutorialStep+1)/tutorial.length)*100}%`;
  $('tutorialPrevBtn').disabled=tutorialStep===0;
  $('tutorialNextBtn').textContent=tutorialStep===tutorial.length-1?'Concluir':'Próximo passo';
}
function openTutorial(){tutorialStep=0;renderTutorial();$('helpModal').hidden=false;$('closeHelpBtn').focus();document.body.classList.add('modal-open');}
function closeTutorial(){$('helpModal').hidden=true;document.body.classList.remove('modal-open');$('helpBtn').focus();}
$('helpBtn').addEventListener('click',openTutorial);
$('quickHelpBtn').addEventListener('click',openTutorial);
$('closeHelpBtn').addEventListener('click',closeTutorial);
$('tutorialPrevBtn').addEventListener('click',()=>{if(tutorialStep>0){tutorialStep--;renderTutorial();}});
$('tutorialNextBtn').addEventListener('click',()=>{if(tutorialStep<tutorial.length-1){tutorialStep++;renderTutorial();}else closeTutorial();});
$('helpModal').addEventListener('click',e=>{if(e.target===$('helpModal'))closeTutorial();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('helpModal').hidden)closeTutorial();});

(async()=>{
  try{
    const r=await fetch('/api/health');const d=await r.json();
    $('apiStatus').className='status-pill '+(d.configured?'ok':'bad');
    $('apiStatus').innerHTML=`<i></i>${d.configured?'Serviço pronto para uso':'Configuração pendente'}`;
  }catch{
    $('apiStatus').className='status-pill bad';
    $('apiStatus').innerHTML='<i></i> Serviço temporariamente indisponível';
  }
})();
render();
