// AutoAnalyst - Frontend JavaScript
// Handles file upload, API communication, and visualization

const API_BASE = 'http://localhost:5000/api';

// Global state
let sessionId = null;
let rawData = [];
let columns = [];
let numericColumns = [];
let categoryColumns = [];
let dateColumn = null;
let availableMonths = [];
let currentDateRange = { start: '', end: '' };
let chart = null;
let lastChartData = [];
let lastChartMetrics = [];

// DOM Elements
const uploadScreen = document.getElementById('uploadScreen');
const dashboardScreen = document.getElementById('dashboardScreen');
const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');
const uploadProgress = document.getElementById('uploadProgress');
const progressFill = document.getElementById('progressFill');
const progressText = document.getElementById('progressText');
const closeFileBtn = document.getElementById('closeFileBtn');

// ============================================
// FILE UPLOAD
// ============================================

dropZone.addEventListener('click', () => fileInput.click());

dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('drag-over');
});

dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('drag-over');
});

dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    const files = e.dataTransfer.files;
    if (files.length > 0) {
        handleFileUpload(files[0]);
    }
});

fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        handleFileUpload(e.target.files[0]);
    }
});

async function handleFileUpload(file) {
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    uploadProgress.style.display = 'block';
    progressText.textContent = 'Uploading...';
    progressFill.style.width = '30%';

    try {
        const response = await fetch(`${API_BASE}/upload`, {
            method: 'POST',
            body: formData
        });

        progressFill.style.width = '70%';
        progressText.textContent = 'Processing...';

        const responseText = await response.text();

        let result;
        try {
            result = JSON.parse(responseText);
        } catch (jsonError) {
            console.error('Failed to parse JSON. Response was:', responseText.substring(0, 500));
            throw new Error('Server returned invalid JSON.');
        }

        if (!response.ok || result.success === false) {
            console.error('Server error response:', responseText);
            throw new Error(result.error || 'Upload failed');
        }

        progressFill.style.width = '100%';
        progressText.textContent = 'Complete!';

        // Store data
        sessionId = result.sessionId;
        rawData = result.sampleData || [];
        columns = result.columns || [];
        numericColumns = result.numericColumns || [];
        categoryColumns = columns.filter(c => c.type === 'string').map(c => c.key);
        dateColumn = result.dateColumn || '';

        // Update UI
        document.getElementById('fileName').textContent = result.fileName || file.name;

        setTimeout(() => {
            uploadScreen.style.display = 'none';
            dashboardScreen.style.display = 'flex';
            initializeDashboard();
        }, 300);

    } catch (error) {
        console.error('Upload error:', error);
        alert('Error uploading file: ' + error.message);
        uploadProgress.style.display = 'none';
        progressFill.style.width = '0%';
    }
}

function initializeDashboard() {
    // Populate date column selector
    const dateSelect = document.getElementById('dateColumnSelect');
    dateSelect.innerHTML = '<option value="">Select Date Column...</option>';
    columns.forEach(col => {
        const option = document.createElement('option');
        option.value = col.key;
        option.textContent = col.label || col.key;
        if (col.key === dateColumn) {
            option.selected = true;
        }
        dateSelect.appendChild(option);
    });

    // Populate KPI checkboxes
    const kpiContainer = document.getElementById('kpiCheckboxes');
    kpiContainer.innerHTML = '';
    numericColumns.slice(0, 4).forEach((col, index) => {
        const item = createCheckboxItem(col, `kpi-${col}`, index < 4);
        kpiContainer.appendChild(item);
    });

    // Populate chart metric checkboxes
    const chartContainer = document.getElementById('chartCheckboxes');
    chartContainer.innerHTML = '';
    numericColumns.forEach((col, index) => {
        const item = createCheckboxItem(col, `chart-${col}`, index < 5);
        chartContainer.appendChild(item);
    });

    // Populate category selector
    const categorySelect = document.getElementById('categorySelect');
    categorySelect.innerHTML = '<option value="">(None) Global Summary</option>';
    categoryColumns.forEach(col => {
        const option = document.createElement('option');
        option.value = col;
        option.textContent = col.replace(/_/g, ' ');
        categorySelect.appendChild(option);
    });

    // Event listeners
    dateSelect.addEventListener('change', handleDateColumnChange);
    categorySelect.addEventListener('change', handleCategoryChange);

    document.querySelectorAll('input[type="checkbox"]').forEach(cb => {
        cb.addEventListener('change', updateAnalysis);
    });

    // Chart type selector
    document.querySelectorAll('.chart-type-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.chart-type-btn').forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            updateChart(lastChartData, lastChartMetrics);
        });
    });

    // Load initial analysis
    updateAnalysis();
}

