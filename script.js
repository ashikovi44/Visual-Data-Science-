// State
const state = {
    data: [],
    columns: [],
    countries: [],
    years: [],
    metrics: [],
    selectedCountry: '',
    currentMetric: 'GDP', // Default if available
    chartInstances: {}
};

// Config
Chart.defaults.font.family = "'Outfit', sans-serif";
Chart.defaults.color = '#94a3b8';
Chart.defaults.borderColor = 'rgba(148, 163, 184, 0.1)';

// Init
document.addEventListener('DOMContentLoaded', () => {
    initListeners();
    // Try auto-load (might fail due to security)
    loadCSV('../Global Economy Indicators.csv');
});

function initListeners() {
    // File Upload
    const fileInput = document.getElementById('csvUpload');
    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            parseFile(file);
        }
    });

    // Country Select
    document.getElementById('countrySelect').addEventListener('change', (e) => {
        state.selectedCountry = e.target.value;
        updateDashboard();
    });

    // Metric Buttons
    document.querySelectorAll('.action-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.action-btn').forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            state.currentMetric = e.target.dataset.metric;
            updateDashboard();
        });
    });
}

function loadCSV(path) {
    Papa.parse(path, {
        download: true,
        header: true,
        dynamicTyping: true,
        skipEmptyLines: true,
        complete: (results) => {
            console.log('Autoload success', results);
            processData(results.data, results.meta.fields);
            document.getElementById('fileStatus').textContent = 'Autoloaded Data';
        },
        error: (err) => {
            console.warn('Autoload failed', err);
            document.getElementById('fileStatus').textContent = 'Please Upload File';
        }
    });
}

function parseFile(file) {
    Papa.parse(file, {
        header: true,
        dynamicTyping: true,
        skipEmptyLines: true,
        complete: (results) => {
            processData(results.data, results.meta.fields);
            document.getElementById('fileStatus').textContent = file.name;
        }
    });
}

function processData(data, fields) {
    state.data = data;
    state.columns = fields;
    
    // Identify columns
    const countryCol = fields.find(f => /country|nation|location/i.test(f)) || fields[0];
    const yearCol = fields.find(f => /year|date|time/i.test(f));
    
    // Metrics are numeric columns excluding Year
    const numericCols = fields.filter(f => {
        const val = data[0][f];
        return typeof val === 'number' && f !== yearCol;
    });

    state.metrics = numericCols;
    
    // Populate dropdown
    state.countries = [...new Set(data.map(d => d[countryCol]))].sort();
    const select = document.getElementById('countrySelect');
    select.innerHTML = '<option value="">Select Country</option>';
    state.countries.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c;
        opt.textContent = c;
        select.appendChild(opt);
    });

    // Default selection
    if (state.countries.length > 0) {
        state.selectedCountry = state.countries[0];
        select.value = state.selectedCountry;
        state.currentMetric = state.metrics[0] || 'Value'; // Fallback
        
        // Update Chart Buttons if specific metrics exist
        const btnContainer = document.querySelector('.chart-actions');
        if(state.metrics.length > 0) {
            btnContainer.innerHTML = '';
            state.metrics.slice(0, 3).forEach(m => {
                const btn = document.createElement('button');
                btn.className = `action-btn ${m === state.currentMetric ? 'active' : ''}`;
                btn.textContent = m; // Label
                btn.dataset.metric = m;
                btn.onclick = (e) => {
                     document.querySelectorAll('.action-btn').forEach(b => b.classList.remove('active'));
                     e.target.classList.add('active');
                     state.currentMetric = m;
                     updateDashboard();
                };
                btnContainer.appendChild(btn);
            });
        }
    }

    updateDashboard();
}

