
async function uploadFile(){
 const file=document.getElementById('file').files[0];
 const status=document.getElementById('status');
 if(!file){status.textContent='Сначала выберите Excel-файл.';return;}
 const data=new FormData();
 data.append('file',file);
 status.textContent='Загрузка...';
 try{
  const response={ok:true,json:async()=>await WorkspaceEngine.addDocument(file)};
  const result=await response.json();
  if(!response.ok)throw new Error(result.detail||'Ошибка загрузки');
  status.textContent='Документ успешно загружен: '+file.name;
  await loadDocuments();
  await loadComparisonDocuments();
  await wpRefreshReports();
 }catch(error){status.textContent='Ошибка: '+error.message;}
}
async function loadDocuments(){
 const box=document.getElementById('documents');
 try{
  const response={ok:true,json:async()=>WorkspaceEngine.listDocuments()};
  if(!response.ok)throw new Error('Не удалось получить список');
  const data=await response.json();
  const items=Array.isArray(data)?data:(data.documents||[]);
  document.dispatchEvent(new Event("workspace-documents-changed"));
  box.innerHTML='<h3>Загруженные документы</h3>';
  if(!items.length){box.innerHTML+='<p>Документов пока нет.</p>';return;}
  items.forEach(item=>{
   const div=document.createElement('div');
   div.className='document';
   div.innerHTML='';
const name=document.createElement('span');
name.textContent=item.original_name||item.filename||item.original_filename||item.name||'Документ';
const button=document.createElement('button');
button.textContent='Открыть аналитику';
button.onclick=()=>showAnalytics(item.id);
div.appendChild(name);
div.appendChild(button);

const deleteButton=document.createElement('button');
deleteButton.textContent='\u0423\u0434\u0430\u043b\u0438\u0442\u044c';
deleteButton.style.background='#dc2626';
deleteButton.style.marginLeft='8px';

deleteButton.onclick=async()=>{

    if(!confirm('Delete document and related reports?')) return;

    WorkspaceEngine.deleteDocument(item.id);

    document.getElementById('file').value='';
    document.getElementById('analytics').replaceChildren();

    comparisonData=null;

    document.getElementById('compareResults').replaceChildren();
    document.getElementById('compareStatus').textContent='';
    document.getElementById('status').textContent='';

    await loadDocuments();
    await loadComparisonDocuments();
    await wpRefreshReports();
};

div.appendChild(deleteButton);

   box.appendChild(div);
  });
 }catch(error){box.textContent='Не удалось загрузить список документов.';}
}
loadDocuments();