function createCheckboxItem(columnKey, id, checked = false) {
    const item = document.createElement('div');
    item.className = 'checkbox-item';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = id;
    checkbox.checked = checked;
    checkbox.dataset.column = columnKey;

    const label = document.createElement('label');
    label.htmlFor = id;
    label.textContent = columnKey.replace(/_/g, ' ');

    item.appendChild(checkbox);
    item.appendChild(label);

    return item;
}

function handleDateColumnChange() {
    dateColumn = document.getElementById('dateColumnSelect').value;
    if (dateColumn) {
        document.getElementById('timeRangeContainer').style.display = 'block';
    } else {
        document.getElementById('timeRangeContainer').style.display = 'none';
    }
    updateAnalysis();
}

function handleCategoryChange() {
    updateMissingness();
}

async function updateAnalysis() {
    const selectedChartMetrics = getSelectedMetrics('chart');
    const selectedKpiMetrics = getSelectedMetrics('kpi');

    if (!sessionId) {
        return;
    }

    if (selectedChartMetrics.length === 0) {
        updateKPICards([]);
        updateChart([], []);
        updateHeatmap([], []);
        updateStatsTable([]);
        const missingnessContainer = document.getElementById('missingnessContainer');
        missingnessContainer.innerHTML = '<div style="color: var(--text-dim);">Select at least one metric to begin.</div>';
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/analyze`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                sessionId,
                selectedColumns: selectedChartMetrics,
                kpiColumns: selectedKpiMetrics,
                dateColumn,
                dateRange: currentDateRange
            })
        });

        const result = await response.json();

        if (!response.ok || result.success === false) {
            throw new Error(result.error || 'Analysis failed');
        }

        lastChartData = result.aggregatedData || [];
        lastChartMetrics = selectedChartMetrics;

        // Update UI with results
        updateKPICards(result.trends || []);
        updateChart(lastChartData, lastChartMetrics);
        updateHeatmap(result.report?.correlations || [], selectedChartMetrics);
        updateStatsTable(result.report?.columnStats || []);
        await updateMissingness(selectedChartMetrics);

        // Setup time range if we have aggregated data
        if (lastChartData.length > 0) {
            availableMonths = lastChartData.map(d => d.monthLabel);
            if (!currentDateRange.start || !currentDateRange.end) {
                currentDateRange = {
                    start: availableMonths[0],
                    end: availableMonths[availableMonths.length - 1]
                };
            }
            setupTimeRangeSlider();
            document.getElementById('timeRangeContainer').style.display = dateColumn ? 'block' : 'none';
        } else {
            document.getElementById('timeRangeContainer').style.display = 'none';
        }

    } catch (error) {
        console.error('Analysis error:', error);
        alert('Analysis failed: ' + error.message);
    }
}

function getSelectedMetrics(prefix) {
    const checkboxes = document.querySelectorAll(`input[id^="${prefix}-"]:checked`);
    return Array.from(checkboxes).map(cb => cb.dataset.column);
}

// ============================================
// KPI CARDS
// ============================================

function updateKPICards(trends) {
    const kpiSection = document.getElementById('kpiSection');
    kpiSection.innerHTML = '';

    if (!trends || trends.length === 0) {
        kpiSection.innerHTML = '<div style="grid-column: 1/-1; text-align: center; color: var(--text-dim); padding: 2rem; border: 1px dashed var(--border-light); border-radius: 12px;">Select KPI metrics in the sidebar to see headline numbers.</div>';
        return;
    }

    trends.forEach(trend => {
        const card = document.createElement('div');
        card.className = 'kpi-card';

        const trendIcon = trend.trend === 'up' ? '^' : trend.trend === 'down' ? 'v' : '-';
        const trendClass = trend.trend;

        card.innerHTML = `
            <div class="kpi-header">
                <p class="kpi-label" title="${trend.column}">${trend.column}</p>
            </div>
            <div class="kpi-value">${formatCompactNumber(trend.currentValue)}</div>
            <div class="kpi-trend">
                <span class="trend-badge ${trendClass}">
                    ${trendIcon} ${Math.abs(trend.percentChange || 0).toFixed(1)}%
                </span>
                <span class="trend-change">
                    ${(trend.absoluteChange || 0) > 0 ? '+' : ''}${formatCompactNumber(trend.absoluteChange || 0)}
                </span>
            </div>
        `;

        kpiSection.appendChild(card);
    });
}

// ============================================
// TIME RANGE SLIDER
// ============================================

function setupTimeRangeSlider() {
    const slider = document.getElementById('timeSlider');
    const startLabel = document.getElementById('startLabel');
    const endLabel = document.getElementById('endLabel');

    if (!slider || !availableMonths || availableMonths.length === 0) return;

    if (slider.noUiSlider) {
        slider.noUiSlider.destroy();
    }

    noUiSlider.create(slider, {
        start: [0, availableMonths.length - 1],
        connect: true,
        step: 1,
        range: {
            min: 0,
            max: availableMonths.length - 1
        },
        format: {
            to: value => Math.round(value),
            from: value => Number(value)
        }
    });

    startLabel.textContent = availableMonths[0];
    endLabel.textContent = availableMonths[availableMonths.length - 1];

    slider.noUiSlider.on('update', function (values, handle) {
        const index = parseInt(values[handle], 10);
        if (handle === 0) {
            startLabel.textContent = availableMonths[index];
            currentDateRange.start = availableMonths[index];
        } else {
            endLabel.textContent = availableMonths[index];
            currentDateRange.end = availableMonths[index];
        }
    });

    slider.noUiSlider.on('set', function () {
        updateAnalysis();
    });
}

// ============================================
// TIME SERIES CHART
// ============================================

function updateChart(data, metrics) {
    const canvas = document.getElementById('timeSeriesChart');
    const container = canvas ? canvas.parentElement : null;
    const chartType = document.querySelector('.chart-type-btn.active')?.dataset.type || 'area';

    if (!canvas || !container) return;

    if (chart) {
        chart.destroy();
    }

    // Handle empty data
    if (!data || data.length === 0 || !metrics || metrics.length === 0) {
        const existing = container.querySelector('.no-data-message');
        if (!existing) {
            const msg = document.createElement('div');
            msg.className = 'no-data-message';
            msg.style.cssText = 'position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); color: var(--text-dim); text-align: center;';
            msg.innerHTML = '<p>No time series data available.</p><p style="font-size: 0.8rem; margin-top: 0.5rem;">Select a valid date column or adjust filters.</p>';
            container.appendChild(msg);
        }
        return;
    }

    const placeholder = container.querySelector('.no-data-message');
    if (placeholder) placeholder.remove();

    const colors = [
        '#6366f1', '#22d3ee', '#10b981', '#f59e0b', '#ef4444',
        '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#06b6d4'
    ];

    const datasets = metrics.map((metric, index) => {
        const values = data.map(d => Number(d[metric]) || 0);
        const config = {
            label: metric,
            data: values,
            borderColor: colors[index % colors.length],
            backgroundColor: colors[index % colors.length] + '33',
            borderWidth: 3,
            tension: 0.4
        };

        if (chartType === 'line') {
            config.fill = false;
            config.pointRadius = 0;
            config.pointHoverRadius = 6;
        } else if (chartType === 'bar') {
            config.borderWidth = 0;
            config.borderRadius = 4;
        } else { // area
            config.fill = true;
            config.pointRadius = 0;
            config.pointHoverRadius = 6;
        }

        return config;
    });

    const ctx = canvas.getContext('2d');
    chart = new Chart(ctx, {
        type: chartType === 'bar' ? 'bar' : 'line',
        data: {
            labels: data.map(d => d.monthLabel),
            datasets: datasets
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            plugins: {
                legend: {
                    labels: {
                        color: '#cbd5e1',
                        padding: 20,
                        font: { size: 12 }
                    }
                },
                tooltip: {
                    backgroundColor: '#1e293b',
                    borderColor: '#475569',
                    borderWidth: 1,
                    titleColor: '#f1f5f9',
                    bodyColor: '#e2e8f0',
                    padding: 12,
                    callbacks: {
                        label: function (context) {
                            return `${context.dataset.label}: ${formatCompactNumber(context.parsed.y)}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: {
                        color: '#334155',
                        drawBorder: false
                    },
                    ticks: {
                        color: '#94a3b8',
                        font: { size: 12 }
                    }
                },
                y: {
                    grid: {
                        color: '#334155',
                        drawBorder: false
                    },
                    ticks: {
                        color: '#94a3b8',
                        font: { size: 12 },
                        callback: function (value) {
                            return formatCompactNumber(value);
                        }
                    }
                }
            }
        }
    });
}

