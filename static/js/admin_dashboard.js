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
                updateZoneUI('zoneA_pct', 'zoneA_occ', 'zoneA_avail', 'zoneA_bar', z['Zone A']);
                updateZoneUI('zoneB_pct', 'zoneB_occ', 'zoneB_avail', 'zoneB_bar', z['Zone B']);
                updateZoneUI('zoneC_pct', 'zoneC_occ', 'zoneC_avail', 'zoneC_bar', z['Zone C']);
                updateZoneUI('zoneEV_pct', 'zoneEV_occ', 'zoneEV_avail', 'zoneEV_bar', z['Zone EV']);
            }
        } catch (e) {
            console.error('loadZones error:', e);
        }
    }

    function updateZoneUI(pctId, occId, availId, barId, zoneData) {
        if (!zoneData) return;
        const pctEl = document.getElementById(pctId);
        const occEl = document.getElementById(occId);
        const availEl = document.getElementById(availId);
        const barEl = document.getElementById(barId);
        if (pctEl) pctEl.textContent = `${zoneData.congestion_percentage}%`;
        if (occEl) occEl.textContent = `${zoneData.occupied}/${zoneData.total}`;
        if (availEl) availEl.textContent = zoneData.available;
        if (barEl) barEl.style.width = `${zoneData.congestion_percentage}%`;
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
                    col.className = 'col-4 col-sm-3 col-md-2 col-lg-3';

                    let stateClass = 'bay-available';
                    let textClass = 'text-success';
                    let statusLabel = 'Free';
                    if (slot.status === 'OCCUPIED') {
                        stateClass = 'bay-occupied';
                        textClass = 'text-danger';
                        statusLabel = slot.current_vehicle_plate || 'Full';
                    } else if (slot.status === 'RESERVED') {
                        stateClass = 'bay-reserved';
                        textClass = 'text-primary';
                        statusLabel = 'Hold';
                    } else if (slot.status === 'MAINTENANCE') {
                        stateClass = 'bay-maint';
                        textClass = 'text-warning';
                        statusLabel = 'Maint';
                    }

                    col.innerHTML = `
                        <a href="/parking-layout" class="text-decoration-none d-block bay-tile ${stateClass}"
                           title="${slot.slot_code} (${slot.zone} · ${slot.slot_type}): ${slot.status}${slot.current_vehicle_plate ? ' - ' + slot.current_vehicle_plate : ''}">
                            <div class="fw-semibold font-mono fs-8 text-white">${slot.slot_code}</div>
                            <div class="fs-8 ${textClass} text-truncate">${statusLabel}</div>
                        </a>
                    `;
                    container.appendChild(col);
                });
            }
        } catch (e) {
            container.innerHTML = '<div class="col-12 text-center text-danger py-2">Error loading bays</div>';
        }
    }

    async function loadAnalyticsCharts() {
        try {
            const res = await fetch('/api/allocation/analytics');
            const data = await res.json();
            if (data.status === 'success') {
                const m = data.metrics;
                const revEl = document.getElementById('statTotalRevenue');
                const compEl = document.getElementById('statCompletedCount');
                if (revEl) revEl.textContent = `₹${Number(m.total_revenue || 0).toFixed(0)}`;
                if (compEl) compEl.textContent = `${m.completed_allocations} exits · ${m.active_allocations} active`;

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

        if (hourlyChartInstance) hourlyChartInstance.destroy();

        hourlyChartInstance = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: hourlyData.labels,
                datasets: [{
                    label: 'Entries',
                    data: hourlyData.data,
                    backgroundColor: 'rgba(37, 99, 235, 0.75)',
                    borderColor: '#3b82f6',
                    borderWidth: 1,
                    borderRadius: 4,
                }],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: {
                        grid: { color: 'rgba(255, 255, 255, 0.04)' },
                        ticks: { color: '#8b9bb0', font: { family: 'JetBrains Mono', size: 10 } },
                    },
                    y: {
                        beginAtZero: true,
                        grid: { color: 'rgba(255, 255, 255, 0.04)' },
                        ticks: { color: '#8b9bb0', stepSize: 1 },
                    },
                },
            },
        });
    }

    function renderVehicleTypeChart(typeData) {
        const ctx = document.getElementById('chartVehicleTypes');
        if (!ctx) return;

        if (vehicleChartInstance) vehicleChartInstance.destroy();

        vehicleChartInstance = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: typeData.labels,
                datasets: [{
                    data: typeData.data,
                    backgroundColor: ['#2563eb', '#16a34a', '#d97706', '#64748b', '#0891b2'],
                    borderWidth: 2,
                    borderColor: '#141b26',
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
                cutout: '66%',
            },
        });
    }

    async function loadRecentLogs() {
        const tbody = document.getElementById('activityLogTableBody');
        const label = document.getElementById('logCountLabel');
        if (!tbody) return;

        try {
            const res = await fetch('/api/allocation/logs?limit=20');
            const data = await res.json();
            if (data.status === 'success') {
                if (label) label.textContent = `${data.count} records`;
                if (data.logs.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="7" class="text-center text-slate-400 py-3">No activity logged yet</td></tr>';
                    return;
                }

                tbody.innerHTML = data.logs.map(log => {
                    const isActive = log.status === 'ACTIVE';
                    const statusBadge = isActive
                        ? '<span class="badge bg-success-subtle text-success border border-success-subtle">PARKED</span>'
                        : '<span class="badge bg-secondary-subtle text-slate-300">EXITED</span>';

                    const entryFormatted = log.entry_time
                        ? new Date(log.entry_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : '--';

                    const actionOrFee = isActive
                        ? `<button class="btn btn-outline-danger btn-sm py-0 px-2 fs-8 btn-quick-release" data-ticket="${log.ticket_number}">Check Out</button>`
                        : `<span class="font-mono text-slate-300">₹${Number(log.fee_amount || 0).toFixed(0)}</span>`;

                    return `
                        <tr>
                            <td class="font-mono text-info">${log.ticket_number || '--'}</td>
                            <td><span class="badge bg-slate-800 text-white font-mono">${log.slot_code}</span></td>
                            <td class="font-mono text-white">${log.vehicle_plate}</td>
                            <td><span class="text-slate-300">${log.vehicle_type}</span></td>
                            <td class="text-slate-400">${entryFormatted}</td>
                            <td>${statusBadge}</td>
                            <td>${actionOrFee}</td>
                        </tr>
                    `;
                }).join('');

                tbody.querySelectorAll('.btn-quick-release').forEach(btn => {
                    btn.addEventListener('click', async () => {
                        const ticket = btn.getAttribute('data-ticket');
                        btn.disabled = true;
                        try {
                            const r = await fetch('/api/allocation/release', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ ticket_number: ticket }),
                            });
                            const resData = await r.json();
                            if (resData.status === 'success') {
                                if (window.showToast) window.showToast(resData.message);
                                await refreshDashboard();
                                if (window.syncNavbarStats) window.syncNavbarStats();
                            } else if (window.showToast) {
                                window.showToast(resData.message || 'Check-out failed', 'error');
                            }
                        } catch (err) {
                            if (window.showToast) window.showToast('Check-out error', 'error');
                        }
                    });
                });
            }
        } catch (e) {
            tbody.innerHTML = '<tr><td colspan="7" class="text-center text-danger py-3">Error loading logs</td></tr>';
        }
    }

    // Quick Vehicle Check-In form directly on Dashboard
    const quickEntryForm = document.getElementById('quickEntryForm');
    if (quickEntryForm) {
        quickEntryForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const plate = document.getElementById('quickPlate').value.trim().toUpperCase();
            const driver = document.getElementById('quickDriver').value.trim() || 'Guest Driver';
            const vtype = document.getElementById('quickType').value;
            const feedback = document.getElementById('quickEntryFeedback');
            const btn = document.getElementById('btnQuickAssign');

            if (!plate) return;
            btn.disabled = true;

            try {
                const res = await fetch('/api/allocation/request', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        vehicle_plate: plate,
                        driver_name: driver,
                        vehicle_type: vtype,
                        requires_ev_charging: vtype === 'EV',
                        has_accessible_pass: vtype === 'ACCESSIBLE',
                    }),
                });
                const d = await res.json();
                if (d.status === 'success') {
                    const alloc = d.data;
                    feedback.className = 'alert alert-success fs-8 py-2 px-3 mt-3 mb-0';
                    feedback.innerHTML = `<strong>Saved:</strong> ${plate} assigned to bay <strong>${alloc.slot.slot_code}</strong> (Ticket: <code>${alloc.ticket_number}</code>)`;
                    feedback.classList.remove('d-none');
                    quickEntryForm.reset();
                    if (window.showToast) window.showToast(`Assigned bay ${alloc.slot.slot_code} to ${plate}`);
                    await refreshDashboard();
                    if (window.syncNavbarStats) window.syncNavbarStats();
                } else {
                    feedback.className = 'alert alert-danger fs-8 py-2 px-3 mt-3 mb-0';
                    feedback.textContent = d.message || 'Could not assign bay';
                    feedback.classList.remove('d-none');
                    if (window.showToast) window.showToast(d.message || 'Assignment failed', 'error');
                }
            } catch (err) {
                if (window.showToast) window.showToast('Network error saving vehicle', 'error');
            } finally {
                btn.disabled = false;
            }
        });
    }

    const btnRefresh = document.getElementById('btnRefresh');
    if (btnRefresh) {
        btnRefresh.addEventListener('click', async () => {
            btnRefresh.disabled = true;
            await refreshDashboard();
            btnRefresh.disabled = false;
            if (window.showToast) window.showToast('Dashboard refreshed');
        });
    }

    const btnRunCVSync = document.getElementById('btnRunCVSync');
    if (btnRunCVSync) {
        btnRunCVSync.addEventListener('click', async () => {
            btnRunCVSync.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Syncing...';
            btnRunCVSync.disabled = true;
            try {
                const res = await fetch('/api/cv/process-image?sync_db=true', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ sample_name: 'sample_parking_lot_day.jpg' }),
                });
                const d = await res.json();
                if (d.status === 'success') {
                    if (window.showToast) window.showToast(`Synced camera feed: ${d.stats.occupied_count} occupied bays`);
                    await refreshDashboard();
                    if (window.syncNavbarStats) window.syncNavbarStats();
                }
            } catch (err) {
                if (window.showToast) window.showToast('Camera sync failed', 'error');
            } finally {
                btnRunCVSync.innerHTML = '<i class="fa-solid fa-camera"></i> <span>Sync Camera Feed</span>';
                btnRunCVSync.disabled = false;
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
                    if (window.showToast) window.showToast('Parking data reset to baseline');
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
