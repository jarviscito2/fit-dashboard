import { healthData, healthColors } from "../data/healthData.js";
const chartSize = { width: 900, height: 280, margin: { top: 20, right: 52, bottom: 36, left: 48 } };
const parse = d3.timeParse("%Y-%m-%d");
const raw = healthData.map((d) => ({ ...d, dateObj: parse(d.date), source: true })).sort((a, b) => a.dateObj - b.dateObj);
const metricKeys = ["weightKg","bodyFatPct","visceralFat","waterPct","bmi","muscleKg","proteinPct","boneKg","bmrKcal","bodyScore","fatMassKg"];
const formatMonth = d3.timeFormat("%b %Y");

const state = { period: "monthly", window: "all" };

const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
const yearKey = (d) => `${d.getFullYear()}`;

function averageRows(rows){ const out={}; metricKeys.forEach((k)=> out[k]=d3.mean(rows,r=>r[k])); return out; }

function aggregateMonthlyWithInterpolation(rows){
  const grouped = d3.group(rows, (d) => monthKey(d.dateObj));
  const monthly = Array.from(grouped, ([key, val]) => ({ key, dateObj: new Date(`${key}-01T00:00:00`), ...averageRows(val), source: true }))
    .sort((a,b)=>a.dateObj-b.dateObj);
  const output = [];
  for (let i = 0; i < monthly.length - 1; i++) {
    const cur = monthly[i], next = monthly[i + 1]; output.push(cur);
    const months = d3.timeMonth.count(cur.dateObj, next.dateObj);
    if (months > 1) for (let step = 1; step < months; step++) {
      const frac = step / months, d = d3.timeMonth.offset(cur.dateObj, step);
      const row = { key: monthKey(d), dateObj: d, source: false };
      metricKeys.forEach((k)=> row[k]=cur[k]+(next[k]-cur[k])*frac);
      output.push(row);
    }
  }
  output.push(monthly.at(-1));
  return output;
}

function aggregateYearly(rows){
  const grouped=d3.group(rows,d=>yearKey(d.dateObj));
  return Array.from(grouped, ([key,val])=>({ key, dateObj:new Date(`${key}-01-01T00:00:00`), ...averageRows(val), source:true })).sort((a,b)=>a.dateObj-b.dateObj);
}

function applyWindow(data){
  if (state.window === "all") return data;
  const n = Number(state.window);
  return data.slice(-n);
}

function formatTicks(period){ return period === "monthly" ? (d)=>formatMonth(d) : d3.timeFormat("%Y"); }
function createSvg(selector){ d3.select(selector).selectAll("*").remove(); const {width,height,margin}=chartSize; const svg=d3.select(selector).append("svg").attr("viewBox",`0 0 ${width} ${height}`); const g=svg.append("g").attr("transform",`translate(${margin.left},${margin.top})`); return {svg,g,innerWidth:width-margin.left-margin.right,innerHeight:height-margin.top-margin.bottom}; }

function updateIndicator(id, fullData, key){
  const el=document.getElementById(id); if(!el || fullData.length<2) return;
  const prev=fullData.at(-2)[key], curr=fullData.at(-1)[key];
  const pct = prev === 0 ? 0 : ((curr-prev)/prev)*100;
  if(pct>0.0001){el.className='indicator up';el.textContent=`↑ +${pct.toFixed(2)}%`;}
  else if(pct<-0.0001){el.className='indicator down';el.textContent=`↓ ${pct.toFixed(2)}%`;}
  else {el.className='indicator flat';el.textContent='→ 0.00%';}
}

function addLegend(selector, items){
  const host=d3.select(selector); host.selectAll('.legend').remove();
  const legend=host.insert('div',':first-child').attr('class','legend');
  items.forEach((it)=>{const row=legend.append('div').attr('class','legend-item');row.append('span').attr('class','legend-swatch').style('background',it.color);row.append('span').text(it.name);});
}

function drawRealPoints(g,data,x,y,key,color){
  g.selectAll(`.pt-${key}`).data(data.filter(d=>d.source)).enter().append('circle').attr('class','real-point').attr('r',3).attr('cx',d=>x(d.dateObj)).attr('cy',d=>y(d[key])).attr('fill',color);
}

function renderLine(selector,data,key,color){
  const {g,innerWidth,innerHeight}=createSvg(selector); const x=d3.scaleTime().domain(d3.extent(data,d=>d.dateObj)).range([0,innerWidth]); const y=d3.scaleLinear().domain(d3.extent(data,d=>d[key])).nice().range([innerHeight,0]);
  g.append('path').datum(data).attr('fill','none').attr('stroke',color).attr('stroke-width',2.2).attr('d',d3.line().x(d=>x(d.dateObj)).y(d=>y(d[key])));
  drawRealPoints(g,data,x,y,key,color);
  g.append('g').attr('class','axis').attr('transform',`translate(0,${innerHeight})`).call(d3.axisBottom(x).ticks(6).tickFormat(formatTicks(state.period)));
  g.append('g').attr('class','axis').call(d3.axisLeft(y));
}