// ============================================
// HEATMAP
// ============================================

function updateHeatmap(correlations = [], metricColumns = []) {
    const container = document.getElementById('correlationHeatmap');
    if (!container) return;

    container.innerHTML = '';

    if (!correlations.length || !metricColumns.length) {
        container.innerHTML = '<div class="no-data-message">Select at least one numeric column to view correlations.</div>';
        return;
    }

    const corrMap = new Map();
    correlations.forEach(c => {
        corrMap.set(`${c.columnA}||${c.columnB}`, c.correlation);
    });

    const grid = document.createElement('div');
    grid.className = 'heatmap-grid';
    grid.style.gridTemplateColumns = `120px repeat(${metricColumns.length}, minmax(60px, 1fr))`;

    // Header row spacer
    const spacer = document.createElement('div');
    spacer.className = 'heatmap-header';
    grid.appendChild(spacer);

    // Column headers
    metricColumns.forEach(col => {
        const header = document.createElement('div');
        header.className = 'heatmap-header';
        header.title = col;
        header.textContent = col;
        grid.appendChild(header);
    });

    // Rows
    metricColumns.forEach(rowCol => {
        const rowLabel = document.createElement('div');
        rowLabel.className = 'heatmap-row-header';
        rowLabel.title = rowCol;
        rowLabel.textContent = rowCol;
        grid.appendChild(rowLabel);

        metricColumns.forEach(colCol => {
            const key = `${rowCol}||${colCol}`;
            const corr = corrMap.get(key) ?? 0;
            const isDiagonal = rowCol === colCol;

            const cell = document.createElement('div');
            cell.className = 'heatmap-cell';
            cell.title = `${rowCol} vs ${colCol}: ${corr.toFixed(3)}`;
            cell.style.backgroundColor = isDiagonal ? 'var(--bg-secondary)' : getHeatColor(corr);
            cell.textContent = isDiagonal ? '-' : Math.abs(corr).toFixed(2);
            grid.appendChild(cell);
        });
    });

    container.appendChild(grid);
}