async function showAnalytics(documentId){
 const box=document.getElementById('analytics');
 box.innerHTML='<h3>Загрузка аналитики...</h3>';
 try{
  const response={ok:true,json:async()=>await WorkspaceEngine.getAnalytics(documentId)};
  const data=await response.json();
  if(!response.ok)throw new Error(data.detail||'Ошибка аналитики');

  // Uploaded reports can contain native Statistics sheets instead of WP Statistics.
  if(!Array.isArray(data.statistics)||!data.statistics.length){
   const nativeStats=await WorkspaceComparison.getComparisonData(documentId);
   data.statistics=nativeStats.top_errors.map(r=>({
    'Модель':WorkspaceModelLabel(r.model),
    'Этап':r.stage,
    'Ранг':r.rank,
    'PTB text':r.block,
    'DTC code':r.dtc,
    'Уникальные ошибки':r.errors
   }));
  }

  if(!Array.isArray(data.trend)||!data.trend.length){
   // The unprocessed workbook stores daily trends separately for each model.
   const workbook=await WorkspaceEngine.readWorkbook(documentId);
   data.trend=['cs145','cs133'].flatMap(model=>{
    try{
     return WorkspaceModels.readModelTrend(workbook,model).map(r=>({
      'Дата':r.date,
      'Категория':WorkspaceModelLabel(r.model)+' · '+r.category,
      'Ошибки за день':r.errors,
      'Среднее за 7 дней':r.average
     }));
    }catch(error){
     console.warn('Не удалось прочитать лист динамики '+model,error);
     return [];
    }
   });
  }

  const safeText=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let html='<h3>Аналитика: '+safeText(data.document.original_name||'Документ')+'</h3>';
  


html+='<h3>Обзор ошибок по этапам</h3>';

['INI','EOL','QUIT'].forEach(stage=>{
 const rows=(data.statistics||[]).filter(r=>r['Этап']===stage);

 html+='<div style="background:#f5f7fa;border:1px solid #dce2ea;border-radius:10px;padding:12px;margin:12px 0">';
 html+='<h4 style="color:#4776ac;margin:0 0 12px">'+stage+' — '+rows.length+' записей</h4>';
 html+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px">';

 rows.forEach(r=>{
  html+='<div style="background:white;border:1px solid #dce2ea;border-top:3px solid #8296b0;border-radius:8px;padding:12px;overflow-wrap:anywhere">';
  html+='<div style="color:#4776ac;font-weight:bold">'+safeText([r['Модель'],r['PTB text']].filter(Boolean).join(' · '))+'</div>';
  html+='<div style="font-size:30px;font-weight:bold;color:#17243a;margin:8px 0">'+safeText(r['Уникальные ошибки'])+'</div>';
  html+='<div style="font-size:12px;color:#69758a">Уникальные ошибки</div>';
  html+='<hr style="border:0;border-top:1px solid #ddd">';
  html+='<div style="font-size:12px">Ранг: '+safeText(r['Ранг'])+'</div>';
  html+='<div style="font-size:12px;margin-top:6px">DTC: '+safeText(r['DTC code'])+'</div>';

html+='<details style="margin-top:12px;border-top:1px solid #dce2ea;padding-top:10px">';
html+='<summary style="cursor:pointer;color:#2563eb;font-size:13px;font-weight:bold">Подробнее</summary>';
html+='<div style="font-size:12px;line-height:1.6;margin-top:10px;white-space:pre-wrap">';
html+='<b>Этап:</b> '+safeText(r['Этап']??'Нет данных')+'<br>';
html+='<b>VIN и повторы:</b><br>'+safeText(r['VIN и повторы']||'Нет данных')+'<br><br>';
html+='<b>Описание ошибки:</b><br>'+safeText(r['Описание ошибки']||'Нет данных')+'<br><br>';
html+='<b>Решение:</b><br>'+safeText(r['Решение']||'Нет данных');
html+='</div></details>';

  html+='</div>';
 });

 html+='</div></div>';
});
html+='<h4>Статистика ошибок</h4>';
html+='<label for="stageFilter">Фильтр по этапу: </label>';
html+='<select id="stageFilter">';
html+='<option value="Все">Все этапы</option>';
html+='<option value="INI">INI</option>';
html+='<option value="EOL">EOL</option>';
html+='<option value="QUIT">QUIT</option>';
html+='</select>';

if(data.statistics && data.statistics.length){
 const hasModels=data.statistics.some(row=>row['Модель']);
 html+='<table border="1" cellpadding="6"><tr>'+(hasModels?'<th>Модель</th>':'')+'<th>Этап</th><th>Ранг</th><th>PTB</th><th>DTC</th><th>Уникальные ошибки</th></tr>';
 data.statistics.forEach(row=>{
  const stage=row['Этап']||'';
  html+='<tr data-stage="'+safeText(stage)+'">'+(hasModels?'<td>'+safeText(row['Модель'])+'</td>':'')+'<td>'+safeText(stage)+'</td><td>'+safeText(row['Ранг']??'')+'</td><td>'+safeText(row['PTB text']??'')+'</td><td>'+safeText(row['DTC code']??'')+'</td><td>'+safeText(row['Уникальные ошибки']??'')+'</td></tr>';
 });
 html+='</table>';
}

html+='<h4>Динамика ошибок по датам</h4>';

const trendRows=Array.isArray(data.trend)?data.trend:[];
const daily=Object.create(null);

function validTrendDate(value){
 const key=String(value??'').slice(0,10);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(key))return '';
 const parsed=new Date(key+'T00:00:00Z');
 if(!Number.isFinite(parsed.getTime()))return '';
 return parsed.toISOString().slice(0,10)===key?key:'';
}

function validTrendNumber(value){
 const n=Number(value);
 return Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER?n:0;
}

trendRows.forEach(row=>{
 const date=row['Дата']||row['date']||row['Date'];
 if(!date)return;

 const key=validTrendDate(date);
 if(!key)return;
 if(!daily[key])daily[key]={errors:0,average:0,count:0};

 const errors=validTrendNumber(row['Ошибки за день']??row['errors']??row['Errors']??0)||0;
 const average=validTrendNumber(row['Среднее за 7 дней']??row['average']??row['Average']??0)||0;

 daily[key].errors+=errors;
 daily[key].average+=average;
 daily[key].count++;
});

const days=Object.keys(daily).sort();
if(days.length){
 const values=days.map(day=>({
  date:day,
  errors:daily[day].errors,
  average:daily[day].average/daily[day].count
 }));

 const max=values.reduce((m,v)=>Math.max(m,v.errors,v.average),1);
 const maxErrors=values.reduce((m,v)=>Math.max(m,v.errors),0);
 const W=900,H=320,L=55,R=20,T=20,B=45;
 const x=i=>L+i*(W-L-R)/Math.max(1,values.length-1);
 const y=v=>H-B-v/max*(H-T-B);

 const errorPoints=values.map((v,i)=>`${x(i)},${y(v.errors)}`).join(' ');
 const averagePoints=values.map((v,i)=>`${x(i)},${y(v.average)}`).join(' ');

 html+='<p>Период: '+days[0]+' — '+days[days.length-1]+'</p>';
 html+='<div style="width:100%;overflow-x:auto">';
 html+='<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;min-width:650px;height:auto;background:#fff;border:1px solid #ddd">';
 for(let i=0;i<=4;i++){
  const yy=T+i*(H-T-B)/4;
  const val=Math.round(max*(4-i)/4);
  html+='<line x1="'+L+'" y1="'+yy+'" x2="'+(W-R)+'" y2="'+yy+'" stroke="#ddd"/>';
  html+='<text x="'+(L-8)+'" y="'+(yy+4)+'" text-anchor="end" font-size="12" fill="#555">'+val+'</text>';
 }
 html+='<polyline points="'+errorPoints+'" fill="none" stroke="#2563eb" stroke-width="2"/>';
 html+='<polyline points="'+averagePoints+'" fill="none" stroke="#f59e0b" stroke-width="3"/>';
 [0,Math.floor((days.length-1)/2),days.length-1].forEach(i=>{
  html+='<text x="'+x(i)+'" y="'+(H-12)+'" text-anchor="middle" font-size="11" fill="#555">'+days[i]+'</text>';
 });
 values.forEach((v,i)=>{
  html+='<circle cx="'+x(i)+'" cy="'+y(v.errors)+'" r="3" fill="#2563eb"><title>'+v.date+': '+v.errors+'</title></circle>';
  if(v.errors>0 && (i%Math.max(1,Math.ceil(values.length/25))===0 || v.errors===maxErrors)){
   html+='<text x="'+x(i)+'" y="'+(y(v.errors)-8)+'" text-anchor="middle" font-size="11" fill="#2563eb">'+v.errors+'</text>';
  }
 });
 html+='</svg></div>';
 html+='<p><span style="color:#2563eb">●</span> Ошибки за день &nbsp; <span style="color:#f59e0b">●</span> Среднее за 7 дней</p>';
 html+='<p>Всего дней: '+days.length+'</p>';
}else{
 html+='<p>Данные динамики не найдены.</p>';
}

  
box.innerHTML=html;
const trendPanel=document.createElement('section');
trendPanel.style.cssText='background:#f5f7fa;border:1px solid #dce2ea;border-radius:10px;padding:15px;margin:20px 0';
trendPanel.innerHTML='<h3>Ежедневный тренд ошибок</h3><div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center"><label>Блок: <select id="trendCategory"></select></label><label>С: <input type="date" id="trendFrom"></label><label>По: <input type="date" id="trendTo"></label></div><div id="trendCards" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;margin-top:15px"></div>';

box.prepend(trendPanel);

const categorySelect=trendPanel.querySelector('#trendCategory');
const fromInput=trendPanel.querySelector('#trendFrom');
const toInput=trendPanel.querySelector('#trendTo');
const cards=trendPanel.querySelector('#trendCards');

const records=(Array.isArray(data.trend)?data.trend:[]).filter(r=>validTrendDate(r['Дата']));
const categories=[...new Set(records.map(r=>r['Категория']).filter(Boolean))].sort();
const dates=records.map(r=>String(r['Дата']||'').slice(0,10)).filter(Boolean).sort();

categories.forEach(category=>{
 categorySelect.add(new Option(category,category));
});

if(dates.length){
 const minDate=dates[0];
 const maxDate=dates[dates.length-1];

 fromInput.min=minDate;
 fromInput.max=maxDate;
 toInput.min=minDate;
 toInput.max=maxDate;

 fromInput.value=minDate;
 toInput.value=maxDate;
}

function renderTrendCards(){
 const selected=categorySelect.value;
 const rows=records.filter(r=>r['Категория']===selected).sort((a,b)=>String(a['Дата']).localeCompare(String(b['Дата'])));

 cards.innerHTML='';

 rows.forEach((r,i)=>{
  const date=String(r['Дата']||'').slice(0,10);
  if(fromInput.value && date<fromInput.value)return;
  if(toInput.value && date>toInput.value)return;

  const count=validTrendNumber(r['Ошибки за день']);
  const avg=r['Среднее за 7 дней'];
  const previous=i>0?rows[i-1]:null;
  const diff=previous?count-(validTrendNumber(previous['Ошибки за день'])):null;
  const color=diff>0?'#dc2626':diff<0?'#16a34a':'#64748b';
  const change=diff===null?'Нет сравнения':diff>0?'Рост: +'+diff:diff<0?'Снижение: '+diff:'Без изменений';

  const card=document.createElement('div');
  card.style.cssText='background:white;border:1px solid #dce2ea;border-top:3px solid '+color+';border-radius:8px;padding:12px';

  card.innerHTML='<div style="color:#4776ac;font-weight:bold">'+safeText(selected)+'</div>'+
  '<div style="font-size:12px;color:#64748b">'+safeText(date)+'</div>'+
  '<div style="font-size:32px;font-weight:bold;margin:8px 0">'+count+'</div>'+
  '<div style="font-size:12px">Ошибок за день</div>'+
  '<hr style="border:0;border-top:1px solid #ddd">'+
  '<div style="font-size:12px">Среднее за 7 дней: <b>'+safeText(avg??'Нет данных')+'</b></div>'+
  '<div style="font-size:12px;margin-top:8px;color:'+color+'">'+change+'</div>';

  cards.appendChild(card);
 });

 if(!cards.children.length)cards.textContent='Нет данных за выбранный период.';
}

categorySelect.addEventListener('change',renderTrendCards);
function updateTrendPeriod(changed){
 const minDate=dates[0];
 const maxDate=dates[dates.length-1];

 if(!minDate || !maxDate)return;

 for(const input of [fromInput,toInput]){
  if(input.value && input.value<minDate)input.value=minDate;
  if(input.value && input.value>maxDate)input.value=maxDate;
 }

 if(fromInput.value && toInput.value &&
    fromInput.value>toInput.value){
  if(changed===fromInput){
   toInput.value=fromInput.value;
  }else{
   fromInput.value=toInput.value;
  }
 }

 renderTrendCards();
}

fromInput.addEventListener('change',()=>{
 updateTrendPeriod(fromInput);
});

toInput.addEventListener('change',()=>{
 updateTrendPeriod(toInput);
});
renderTrendCards();

const modeBar=document.createElement('div');
modeBar.style.cssText='display:flex;flex-wrap:wrap;gap:10px;padding:15px 0;margin-bottom:15px;border-bottom:1px solid #dce2ea';

const sections={cards:[],graph:[],table:[]};
let currentSection='cards';

Array.from(box.children).forEach(el=>{
 if(el===trendPanel){
  sections.cards.push(el);
  return;
 }

 const label=el.textContent.trim();

 if(el.tagName==='H3' && label.startsWith('Аналитика:'))return;

 if(el.tagName==='H3' && label==='Обзор ошибок по этапам'){
  currentSection='cards';
 }

 if(el.tagName==='H4' && label==='Статистика ошибок'){
  currentSection='table';
 }

 if(el.tagName==='H4' && label==='Динамика ошибок по датам'){
  currentSection='graph';
 }

 sections[currentSection].push(el);
});

const modeButtons={};

function setAnalyticsMode(mode){
 Object.keys(sections).forEach(key=>{
  sections[key].forEach(el=>{
   el.hidden=key!==mode;
  });

  modeButtons[key].style.background=key===mode?'#2563eb':'#e8edf4';
  modeButtons[key].style.color=key===mode?'white':'#17243a';
  modeButtons[key].setAttribute('aria-pressed',String(key===mode));
 });
 renderTopErrors(mode);
}

[
 ['cards','Карточки'],
 ['graph','График'],
 ['table','Таблица']
].forEach(([key,label])=>{
 const button=document.createElement('button');
 button.type='button';
 button.textContent=label;
 button.style.cssText='padding:10px 24px;border:0;border-radius:7px;font-size:14px;font-weight:bold;cursor:pointer';
 button.onclick=()=>setAnalyticsMode(key);
 modeButtons[key]=button;
 modeBar.appendChild(button);
});



const kpiPanel=document.createElement('section');
kpiPanel.style.cssText='background:#f5f7fa;border:1px solid #dce2ea;border-radius:12px;padding:18px;margin:15px 0';

const kpiStats=Array.isArray(data.statistics)?data.statistics:[];
const kpiTrend=Array.isArray(data.trend)?data.trend:[];
const kpiStages=new Set(kpiStats.map(r=>r['Этап']).filter(Boolean));
const kpiCategories=new Set(kpiTrend.map(r=>r['Категория']).filter(Boolean));
const kpiDates=[...new Set(kpiTrend.map(r=>String(r['Дата']||'').slice(0,10)).filter(Boolean))].sort();

const kpiItems=[
 ['Записей статистики',kpiStats.length],
 ['Этапов диагностики',kpiStages.size],
 ['Записей тренда',kpiTrend.length],
 ['Листов Excel',data.document?.sheet_count??'Нет данных'],
 ['Категорий тренда',kpiCategories.size],
 ['Дней с данными',kpiDates.length]
];

kpiPanel.innerHTML='<h3 style="margin:0 0 15px">Обзор документа</h3>';

const kpiGrid=document.createElement('div');
kpiGrid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px';

kpiItems.forEach(([label,value])=>{
 const item=document.createElement('div');
 item.style.cssText='background:white;border:1px solid #dce2ea;border-top:3px solid #4776ac;border-radius:8px;padding:15px';
 item.innerHTML='<div style="font-size:30px;font-weight:bold;color:#17243a">'+safeText(typeof value==='number'?value.toLocaleString('ru-RU'):value)+'</div><div style="font-size:12px;color:#64748b;margin-top:8px">'+safeText(label)+'</div>';
 kpiGrid.appendChild(item);
});

kpiPanel.appendChild(kpiGrid);

if(kpiDates.length){
 const period=document.createElement('p');
 period.style.cssText='font-size:13px;color:#64748b;margin-bottom:0';
 period.textContent='Период анализа: '+kpiDates[0]+' — '+kpiDates[kpiDates.length-1];
 kpiPanel.appendChild(period);
}

box.prepend(kpiPanel);

const topPanel=document.createElement('section');
topPanel.style.cssText='background:#f5f7fa;border:1px solid #dce2ea;border-radius:12px;padding:18px;margin:15px 0';

topPanel.innerHTML='<h3 style="margin:0 0 15px">TOP проблемных ошибок</h3>'+
'<div style="display:flex;flex-wrap:wrap;gap:15px;margin-bottom:15px">'+
'<label>Количество: <select id="topLimit"><option value="5">TOP-5</option><option value="10">TOP-10</option><option value="all">Все</option></select></label>'+
'<label>Этап: <select id="topStage"><option value="all">Все этапы</option><option>INI</option><option>EOL</option><option>QUIT</option></select></label>'+
'</div><div id="topResults"></div>';

kpiPanel.after(topPanel);
topPanel.setAttribute('aria-label','TOP проблемных ошибок');
modeBar.setAttribute('role','group');
modeBar.setAttribute('aria-label','Вид TOP проблемных ошибок');
topPanel.firstElementChild.after(modeBar);

const topLimit=topPanel.querySelector('#topLimit');
const topStage=topPanel.querySelector('#topStage');
const topResults=topPanel.querySelector('#topResults');

let topMode='cards';

function renderTopErrors(mode=topMode){
 topMode=mode;
 const rows=kpiStats.filter(r=>{
  const n=r['Уникальные ошибки'];
  return n!==null && n!==undefined && String(n).trim()!=='' && Number.isFinite(Number(n)) && Number(n)>=0 && (topStage.value==='all'||r['Этап']===topStage.value);
 }).sort((a,b)=>Number(b['Уникальные ошибки'])-Number(a['Уникальные ошибки']));

 const selected=topLimit.value==='all'?rows:rows.slice(0,Number(topLimit.value));
 const max=selected.reduce((m,r)=>Math.max(m,Number(r['Уникальные ошибки'])),1);

 topResults.innerHTML='';
 topResults.dataset.view=mode;

 if(!selected.length){
  topResults.textContent='Нет данных для выбранного этапа.';
  return;
 }

 if(mode==='table'){
  topResults.style.overflowX='auto';
  const columns=['Модель','Этап','PTB text','DTC code','Уникальные ошибки'];
  const labels=['Модель','Этап','Блок (PTB)','Код DTC','Уникальные ошибки'];
  topResults.innerHTML='<table border="1" cellpadding="6"><thead><tr><th scope="col">№</th>'+
   labels.map(label=>'<th scope="col">'+label+'</th>').join('')+
   '</tr></thead><tbody>'+selected.map((r,i)=>'<tr><td>'+(i+1)+'</td>'+
   columns.map(key=>'<td>'+safeText(r[key]??'—')+'</td>').join('')+'</tr>').join('')+
   '</tbody></table>';
  return;
 }

 topResults.style.overflowX='';
 if(mode==='graph'){
  const chart=document.createElement('ol');
  chart.setAttribute('aria-label','Уникальные ошибки по убыванию');
  chart.style.cssText='margin:0;padding:0 0 0 24px';
  selected.forEach(r=>{
   const count=Number(r['Уникальные ошибки']);
   const row=document.createElement('li');
   row.style.cssText='padding:8px 0;overflow-wrap:anywhere';
   const label=[r['Модель'],r['Этап'],r['PTB text'],r['DTC code']].filter(Boolean).join(' · ');
   row.innerHTML='<b>'+safeText(label)+'</b> · '+count+
    '<div aria-hidden="true" style="height:12px;background:#e8edf4;border-radius:4px;margin-top:4px">'+
    '<div style="width:'+(count/max*100)+'%;height:100%;background:#4776ac;border-radius:4px"></div></div>';
   chart.appendChild(row);
  });
  topResults.appendChild(chart);
  return;
 }

 selected.forEach((r,i)=>{
  const count=Number(r['Уникальные ошибки']);
  const percent=count/max*100;

  const item=document.createElement('div');
  item.style.cssText='background:white;border:1px solid #dce2ea;border-radius:8px;padding:12px;margin-bottom:8px';

  item.innerHTML='<div style="display:flex;align-items:center;gap:12px">'+
  '<span style="color:#64748b;font-weight:bold">'+(i+1)+'.</span>'+
  '<b style="color:#4776ac">'+safeText(r['PTB text'])+'</b>'+
  '<span style="font-size:12px;color:#64748b">'+safeText([r['Модель'],r['Этап']].filter(Boolean).join(' · '))+'</span>'+
  '<b style="margin-left:auto;font-size:24px">'+count+'</b></div>'+
  '<div style="height:8px;background:#e8edf4;border-radius:5px;margin:10px 0">'+
  '<div style="height:8px;background:#4776ac;border-radius:5px;width:'+percent+'%"></div></div>'+
  '<div style="font-size:12px;overflow-wrap:anywhere">DTC: '+safeText(r['DTC code'])+'</div>'+
  (['VIN и повторы','Описание ошибки','Решение'].some(key=>r[key])?'<details style="margin-top:8px;font-size:12px;overflow-wrap:anywhere">'+
  '<summary style="cursor:pointer;color:#2563eb">Подробнее</summary>'+
  '<p><b>VIN и повторы:</b> '+safeText(r['VIN и повторы']??'Нет данных')+'</p>'+
  '<p><b>Описание ошибки:</b> '+safeText(r['Описание ошибки']||'Нет данных')+'</p>'+
  '<p><b>Решение:</b> '+safeText(r['Решение']||'Нет данных')+'</p>'+
  '</details>':'');

  topResults.appendChild(item);
 });
}

topLimit.addEventListener('change',()=>renderTopErrors());
topStage.addEventListener('change',()=>renderTopErrors());
setAnalyticsMode('cards');




const stageFilter=document.getElementById('stageFilter');
if(stageFilter){
 stageFilter.addEventListener('change',function(){
  box.querySelectorAll('tr[data-stage]').forEach(row=>{
   row.style.display=(this.value==='Все'||row.dataset.stage===this.value)?'':'none';
  });
 });
}

  box.scrollIntoView({behavior:'smooth',block:'start'});
 }catch(error){
  box.textContent='Ошибка загрузки аналитики: '+error.message;
 }
}