function renderBar(selector,data,key,color){
  const {g,innerWidth,innerHeight}=createSvg(selector); const x=d3.scaleBand().domain(data.map(d=>d.key)).range([0,innerWidth]).padding(0.18); const y=d3.scaleLinear().domain([d3.min(data,d=>d[key])*0.98,d3.max(data,d=>d[key])*1.02]).nice().range([innerHeight,0]);
  g.selectAll('rect').data(data).enter().append('rect').attr('x',d=>x(d.key)).attr('y',d=>y(d[key])).attr('width',x.bandwidth()).attr('height',d=>innerHeight-y(d[key])).attr('fill',color);
  g.append('g').attr('class','axis').attr('transform',`translate(0,${innerHeight})`).call(d3.axisBottom(x).tickValues(x.domain().filter((_,i)=>i%Math.ceil(data.length/8)===0)));
  g.append('g').attr('class','axis').call(d3.axisLeft(y));
}

function renderDual(selector,data,leftKey,leftColor,rightKey,rightColor){
  const {g,innerWidth,innerHeight}=createSvg(selector); const x=d3.scaleTime().domain(d3.extent(data,d=>d.dateObj)).range([0,innerWidth]); const yl=d3.scaleLinear().domain(d3.extent(data,d=>d[leftKey])).nice().range([innerHeight,0]); const yr=d3.scaleLinear().domain(d3.extent(data,d=>d[rightKey])).nice().range([innerHeight,0]);
  g.append('path').datum(data).attr('fill','none').attr('stroke',leftColor).attr('stroke-width',2.2).attr('d',d3.line().x(d=>x(d.dateObj)).y(d=>yl(d[leftKey])));
  g.append('path').datum(data).attr('fill','none').attr('stroke',rightColor).attr('stroke-width',2.2).attr('d',d3.line().x(d=>x(d.dateObj)).y(d=>yr(d[rightKey])));
  drawRealPoints(g,data,x,yl,leftKey,leftColor); drawRealPoints(g,data,x,yr,rightKey,rightColor);
  g.append('g').attr('class','axis').attr('transform',`translate(0,${innerHeight})`).call(d3.axisBottom(x).ticks(6).tickFormat(formatTicks(state.period)));
  g.append('g').attr('class','axis').call(d3.axisLeft(yl)); g.append('g').attr('class','axis').attr('transform',`translate(${innerWidth},0)`).call(d3.axisRight(yr));
}

function renderTrend(data){
  const series=[{key:'muscleKg',color:healthColors.muscle,name:'Músculo'},{key:'boneKg',color:healthColors.bone,name:'Hueso'},{key:'visceralFat',color:healthColors.visceralFat,name:'Grasa visceral'},{key:'bodyFatPct',color:healthColors.bodyFat,name:'Grasa corporal'}];
  addLegend('#chart-trend-index',series);
  const normalized=series.map(s=>{const vals=data.map(d=>d[s.key]);const min=d3.min(vals),max=d3.max(vals);return {...s,data:data.map(d=>({dateObj:d.dateObj,value:(d[s.key]-min)/((max-min)||1),source:d.source}))};});
  const {g,innerWidth,innerHeight}=createSvg('#chart-trend-index'); const x=d3.scaleTime().domain(d3.extent(data,d=>d.dateObj)).range([0,innerWidth]); const y=d3.scaleLinear().domain([0,1]).range([innerHeight,0]);
  normalized.forEach(s=>{g.append('path').datum(s.data).attr('fill','none').attr('stroke',s.color).attr('stroke-width',2.2).attr('d',d3.line().x(d=>x(d.dateObj)).y(d=>y(d.value))); g.selectAll(`.pt-${s.key}`).data(s.data.filter(d=>d.source)).enter().append('circle').attr('class','real-point').attr('r',2.5).attr('cx',d=>x(d.dateObj)).attr('cy',d=>y(d.value)).attr('fill',s.color);});
}

function renderAll(){
  const full = state.period === 'yearly' ? aggregateYearly(raw) : aggregateMonthlyWithInterpolation(raw);
  const data = applyWindow(full);
  renderLine('#chart-muscle', data, 'muscleKg', healthColors.muscle);
  renderBar('#chart-bone', data, 'boneKg', healthColors.bone);
  renderBar('#chart-bodyfat', data, 'bodyFatPct', healthColors.bodyFat);
  addLegend('#chart-fat-vs-visceral',[{name:'Grasa corporal',color:healthColors.bodyFat},{name:'Grasa visceral',color:healthColors.visceralFat}]);
  renderDual('#chart-fat-vs-visceral',data,'bodyFatPct',healthColors.bodyFat,'visceralFat',healthColors.visceralFat);
  renderTrend(data);
  addLegend('#chart-protein-muscle',[{name:'Proteína',color:'#7e57c2'},{name:'Músculo',color:healthColors.muscle}]);
  renderDual('#chart-protein-muscle',data,'proteinPct','#7e57c2','muscleKg',healthColors.muscle);
  updateIndicator('ind-muscle',full,'muscleKg'); updateIndicator('ind-bone',full,'boneKg'); updateIndicator('ind-bodyfat',full,'bodyFatPct'); updateIndicator('ind-fatvis',full,'visceralFat'); updateIndicator('ind-protein-muscle',full,'muscleKg');
}

document.getElementById('period-selector').addEventListener('change',(e)=>{state.period=e.target.value; renderAll();});
document.getElementById('window-selector').addEventListener('change',(e)=>{state.window=e.target.value; renderAll();});
renderAll();