function getHeatColor(value) {
    const absVal = Math.min(Math.abs(value || 0), 1);
    const alpha = Math.max(absVal, 0.15);
    if (value >= 0) {
        return `rgba(59, 130, 246, ${alpha})`; // blue
    }
    return `rgba(239, 68, 68, ${alpha})`; // red
}

// ============================================
// STATS TABLE
// ============================================

function updateStatsTable(stats = []) {
    const container = document.getElementById('statsTableContainer');
    if (!container) return;

    if (!stats.length) {
        container.innerHTML = '<div class="no-data-message" style="padding: 1rem; color: var(--text-dim);">No statistics available. Select numeric metrics to calculate.</div>';
        return;
    }

    const table = document.createElement('table');
    table.className = 'stats-table';

    const headerRow = `
        <thead>
            <tr>
                <th>Column</th>
                <th>Type</th>
                <th>Missing</th>
                <th class="text-right">Mean</th>
                <th class="text-right">Std Dev</th>
                <th class="text-right">Min</th>
                <th class="text-right">10%</th>
                <th class="text-right">25%</th>
                <th class="text-right">Median</th>
                <th class="text-right">75%</th>
                <th class="text-right">90%</th>
                <th class="text-right">95%</th>
                <th class="text-right">99%</th>
                <th class="text-right">Max</th>
            </tr>
        </thead>
    `;

    const bodyRows = stats.map(row => {
        const totalCount = row.count + row.nullCount;
        const nullPct = totalCount ? (row.nullCount / totalCount) * 100 : 0;
        return `
            <tr>
                <td class="column-name">${row.column}</td>
                <td>${row.type}</td>
                <td>
                    <div style="display:flex; align-items:center; gap:8px;">
                        <span>${row.nullCount}</span>
                        <div class="missingness-bar" style="width:60px">
                            <div class="missingness-fill missing" style="width:${Math.min(nullPct, 100)}%"></div>
                        </div>
                    </div>
                </td>
                <td class="text-right">${formatCompactNumber(row.mean)}</td>
                <td class="text-right">${formatCompactNumber(row.stdDev)}</td>
                <td class="text-right">${formatCompactNumber(row.min)}</td>
                <td class="text-right">${formatCompactNumber(row.quantiles.p10)}</td>
                <td class="text-right">${formatCompactNumber(row.quantiles.p25)}</td>
                <td class="text-right">${formatCompactNumber(row.quantiles.p50)}</td>
                <td class="text-right">${formatCompactNumber(row.quantiles.p75)}</td>
                <td class="text-right">${formatCompactNumber(row.quantiles.p90)}</td>
                <td class="text-right">${formatCompactNumber(row.quantiles.p95)}</td>
                <td class="text-right">${formatCompactNumber(row.quantiles.p99)}</td>
                <td class="text-right">${formatCompactNumber(row.max)}</td>
            </tr>
        `;
    }).join('');

    table.innerHTML = headerRow + `<tbody>${bodyRows}</tbody>`;
    container.innerHTML = '';
    container.appendChild(table);
}