async function loadComparisonDocuments(){
 const oldSelect=document.getElementById('compareOld');
 const newSelect=document.getElementById('compareNew');
 const status=document.getElementById('compareStatus');

 try{
  const response={ok:true,json:async()=>WorkspaceEngine.listDocuments()};
  if(!response.ok)throw new Error('Не удалось получить документы');

  const docs=await response.json();

  const oldValue=oldSelect.value;
  const newValue=newSelect.value;

  oldSelect.innerHTML='';
  newSelect.innerHTML='';

  oldSelect.add(new Option('Выберите предыдущий отчёт',''));
  newSelect.add(new Option('Выберите текущий отчёт',''));

  docs.forEach(doc=>{
   const date=new Date(doc.uploaded_at).toLocaleString('ru-RU');
   const label=doc.original_name+' | '+date+' | '+doc.id.slice(0,8);

   oldSelect.add(new Option(label,doc.id));
   newSelect.add(new Option(label,doc.id));
  });

  if(docs.some(d=>d.id===oldValue))oldSelect.value=oldValue;
  if(docs.some(d=>d.id===newValue))newSelect.value=newValue;

  status.textContent=docs.length>=2
   ? 'Доступно документов: '+docs.length+'. Выберите два отчёта.'
   : 'Для сравнения необходимо загрузить минимум два документа.';

 }catch(error){
  status.textContent='Ошибка: '+error.message;
 }
}

