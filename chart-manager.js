// Chart.js wrapper for the dual-axis population chart.

const CHART_PREY_COLOR = '#4caf93';
const CHART_PRED_COLOR = '#e05c5c';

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
          label: 'Prey (ODE)',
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
          label: 'Predators (ODE)',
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

function pushDataPoint(chart, t, preyCount, predCount, odePreyCount, odePredCount) {
  const MAX_POINTS = 400;

  chart.data.labels.push(t);
  chart.data.datasets[0].data.push(preyCount);
  chart.data.datasets[1].data.push(odePreyCount);
  chart.data.datasets[2].data.push(predCount);
  chart.data.datasets[3].data.push(odePredCount);

  if (chart.data.labels.length > MAX_POINTS) {
    chart.data.labels.shift();
    for (const ds of chart.data.datasets) ds.data.shift();
  }

  chart.update('none');
}

function resetChart(chart) {
  chart.data.labels = [];
  for (const ds of chart.data.datasets) ds.data = [];
  chart.update('none');
}