// ============================================
// MISSINGNESS
// ============================================

async function updateMissingness(metricColumns) {
    const container = document.getElementById('missingnessContainer');
    if (!container) return;

    const metrics = (metricColumns && metricColumns.length) ? metricColumns : getSelectedMetrics('chart');
    if (!sessionId || metrics.length === 0) {
        container.innerHTML = '<div class="no-data-message">Select metrics to see missingness.</div>';
        return;
    }

    container.innerHTML = '<div style="color: var(--text-dim);">Calculating missingness...</div>';

    const categoryColumn = document.getElementById('categorySelect').value || null;

    try {
        const response = await fetch(`${API_BASE}/missingness`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                sessionId,
                metricColumns: metrics,
                categoryColumn
            })
        });

        const result = await response.json();

        if (!response.ok || result.success === false) {
            throw new Error(result.error || 'Missingness failed');
        }

        const missingness = result.missingness || {};
        if (!categoryColumn) {
            renderGlobalMissingness(container, missingness);
        } else {
            renderCategoricalMissingness(container, missingness, metrics);
        }
    } catch (error) {
        console.error('Missingness error:', error);
        container.innerHTML = `<div class="no-data-message">Unable to load missingness: ${error.message}</div>`;
    }
}

function renderGlobalMissingness(container, data) {
    const entries = Object.entries(data);
    if (!entries.length) {
        container.innerHTML = '<div class="no-data-message">No missingness data available.</div>';
        return;
    }

    container.innerHTML = '';
    entries.forEach(([column, stats]) => {
        const pct = stats.percentage || 0;
        const item = document.createElement('div');
        item.className = 'missingness-item';
        item.innerHTML = `
            <div class="missingness-header">
                <span class="missingness-column">${column}</span>
                <span class="missingness-status ${pct === 0 ? 'perfect' : 'missing'}">${pct.toFixed(1)}% missing</span>
            </div>
            <div class="missingness-bar">
                <div class="missingness-fill ${pct === 0 ? 'perfect' : 'missing'}" style="width:${Math.min(pct, 100)}%"></div>
            </div>
        `;
        container.appendChild(item);
    });
}

function renderCategoricalMissingness(container, data, metrics) {
    const categories = Object.entries(data);
    if (!categories.length) {
        container.innerHTML = '<div class="no-data-message">No categories found for missingness breakdown.</div>';
        return;
    }

    const wrapper = document.createElement('div');
    wrapper.className = 'missingness-categories';

    categories.forEach(([category, stats]) => {
        const card = document.createElement('div');
        card.className = 'missingness-card';
        card.innerHTML = `<div class="missingness-card-title">${category}</div>`;

        metrics.forEach(metric => {
            const metricStats = stats[metric] || { percentage: 0, missing: 0, total: 0 };
            const pct = metricStats.percentage || 0;
            const row = document.createElement('div');
            row.className = 'missingness-row';
            row.innerHTML = `
                <div class="missingness-row-label">${metric}</div>
                <div class="missingness-row-value">${pct.toFixed(1)}% (${metricStats.missing}/${metricStats.total})</div>
                <div class="missingness-bar">
                    <div class="missingness-fill ${pct === 0 ? 'perfect' : 'missing'}" style="width:${Math.min(pct, 100)}%"></div>
                </div>
            `;
            card.appendChild(row);
        });

        wrapper.appendChild(card);
    });

    container.innerHTML = '';
    container.appendChild(wrapper);
}

// ============================================
// UTILITY FUNCTIONS
// ============================================

function formatCompactNumber(num) {
    if (num === null || num === undefined || isNaN(num)) return '0';
    const abs = Math.abs(num);
    if (abs >= 1_000_000_000) return (num / 1_000_000_000).toFixed(1) + 'B';
    if (abs >= 1_000_000) return (num / 1_000_000).toFixed(1) + 'M';
    if (abs >= 1_000) return (num / 1_000).toFixed(1) + 'K';
    return Number(num).toFixed(1);
}

function formatNumber(num) {
    if (num === null || num === undefined || isNaN(num)) return '0.00';
    if (Math.abs(num) >= 1000) {
        return Number(num).toLocaleString('en-US', { maximumFractionDigits: 2 });
    }
    return Number(num).toFixed(2);
}

// Close file button
closeFileBtn.addEventListener('click', () => {
    if (confirm('Are you sure you want to close this file?')) {
        location.reload();
    }
});