loadComparisonDocuments();

document.getElementById('compareOld').addEventListener('focus',loadComparisonDocuments);
document.getElementById('compareNew').addEventListener('focus',loadComparisonDocuments);


let comparisonData=null;

function comparisonEscape(value){
 return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

async function compareDocuments(){
 const oldId=document.getElementById('compareOld').value;
 const newId=document.getElementById('compareNew').value;
 const status=document.getElementById('compareStatus');
 const results=document.getElementById('compareResults');
 const button=document.getElementById('compareButton');

 comparisonData=null;
 results.innerHTML='';

 if(!oldId||!newId){
  status.textContent='Выберите два документа.';
  return;
 }

 if(oldId===newId){
  status.textContent='Выберите два разных документа.';
  return;
 }

 button.disabled=true;
 status.textContent='Выполняется сравнение...';

 try{
  const documents=await Promise.all([oldId,newId].map(async id=>{
   const response={ok:true,json:async()=>await WorkspaceComparison.getComparisonData(id)};
   if(!response.ok)throw new Error('Ошибка получения данных документа');
   return response.json();
  }));

  comparisonData=documents;
  renderComparison();

 }catch(error){
  status.textContent='Ошибка: '+error.message;
 }finally{
  button.disabled=false;
 }
}

function renderComparison(){
 if(!comparisonData)return;

 const [previous,current]=comparisonData;
 const model=document.getElementById('compareModel').value;
 const stage=document.getElementById('compareStage').value;
 const mode=document.getElementById('compareMode').value;
 const results=document.getElementById('compareResults');
 const status=document.getElementById('compareStatus');

 results.innerHTML='';

 const filter=r=>(model==='all'||r.model===model)&&(stage==='all'||r.stage===stage);

 function makeMap(rows){
  const map=new Map();

  rows.filter(filter).forEach(r=>{
   const dtc=mode==='top_errors'?String(r.dtc||'').split(';').map(v=>v.trim().toUpperCase()).filter(Boolean).sort().join('; '):'';
   const key=JSON.stringify([r.model,r.stage,r.block,dtc]);

   if(map.has(key))throw new Error('Обнаружены повторяющиеся ключи статистики');

   map.set(key,{...r,dtc:dtc});
  });

  return map;
 }

 try{
  const oldMap=makeMap(previous[mode]||[]);
  const newMap=makeMap(current[mode]||[]);
  const keys=new Set([...oldMap.keys(),...newMap.keys()]);

  const summary={up:0,down:0,same:0,added:0,missing:0};
  const rows=[];

  keys.forEach(key=>{
   const a=oldMap.get(key);
   const b=newMap.get(key);
   const r=b||a;

   const before=a?Number(a.errors):null;
   const after=b?Number(b.errors):null;
   const delta=before!==null&&after!==null?after-before:null;
   const percent=delta!==null&&before>0?delta/before*100:null;

   let state,color;

   if(!a){
    state='Появилась в отчёте';
    color='#d97706';
    summary.added++;
   }else if(!b){
    state='Нет в новом отчёте';
    color='#64748b';
    summary.missing++;
   }else if(delta>0){
    state='Рост';
    color='#dc2626';
    summary.up++;
   }else if(delta<0){
    state='Снижение';
    color='#16a34a';
    summary.down++;
   }else{
    state='Без изменений';
    color='#64748b';
    summary.same++;
   }

   rows.push({...r,before,after,delta,percent,state,color});
  });

  rows.sort((a,b)=>Math.abs(b.delta??0)-Math.abs(a.delta??0));

  let html='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:20px">';

  [
   ['Рост',summary.up,'#dc2626'],
   ['Снижение',summary.down,'#16a34a'],
   ['Без изменений',summary.same,'#64748b'],
   ['Появились',summary.added,'#d97706'],
   ['Отсутствуют',summary.missing,'#64748b']
  ].forEach(([label,value,color])=>{
   html+='<div style="border:1px solid #dce2ea;border-top:3px solid '+color+';border-radius:8px;padding:15px;background:#f8fafc">'+
   '<div style="font-size:30px;font-weight:bold;color:'+color+'">'+value+'</div>'+
   '<div style="font-size:13px">'+label+'</div></div>';
  });

  html+='</div>';

  const warnings=[...(previous.warnings||[]),...(current.warnings||[])];

  if(warnings.length){
   html+='<p style="color:#d97706">'+comparisonEscape(warnings.join('; '))+'</p>';
  }

  html+='<p style="font-size:12px;color:#64748b">Сравниваются значения из отчётов. Отсутствие записи не означает устранение ошибки. Различия периодов и объёмов производства могут влиять на результаты.</p>';

  if(mode==='top_errors'){
   html+='<p style="font-size:12px;color:#d97706">В режиме TOP DTC сравниваются только записи рейтинга исходных отчётов.</p>';
  }

  html+='<table style="width:100%;border-collapse:collapse;font-size:13px" border="1" cellpadding="8">'+
  '<tr style="background:#e8edf4"><th>Модель</th><th>Этап</th><th>Блок</th>'+
  (mode==='top_errors'?'<th>DTC</th>':'')+
  '<th>Было</th><th>Стало</th><th>Разница</th><th>Изменение %</th><th>Статус</th></tr>';

  rows.forEach(r=>{
   html+='<tr><td>'+comparisonEscape(WorkspaceModelLabel(r.model))+'</td>'+
   '<td>'+comparisonEscape(r.stage)+'</td>'+
   '<td><b>'+comparisonEscape(r.block)+'</b></td>'+
   (mode==='top_errors'?'<td>'+comparisonEscape(r.dtc)+'</td>':'')+
   '<td>'+(r.before??'—')+'</td>'+
   '<td>'+(r.after??'—')+'</td>'+
   '<td style="color:'+r.color+'">'+(r.delta===null?'—':r.delta>0?'+'+r.delta:r.delta)+'</td>'+
   '<td style="color:'+r.color+'">'+(r.percent===null?'—':(r.percent>0?'+':'')+r.percent.toFixed(1)+'%')+'</td>'+
   '<td style="color:'+r.color+'">'+r.state+'</td></tr>';
  });

  html+='</table>';

  results.innerHTML=html;
  status.textContent='Сравнение выполнено. Записей: '+rows.length;

 }catch(error){
  status.textContent='Ошибка сравнения: '+error.message;
 }
}

document.getElementById('compareButton').disabled=false;
document.getElementById('compareButton').addEventListener('click',compareDocuments);

['compareModel','compareStage','compareMode'].forEach(id=>{
 document.getElementById(id).addEventListener('change',renderComparison);
});

['compareOld','compareNew'].forEach(id=>{
 document.getElementById(id).addEventListener('change',()=>{
  comparisonData=null;
  document.getElementById('compareResults').innerHTML='';
  document.getElementById('compareStatus').textContent='Нажмите «Сравнить документы».';
 });
});


async function wpReportDocuments(){
    const select=document.getElementById('reportDocument');
    const previous=select.value;
    const response={ok:true,json:async()=>WorkspaceEngine.listDocuments()};
    if(!response.ok) throw new Error('Document list unavailable');
    const items=await response.json();

    select.replaceChildren();

    for(const item of items){
        const option=document.createElement('option');
        option.value=item.id;
        option.textContent=item.original_name+' | '+new Date(item.uploaded_at).toLocaleString('ru-RU')+' | '+item.id.slice(0,8);
        select.appendChild(option);
    }

    if(items.some(item=>item.id===previous)){
        select.value=previous;
    }

    document.getElementById('reportCreateButton').disabled=!items.length;
}

async function wpReportHistory(){
    const response={ok:true,json:async()=>WorkspaceEngine.listExports()};
    if(!response.ok) throw new Error('Export history unavailable');

    const items=await response.json();
    const box=document.getElementById('reportHistory');
    box.replaceChildren();

    if(!items.length){
        box.textContent='No reports yet.';
        return;
    }

    for(const item of items){
        const row=document.createElement('div');
        row.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:16px;margin:8px 0;border:1px solid #dce4ef;border-radius:10px';

        const info=document.createElement('div');
        info.style.cssText='flex:1;min-width:0;overflow-wrap:anywhere';

        const name=document.createElement('strong');
        name.textContent=item.original_name||item.report_type;

        const meta=document.createElement('p');
        meta.style.cssText='font-size:12px;color:#69758a;margin:8px 0';
        meta.textContent=(item.file_format||'').toUpperCase()+' | '+(item.file_size||0).toLocaleString('ru-RU')+' bytes | '+new Date(item.created_at).toLocaleString('ru-RU');

        const status=document.createElement('span');
        status.textContent=item.status;
        status.style.color=item.status==='completed'?'#16a34a':item.status==='failed'?'#dc2626':'#69758a';

        info.append(name,meta,status);
        row.appendChild(info);

        if(item.status==='completed'){
            const link=document.createElement('a');
            link.href=WorkspaceEngine.getExportUrl(item.id);
            link.download=item.original_name;
            link.textContent='\u0421\u043a\u0430\u0447\u0430\u0442\u044c';
            link.style.cssText='background:#2563eb;color:white;padding:10px 16px;border-radius:8px;text-decoration:none';
            row.appendChild(link);
        }

        box.appendChild(row);
    }
}

async function wpRefreshReports(){
    const status=document.getElementById('reportStatus');
    try{
        await wpReportDocuments();
        await wpReportHistory();
        status.textContent='';
    }catch(error){
        status.textContent=error.message;
    }
}

async function wpCreateReport(){
    const id=document.getElementById('reportDocument').value;
    if(!id)return;

    const button=document.getElementById('reportCreateButton');
    const status=document.getElementById('reportStatus');

    button.disabled=true;
    status.textContent='Creating report...';

    try{
        const response={ok:true,json:async()=>await WorkspaceEngine.createOriginalExport(id)};
        const result=await response.json();

        if(!response.ok)throw new Error(result.detail||'Export failed');

        await wpReportHistory();
        status.textContent='Excel report created successfully.';
        status.style.color='#16a34a';
    }catch(error){
        status.textContent=error.message;
        status.style.color='#dc2626';
    }finally{
        button.disabled=false;
    }
}

wpRefreshReports();


document.getElementById('uploadButton')
    .addEventListener('click', uploadFile);

document.getElementById('reportCreateButton')
    .addEventListener('click', wpCreateReport);

document.getElementById('reportRefreshButton')
    .addEventListener('click', wpRefreshReports);


function WorkspaceModelLabel(value) {
    const key = String(value).toUpperCase();
    if (key === "CS145") return "UMO 8";
    if (key === "CS133") return "UMO5";
    return String(value);
}

