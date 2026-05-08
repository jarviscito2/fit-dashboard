import * as d3 from "d3";
import { healthData, healthColors } from "../data/healthData.js";

const chartSize = { width: 560, height: 260, margin: { top: 20, right: 52, bottom: 36, left: 48 } };

const parsedData = healthData.map((row) => ({
  ...row,
  dateObj: d3.timeParse("%Y-%m-%d")(row.date)
}));

/** @param {string} selector @param {string} key @param {string} color */
function renderBarChart(selector, key, color) {
  const svg = createSvg(selector);
  const { innerWidth, innerHeight, g } = svg;
  const x = d3.scaleBand().domain(parsedData.map((d) => d.date)).range([0, innerWidth]).padding(0.18);
  const y = d3.scaleLinear().domain([d3.min(parsedData, (d) => d[key]) * 0.98, d3.max(parsedData, (d) => d[key]) * 1.02]).nice().range([innerHeight, 0]);

  g.selectAll("rect").data(parsedData).enter().append("rect")
    .attr("x", (d) => x(d.date))
    .attr("y", (d) => y(d[key]))
    .attr("width", x.bandwidth())
    .attr("height", (d) => innerHeight - y(d[key]))
    .attr("fill", color);

  g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).tickValues(x.domain().filter((_, i) => i % 3 === 0)).tickFormat((d) => d.slice(2)));
  g.append("g").attr("class", "axis").call(d3.axisLeft(y));
}

function renderTrendWithoutAxes() {
  const series = [
    { key: "muscleKg", color: healthColors.muscle, name: "Músculo" },
    { key: "boneKg", color: healthColors.bone, name: "Hueso" },
    { key: "visceralFat", color: healthColors.visceralFat, name: "Grasa visceral" },
    { key: "bodyFatPct", color: healthColors.bodyFat, name: "Grasa corporal" }
  ];

  const normalized = series.map((serie) => {
    const values = parsedData.map((d) => d[serie.key]);
    const min = d3.min(values);
    const max = d3.max(values);
    return {
      ...serie,
      data: parsedData.map((d) => ({ dateObj: d.dateObj, value: (d[serie.key] - min) / ((max - min) || 1) }))
    };
  });

  const svg = createSvg("#chart-trend-index");
  const { innerWidth, innerHeight, g } = svg;
  const x = d3.scaleTime().domain(d3.extent(parsedData, (d) => d.dateObj)).range([0, innerWidth]);
  const y = d3.scaleLinear().domain([0, 1]).range([innerHeight, 0]);
  const line = d3.line().x((d) => x(d.dateObj)).y((d) => y(d.value));

  normalized.forEach((serie) => {
    g.append("path").datum(serie.data).attr("fill", "none").attr("stroke", serie.color).attr("stroke-width", 2.2).attr("d", line);
  });

  const legend = g.append("g").attr("transform", "translate(4,4)");
  normalized.forEach((serie, i) => {
    const row = legend.append("g").attr("transform", `translate(${i * 130},0)`);
    row.append("rect").attr("width", 12).attr("height", 12).attr("fill", serie.color);
    row.append("text").attr("x", 16).attr("y", 10).attr("fill", "#c9d1f0").style("font-size", "11px").text(serie.name);
  });
}

function renderDualAxisProteinVsMuscle() {
  const svg = createSvg("#chart-protein-muscle");
  const { innerWidth, innerHeight, g, width, margin } = svg;

  const x = d3.scaleTime().domain(d3.extent(parsedData, (d) => d.dateObj)).range([0, innerWidth]);
  const yLeft = d3.scaleLinear().domain(d3.extent(parsedData, (d) => d.proteinPct)).nice().range([innerHeight, 0]);
  const yRight = d3.scaleLinear().domain(d3.extent(parsedData, (d) => d.muscleKg)).nice().range([innerHeight, 0]);

  const lineProtein = d3.line().x((d) => x(d.dateObj)).y((d) => yLeft(d.proteinPct));
  const lineMuscle = d3.line().x((d) => x(d.dateObj)).y((d) => yRight(d.muscleKg));

  g.append("path").datum(parsedData).attr("fill", "none").attr("stroke", "#7e57c2").attr("stroke-width", 2.2).attr("d", lineProtein);
  g.append("path").datum(parsedData).attr("fill", "none").attr("stroke", healthColors.muscle).attr("stroke-width", 2.2).attr("d", lineMuscle);

  g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerHeight})`).call(d3.axisBottom(x).ticks(6));
  g.append("g").attr("class", "axis").call(d3.axisLeft(yLeft));
  g.append("g").attr("class", "axis").attr("transform", `translate(${innerWidth},0)`).call(d3.axisRight(yRight));

  d3.select("#chart-protein-muscle svg")
    .append("text")
    .attr("x", margin.left)
    .attr("y", 14)
    .attr("fill", "#7e57c2")
    .style("font-size", "11px")
    .text("Proteína % (eje izq.)");

  d3.select("#chart-protein-muscle svg")
    .append("text")
    .attr("x", width - margin.right - 120)
    .attr("y", 14)
    .attr("fill", healthColors.muscle)
    .style("font-size", "11px")
    .text("Músculo Kg (eje der.)");
}

function createSvg(selector) {
  const { width, height, margin } = chartSize;
  const svg = d3.select(selector).append("svg").attr("viewBox", `0 0 ${width} ${height}`);
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
  return { svg, g, width, height, margin, innerWidth: width - margin.left - margin.right, innerHeight: height - margin.top - margin.bottom };
}

renderBarChart("#chart-muscle", "muscleKg", healthColors.muscle);
renderBarChart("#chart-bone", "boneKg", healthColors.bone);
renderBarChart("#chart-bodyfat", "bodyFatPct", healthColors.bodyFat);
renderTrendWithoutAxes();
renderDualAxisProteinVsMuscle();
