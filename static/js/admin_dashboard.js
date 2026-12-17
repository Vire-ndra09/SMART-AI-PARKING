document.addEventListener('DOMContentLoaded', () => {
    let hourlyChartInstance = null;
    let vehicleChartInstance = null;

    async function refreshDashboard() {
        await Promise.all([
            loadStats(),
            loadZones(),
            loadMiniSlotGrid(),
            loadAnalyticsCharts(),
            loadRecentLogs(),
        ]);
    }

    async function loadStats() {
        try {
            const res = await fetch('/api/parking/stats');
            const data = await res.json();
            if (data.status === 'success') {
                const s = data.stats;
                document.getElementById('statTotalSpaces').textContent = s.total_spaces;
                document.getElementById('statAvailableSpaces').textContent = s.available_spaces;
                document.getElementById('statOccupiedSpaces').textContent = s.occupied_spaces;
                document.getElementById('statReservedSpaces').textContent = s.reserved_spaces;
                document.getElementById('statUtilizationRate').textContent = `${s.utilization_percentage}%`;

                const pb = document.getElementById('utilizationProgressBar');
                if (pb) {
                    pb.style.width = `${s.utilization_percentage}%`;
                    pb.className = `progress-bar ${s.utilization_percentage > 85 ? 'bg-danger' : (s.utilization_percentage > 60 ? 'bg-warning' : 'bg-success')}`;
                }
            }
        } catch (e) {
            console.error('loadStats error:', e);
        }
    }

    async function loadZones() {
        try {
            const res = await fetch('/api/parking/zones');
            const data = await res.json();
            if (data.status === 'success') {
                const z = data.zones;
                updateZoneUI('zoneA_pct', 'zoneA_occ', 'zoneA_avail', z['Zone A']);
                updateZoneUI('zoneB_pct', 'zoneB_occ', 'zoneB_avail', z['Zone B']);
                updateZoneUI('zoneC_pct', 'zoneC_occ', 'zoneC_avail', z['Zone C']);
                updateZoneUI('zoneEV_pct', 'zoneEV_occ', 'zoneEV_avail', z['Zone EV']);
            }
        } catch (e) {
            console.error('loadZones error:', e);
        }
    }

    function updateZoneUI(pctId, occId, availId, zoneData) {
        if (!zoneData) return;
        const pctEl = document.getElementById(pctId);
        const occEl = document.getElementById(occId);
        const availEl = document.getElementById(availId);
        if (pctEl) pctEl.textContent = `${zoneData.congestion_percentage}%`;
        if (occEl) occEl.textContent = `${zoneData.occupied}/${zoneData.total}`;
        if (availEl) availEl.textContent = zoneData.available;
    }

    async function loadMiniSlotGrid() {
        const container = document.getElementById('miniSlotGrid');
        if (!container) return;

        try {
            const res = await fetch('/api/parking/slots');
            const data = await res.json();
            if (data.status === 'success') {
                container.innerHTML = '';
                data.slots.forEach(slot => {
                    const col = document.createElement('div');
                    col.className = 'col-3 col-sm-2 col-md-3 col-lg-2';

                    let badgeClass = 'bg-success';
                    let statusLabel = 'Available';
                    if (slot.status === 'OCCUPIED') {
                        badgeClass = 'bg-danger';
                        statusLabel = 'Occupied';
                    } else if (slot.status === 'RESERVED') {
                        badgeClass = 'bg-primary';
                        statusLabel = 'Reserved';
                    } else if (slot.status === 'MAINTENANCE') {
                        badgeClass = 'bg-warning text-dark';
                        statusLabel = 'Unavailable';
                    }

                    col.innerHTML = `
                        <div class="p-2 rounded bg-slate-800 border border-slate-700 text-center text-truncate cursor-pointer"
                             title="${slot.slot_code} (${slot.zone}): ${statusLabel}${slot.current_vehicle_plate ? ' - ' + slot.current_vehicle_plate : ''}">
                            <div class="fw-bold font-mono fs-8 text-white">${slot.slot_code}</div>
                            <span class="badge ${badgeClass} fs-8 px-1 py-0 mt-1">${statusLabel.substring(0, 3)}</span>
                        </div>
                    `;
                    container.appendChild(col);
                });
            }
        } catch (e) {
            container.innerHTML = '<div class="col-12 text-center text-danger py-2">Error loading slots</div>';
        }
    }

    async function loadAnalyticsCharts() {
        try {
            const res = await fetch('/api/allocation/analytics');
            const data = await res.json();
            if (data.status === 'success') {
                renderHourlyChart(data.charts.hourly_activity);
                renderVehicleTypeChart(data.charts.vehicle_types);
            }
        } catch (e) {
            console.error('loadAnalyticsCharts error:', e);
        }
    }

    function renderHourlyChart(hourlyData) {
        const ctx = document.getElementById('chartHourlyEntries');
        if (!ctx) return;

        if (hourlyChartInstance) {
            hourlyChartInstance.destroy();
        }

        hourlyChartInstance = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: hourlyData.labels,
                datasets: [{
                    label: 'Vehicle Inflow',
                    data: hourlyData.data,
                    backgroundColor: 'rgba(59, 130, 246, 0.75)',
                    borderColor: '#3b82f6',
                    borderWidth: 1.5,
                    borderRadius: 6,
                }],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: {
                        grid: { color: 'rgba(255, 255, 255, 0.05)' },
                        ticks: { color: '#94a3b8', font: { family: 'JetBrains Mono', size: 10 } },
                    },
                    y: {
                        beginAtZero: true,
                        grid: { color: 'rgba(255, 255, 255, 0.05)' },
                        ticks: { color: '#94a3b8', stepSize: 1 },
                    },
                },
            },
        });
    }

    function renderVehicleTypeChart(typeData) {
        const ctx = document.getElementById('chartVehicleTypes');
        if (!ctx) return;

        if (vehicleChartInstance) {
            vehicleChartInstance.destroy();
        }

        vehicleChartInstance = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: typeData.labels,
                datasets: [{
                    data: typeData.data,
                    backgroundColor: ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4'],
                    borderWidth: 2,
                    borderColor: '#0f172a',
                }],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { color: '#cbd5e1', font: { size: 11 }, boxWidth: 12, padding: 10 },
                    },
                },
                cutout: '68%',
            },
        });
    }

    async function loadRecentLogs() {
        const tbody = document.getElementById('activityLogTableBody');
        if (!tbody) return;

        try {
            const res = await fetch('/api/allocation/logs?limit=15');
            const data = await res.json();
            if (data.status === 'success') {
                if (data.logs.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="7" class="text-center text-slate-500 py-3">No recent activities logged yet</td></tr>';
                    return;
                }

                tbody.innerHTML = data.logs.map(log => {
                    const statusBadge = log.status === 'ACTIVE'
                        ? '<span class="badge bg-success-subtle text-success border border-success-subtle">PARKED</span>'
                        : '<span class="badge bg-secondary-subtle text-slate-400">EXITED</span>';

                    const entryFormatted = log.entry_time
                        ? new Date(log.entry_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : '--';

                    return `
                        <tr>
                            <td class="font-mono text-info fw-semibold">${log.ticket_number || '--'}</td>
                            <td><span class="badge bg-slate-800 text-white font-mono">${log.slot_code}</span></td>
                            <td class="font-mono">${log.vehicle_plate}</td>
                            <td><span class="badge bg-dark border border-slate-700">${log.vehicle_type}</span></td>
                            <td>${entryFormatted}</td>
                            <td>${statusBadge}</td>
                            <td class="font-mono">${log.allocation_score !== null ? log.allocation_score : '--'}</td>
                        </tr>
                    `;
                }).join('');
            }
        } catch (e) {
            tbody.innerHTML = '<tr><td colspan="7" class="text-center text-danger py-3">Error fetching activities</td></tr>';
        }
    }

    const btnRefresh = document.getElementById('btnRefresh');
    if (btnRefresh) {
        btnRefresh.addEventListener('click', async () => {
            btnRefresh.classList.add('disabled');
            await refreshDashboard();
            btnRefresh.classList.remove('disabled');
            if (window.showToast) window.showToast('Dashboard synchronized with database!');
        });
    }

    const btnRunCVSync = document.getElementById('btnRunCVSync');
    if (btnRunCVSync) {
        btnRunCVSync.addEventListener('click', async () => {
            btnRunCVSync.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Processing...';
            btnRunCVSync.classList.add('disabled');
            try {
                const res = await fetch('/api/cv/process-image?sync_db=true', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ sample_name: 'sample_parking_lot_day.jpg' }),
                });
                const d = await res.json();
                if (d.status === 'success') {
                    if (window.showToast) window.showToast(`CV Scan Complete: Detected ${d.stats.vehicles_detected} vehicles, updated ${d.stats.occupied_count} occupied bays!`);
                    await refreshDashboard();
                    if (window.syncNavbarStats) window.syncNavbarStats();
                } else if (window.showToast) {
                    window.showToast(d.message || 'CV scan failed', 'error');
                }
            } catch (err) {
                if (window.showToast) window.showToast('Failed to run CV scan', 'error');
            } finally {
                btnRunCVSync.innerHTML = '<i class="fa-solid fa-camera"></i> <span>Run CV Scan</span>';
                btnRunCVSync.classList.remove('disabled');
            }
        });
    }

    const btnConfirmReset = document.getElementById('btnConfirmReset');
    if (btnConfirmReset) {
        btnConfirmReset.addEventListener('click', async () => {
            try {
                const res = await fetch('/api/parking/reset', { method: 'POST' });
                const d = await res.json();
                if (d.status === 'success') {
                    if (window.showToast) window.showToast('System reset to baseline layout!');
                    await refreshDashboard();
                    if (window.syncNavbarStats) window.syncNavbarStats();
                }
            } catch (err) {
                if (window.showToast) window.showToast('Reset failed', 'error');
            }
        });
    }

    refreshDashboard();
    setInterval(refreshDashboard, 12000);
});