function updateDashboard() {
    if (!state.selectedCountry) return;

    // Filter Data
    const countryCol = state.columns.find(f => /country|nation/i.test(f)) || state.columns[0];
    const yearCol = state.columns.find(f => /year|date/i.test(f));
    
    const countryData = state.data.filter(d => d[countryCol] === state.selectedCountry);
    // Sort by year
    if (yearCol) {
        countryData.sort((a, b) => a[yearCol] - b[yearCol]);
    }

    // Update KPIs (Latest Year)
    const latest = countryData[countryData.length - 1];
    if (latest) {
        // Just try to find reasonable columns for KPIs
        const gdpCol = state.metrics.find(m => /gdp|gross/i.test(m)) || state.metrics[0];
        const popCol = state.metrics.find(m => /pop|people/i.test(m)) || state.metrics[1];
        const infCol = state.metrics.find(m => /inflation|cpi/i.test(m)) || state.metrics[2];

        document.getElementById('totalGDP').textContent = formatVal(latest[gdpCol]);
        document.getElementById('totalPop').textContent = formatVal(latest[popCol]);
        document.getElementById('avgInflation').textContent = formatVal(latest[infCol]) + '%';
    }

    renderTrendChart(countryData, yearCol);
    renderDistChart(countryData);
    renderGrowthChart(countryData, yearCol);
}

function formatVal(v) {
    if (v === undefined || v === null) return '--';
    if (v >= 1e9) return (v / 1e9).toFixed(1) + 'B';
    if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M';
    if (v >= 1e3) return (v / 1e3).toFixed(1) + 'K';
    return v.toFixed(2);
}

// ---- Chart Rendering ----

function renderTrendChart(data, yearCol) {
    const ctx = document.getElementById('trendChart').getContext('2d');
    const labels = data.map(d => d[yearCol]);
    const values = data.map(d => d[state.currentMetric]);

    if (state.chartInstances.trend) state.chartInstances.trend.destroy();

    // Gradient
    const gradient = ctx.createLinearGradient(0, 0, 0, 400);
    gradient.addColorStop(0, 'rgba(99, 102, 241, 0.5)'); // Accent
    gradient.addColorStop(1, 'rgba(99, 102, 241, 0.0)');

    state.chartInstances.trend = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: state.currentMetric,
                data: values,
                borderColor: '#6366f1',
                backgroundColor: gradient,
                fill: true,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                y: { grid: { color: 'rgba(255,255,255,0.05)' } },
                x: { grid: { display: false } }
            }
        }
    });
}

function renderDistChart(data) {
    // Example: Dist of top metrics for the latest year
    // Since we don't know the metrics meaning, let's just Compare top 5 metrics of THIS country?
    // Or compare this country vs others?
    // Let's do: Global Comparison for Current Metric (Latest Year)
    
    // Find top 5 countries for the current metric in the latest year available
    const yearCol = state.columns.find(f => /year|date/i.test(f));
    const countryCol = state.columns.find(f => /country|nation/i.test(f)) || state.columns[0];
    
    // Get latest year in dataset
    const maxYear = Math.max(...state.data.map(d => d[yearCol]));
    const latestData = state.data.filter(d => d[yearCol] === maxYear);
    
    // Sort
    const sorted = [...latestData].sort((a, b) => b[state.currentMetric] - a[state.currentMetric]).slice(0, 5);
    
    const ctx = document.getElementById('distChart').getContext('2d');
    if (state.chartInstances.dist) state.chartInstances.dist.destroy();

    state.chartInstances.dist = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: sorted.map(d => d[countryCol]),
            datasets: [{
                label: `Top 5 (${maxYear})`,
                data: sorted.map(d => d[state.currentMetric]),
                backgroundColor: sorted.map(d => d[countryCol] === state.selectedCountry ? '#6366f1' : '#334155'),
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { x: { grid: { display: false } }, y: { display: false } }
        }
    });
}

function renderGrowthChart(data, yearCol) {
    // Pie chart: Just for visual specific to this country?
    // Or perhaps composition if metrics allow? 
    // Since we don't know metrics, let's do a Simple Doughnut of "Growth" vs "Remaining" based on some arbitrary calc or unrelated?
    // Better: Timeline growth rate?
    // Let's stick to a simple Line Chart of the SECOND metric
    
    const metric2 = state.metrics[1] || state.metrics[0];
    const ctx = document.getElementById('growthChart').getContext('2d');
    
    if (state.chartInstances.growth) state.chartInstances.growth.destroy();
    
    state.chartInstances.growth = new Chart(ctx, {
        type: 'line',
        data: {
            labels: data.map(d => d[yearCol]),
            datasets: [{
                label: metric2,
                data: data.map(d => d[metric2]),
                borderColor: '#10b981', // Success color
                backgroundColor: 'rgba(16, 185, 129, 0.1)',
                fill: true,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false }, title: { display: true, text: metric2 } },
             scales: {
                y: { display: false },
                x: { display: false }
            }
        }
    });
}
