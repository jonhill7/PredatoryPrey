// Chart.js wrapper for the dual-axis population chart.

const CHART_PREY_COLOR = '#4caf93';
const CHART_PRED_COLOR = '#e05c5c';
const MIN_AXIS_MAX = 10;

function createChart(canvas) {
  const ctx = canvas.getContext('2d');

  const chart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        {
          label: 'Prey (actual)',
          data: [],
          borderColor: CHART_PREY_COLOR,
          backgroundColor: 'transparent',
          borderWidth: 2,
          pointRadius: 0,
          yAxisID: 'yPrey',
          tension: 0.3,
        },
        {
          label: 'Prey forecast',
          data: [],
          borderColor: CHART_PREY_COLOR,
          backgroundColor: 'transparent',
          borderWidth: 1.5,
          borderDash: [5, 4],
          pointRadius: 0,
          yAxisID: 'yPrey',
          tension: 0.3,
        },
        {
          label: 'Predators (actual)',
          data: [],
          borderColor: CHART_PRED_COLOR,
          backgroundColor: 'transparent',
          borderWidth: 2,
          pointRadius: 0,
          yAxisID: 'yPred',
          tension: 0.3,
        },
        {
          label: 'Predator forecast',
          data: [],
          borderColor: CHART_PRED_COLOR,
          backgroundColor: 'transparent',
          borderWidth: 1.5,
          borderDash: [5, 4],
          pointRadius: 0,
          yAxisID: 'yPred',
          tension: 0.3,
        },
      ],
    },
    options: {
      animation: false,
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          display: true,
          labels: { color: '#ccc', boxWidth: 20, font: { size: 11 } },
        },
        tooltip: {
          backgroundColor: '#222',
          titleColor: '#ccc',
          bodyColor: '#aaa',
        },
      },
      scales: {
        x: {
          ticks: { color: '#888', maxTicksLimit: 8 },
          grid: { color: '#2a2a2a' },
          title: { display: true, text: 'Time (ticks)', color: '#888' },
        },
        yPrey: {
          type: 'linear',
          position: 'left',
          ticks: { color: CHART_PREY_COLOR },
          grid: { color: '#2a2a2a' },
          title: { display: true, text: 'Prey', color: CHART_PREY_COLOR },
          min: 0,
        },
        yPred: {
          type: 'linear',
          position: 'right',
          ticks: { color: CHART_PRED_COLOR },
          grid: { drawOnChartArea: false },
          title: { display: true, text: 'Predators', color: CHART_PRED_COLOR },
          min: 0,
        },
      },
    },
  });

  return chart;
}

function setForecastChart(chart, actualPoints, forecastPoints) {
  const labels = actualPoints.map(p => p.t).concat(forecastPoints.slice(1).map(p => p.t));
  const actualLength = actualPoints.length;
  const futureLength = Math.max(0, forecastPoints.length - 1);
  const futurePadding = Array(futureLength).fill(null);
  const pastPadding = Array(Math.max(0, actualLength - 1)).fill(null);
  const allPoints = actualPoints.concat(forecastPoints);
  const preyMax = Math.max(MIN_AXIS_MAX, ...allPoints.map(p => p.prey));
  const predMax = Math.max(MIN_AXIS_MAX, ...allPoints.map(p => p.predators));
  chart.$maxPrey = Math.max(chart.$maxPrey ?? MIN_AXIS_MAX, preyMax);
  chart.$maxPredators = Math.max(chart.$maxPredators ?? MIN_AXIS_MAX, predMax);

  chart.data.labels = labels;
  chart.data.datasets[0].data = actualPoints.map(p => p.prey).concat(futurePadding);
  chart.data.datasets[1].data = pastPadding.concat(forecastPoints.map(p => p.prey));
  chart.data.datasets[2].data = actualPoints.map(p => p.predators).concat(futurePadding);
  chart.data.datasets[3].data = pastPadding.concat(forecastPoints.map(p => p.predators));
  chart.options.scales.yPrey.max = Math.ceil(chart.$maxPrey * 1.1);
  chart.options.scales.yPred.max = Math.ceil(chart.$maxPredators * 1.1);
  chart.update('none');
}

function resetChart(chart) {
  chart.data.labels = [];
  for (const ds of chart.data.datasets) ds.data = [];
  chart.$maxPrey = MIN_AXIS_MAX;
  chart.$maxPredators = MIN_AXIS_MAX;
  chart.options.scales.yPrey.max = undefined;
  chart.options.scales.yPred.max = undefined;
  chart.update('none');
}
