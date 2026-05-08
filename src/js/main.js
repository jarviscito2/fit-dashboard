import { healthData, healthColors } from "../data/healthData.js";

const chartSize = { width: 900, height: 280, margin: { top: 20, right: 52, bottom: 36, left: 48 } };
const parse = d3.timeParse("%Y-%m-%d");
const raw = healthData.map((d) => ({ ...d, dateObj: parse(d.date) })).sort((a,b)=>a.dateObj-b.dateObj);

function monthKey(d){ return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`; }
function yearKey(d){ return `${d.getFullYear()}`; }

function averageRows(rows){
  const keys = ["weightKg","bodyFatPct","visceralFat","waterPct","bmi","muscleKg","proteinPct","boneKg","bmrKcal","bodyScore","fatMassKg"];
  const out = {};
  keys.forEach((k)=> out[k]=d3.mean(rows, r=>r[k]));
  return out;
}

function aggregateMonthlyWithInterpolation(rows){
  const grouped = d3.group(rows, (d)=>monthKey(d.dateObj));
  const monthly = Array.from(grouped, ([key,val])=>({ key, dateObj:new Date(`${key}-01T00:00:00`), ...averageRows(val), source:true }))
    .sort((a,b)=>a.dateObj-b.dateObj);
  const output=[];
  for(let i=0;i<monthly.length-1;i++){
    const cur=monthly[i], next=monthly[i+1]; output.push(cur);
    const months = d3.timeMonth.count(cur.dateObj, next.dateObj);
    if(months>1){
      for(let step=1;step<months;step++){
        const frac=step/months; const d=d3.timeMonth.offset(cur.dateObj, step);
        const row={ key:monthKey(d), dateObj:d, source:false };
        for (const k of ["weightKg","bodyFatPct","visceralFat","waterPct","bmi","muscleKg","proteinPct","boneKg","bmrKcal","bodyScore","fatMassKg"]) {
          row[k]=cur[k]+(next[k]-cur[k])*frac;
        }
        output.push(row);
      }
    }
  }
  output.push(monthly[monthly.length-1]);
  return output;
}

function aggregateYearly(rows){
  const grouped=d3.group(rows,d=>yearKey(d.dateObj));
  return Array.from(grouped, ([key,val])=>({ key, dateObj:new Date(`${key}-01-01T00:00:00`), ...averageRows(val) })).sort((a,b)=>a.dateObj-b.dateObj);
}

function createSvg(selector){
  const {width,height,margin}=chartSize;
  d3.select(selector).selectAll("*").remove();
  const svg=d3.select(selector).append("svg").attr("viewBox",`0 0 ${width} ${height}`);
  const g=svg.append("g").attr("transform",`translate(${margin.left},${margin.top})`);
  return {svg,g,innerWidth:width-margin.left-margin.right,innerHeight:height-margin.top-margin.bottom};
}

function indicator(id, data, key){
  if(data.length<2) return;
  const diff=data[data.length-1][key]-data[data.length-2][key];
  const el=document.getElementById(id);
  if(!el) return;
  if(diff>0.0001){el.className='indicator up';el.textContent='↑ sube';}
  else if(diff<-0.0001){el.className='indicator down';el.textContent='↓ baja';}
  else {el.className='indicator flat';el.textContent='→ igual';}
}

function renderLine(selector,data,key,color){
  const {g,innerWidth,innerHeight}=createSvg(selector);
  const x=d3.scaleTime().domain(d3.extent(data,d=>d.dateObj)).range([0,innerWidth]);
  const y=d3.scaleLinear().domain(d3.extent(data,d=>d[key])).nice().range([innerHeight,0]);
  const line=d3.line().x(d=>x(d.dateObj)).y(d=>y(d[key]));
  g.append('path').datum(data).attr('fill','none').attr('stroke',color).attr('stroke-width',2.2).attr('d',line);
  g.append('g').attr('class','axis').attr('transform',`translate(0,${innerHeight})`).call(d3.axisBottom(x).ticks(6));
  g.append('g').attr('class','axis').call(d3.axisLeft(y));
}

function renderBar(selector,data,key,color){
  const {g,innerWidth,innerHeight}=createSvg(selector);
  const x=d3.scaleBand().domain(data.map(d=>d.key)).range([0,innerWidth]).padding(0.18);
  const y=d3.scaleLinear().domain([d3.min(data,d=>d[key])*0.98,d3.max(data,d=>d[key])*1.02]).nice().range([innerHeight,0]);
  g.selectAll('rect').data(data).enter().append('rect').attr('x',d=>x(d.key)).attr('y',d=>y(d[key])).attr('width',x.bandwidth()).attr('height',d=>innerHeight-y(d[key])).attr('fill',color);
  g.append('g').attr('class','axis').attr('transform',`translate(0,${innerHeight})`).call(d3.axisBottom(x).tickValues(x.domain().filter((_,i)=>i%Math.ceil(data.length/8)===0)));
  g.append('g').attr('class','axis').call(d3.axisLeft(y));
}

function renderTrend(data){
  const series=[{key:'muscleKg',color:healthColors.muscle,name:'Músculo'},{key:'boneKg',color:healthColors.bone,name:'Hueso'},{key:'visceralFat',color:healthColors.visceralFat,name:'Grasa visceral'},{key:'bodyFatPct',color:healthColors.bodyFat,name:'Grasa corporal'}];
  const normalized=series.map(s=>{const vals=data.map(d=>d[s.key]);const min=d3.min(vals),max=d3.max(vals);return {...s,data:data.map(d=>({dateObj:d.dateObj,value:(d[s.key]-min)/((max-min)||1)}))};});
  const {g,innerWidth,innerHeight}=createSvg('#chart-trend-index');
  const x=d3.scaleTime().domain(d3.extent(data,d=>d.dateObj)).range([0,innerWidth]);
  const y=d3.scaleLinear().domain([0,1]).range([innerHeight,0]);
  const line=d3.line().x(d=>x(d.dateObj)).y(d=>y(d.value));
  normalized.forEach(s=>g.append('path').datum(s.data).attr('fill','none').attr('stroke',s.color).attr('stroke-width',2.2).attr('d',line));
}

function renderFatVsVisceral(data){
  const {g,innerWidth,innerHeight}=createSvg('#chart-fat-vs-visceral');
  const x=d3.scaleTime().domain(d3.extent(data,d=>d.dateObj)).range([0,innerWidth]);
  const yl=d3.scaleLinear().domain(d3.extent(data,d=>d.bodyFatPct)).nice().range([innerHeight,0]);
  const yr=d3.scaleLinear().domain(d3.extent(data,d=>d.visceralFat)).nice().range([innerHeight,0]);
  g.append('path').datum(data).attr('fill','none').attr('stroke',healthColors.bodyFat).attr('stroke-width',2.2).attr('d',d3.line().x(d=>x(d.dateObj)).y(d=>yl(d.bodyFatPct)));
  g.append('path').datum(data).attr('fill','none').attr('stroke',healthColors.visceralFat).attr('stroke-width',2.2).attr('d',d3.line().x(d=>x(d.dateObj)).y(d=>yr(d.visceralFat)));
  g.append('g').attr('class','axis').attr('transform',`translate(0,${innerHeight})`).call(d3.axisBottom(x).ticks(6));
  g.append('g').attr('class','axis').call(d3.axisLeft(yl));
  g.append('g').attr('class','axis').attr('transform',`translate(${innerWidth},0)`).call(d3.axisRight(yr));
}

function renderProteinVsMuscle(data){
  const {g,innerWidth,innerHeight}=createSvg('#chart-protein-muscle');
  const x=d3.scaleTime().domain(d3.extent(data,d=>d.dateObj)).range([0,innerWidth]);
  const yl=d3.scaleLinear().domain(d3.extent(data,d=>d.proteinPct)).nice().range([innerHeight,0]);
  const yr=d3.scaleLinear().domain(d3.extent(data,d=>d.muscleKg)).nice().range([innerHeight,0]);
  g.append('path').datum(data).attr('fill','none').attr('stroke','#7e57c2').attr('stroke-width',2.2).attr('d',d3.line().x(d=>x(d.dateObj)).y(d=>yl(d.proteinPct)));
  g.append('path').datum(data).attr('fill','none').attr('stroke',healthColors.muscle).attr('stroke-width',2.2).attr('d',d3.line().x(d=>x(d.dateObj)).y(d=>yr(d.muscleKg)));
  g.append('g').attr('class','axis').attr('transform',`translate(0,${innerHeight})`).call(d3.axisBottom(x).ticks(6));
  g.append('g').attr('class','axis').call(d3.axisLeft(yl));
  g.append('g').attr('class','axis').attr('transform',`translate(${innerWidth},0)`).call(d3.axisRight(yr));
}

function renderAll(period){
  const data = period === 'yearly' ? aggregateYearly(raw) : aggregateMonthlyWithInterpolation(raw);
  renderLine('#chart-muscle', data, 'muscleKg', healthColors.muscle);
  renderBar('#chart-bone', data, 'boneKg', healthColors.bone);
  renderBar('#chart-bodyfat', data, 'bodyFatPct', healthColors.bodyFat);
  renderFatVsVisceral(data);
  renderTrend(data);
  renderProteinVsMuscle(data);
  indicator('ind-muscle',data,'muscleKg');
  indicator('ind-bone',data,'boneKg');
  indicator('ind-bodyfat',data,'bodyFatPct');
  indicator('ind-fatvis',data,'visceralFat');
  indicator('ind-protein-muscle',data,'muscleKg');
}

document.getElementById('period-selector').addEventListener('change',(e)=>renderAll(e.target.value));
renderAll('monthly');
