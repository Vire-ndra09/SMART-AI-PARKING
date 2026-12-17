document.addEventListener('DOMContentLoaded', () => {
    const sliderW1 = document.getElementById('sliderW1');
    const sliderW2 = document.getElementById('sliderW2');
    const sliderW3 = document.getElementById('sliderW3');
    const valW1 = document.getElementById('valW1');
    const valW2 = document.getElementById('valW2');
    const valW3 = document.getElementById('valW3');

    [[sliderW1, valW1], [sliderW2, valW2], [sliderW3, valW3]].forEach(([slider, label]) => {
        if (slider && label) {
            slider.addEventListener('input', () => {
                label.textContent = parseFloat(slider.value).toFixed(2);
            });
        }
    });

    const selectVehicleType = document.getElementById('selectVehicleType');
    const checkNeedsEV = document.getElementById('checkNeedsEV');
    const checkHasAccessiblePass = document.getElementById('checkHasAccessiblePass');

    if (selectVehicleType) {
        selectVehicleType.addEventListener('change', () => {
            const vt = selectVehicleType.value;
            if (checkNeedsEV) checkNeedsEV.checked = (vt === 'EV');
            if (checkHasAccessiblePass) checkHasAccessiblePass.checked = (vt === 'ACCESSIBLE');
            runEvaluation(false);
        });
    }

    function getRequestPayload() {
        return {
            vehicle_plate: document.getElementById('inputVehiclePlate').value.trim().toUpperCase(),
            driver_name: document.getElementById('inputDriverName').value.trim() || 'Guest Driver',
            vehicle_type: document.getElementById('selectVehicleType').value,
            requires_ev_charging: document.getElementById('checkNeedsEV').checked,
            has_accessible_pass: document.getElementById('checkHasAccessiblePass').checked,
            preferred_zone: document.getElementById('selectPreferredZone').value,
            w_distance: parseFloat(sliderW1.value),
            w_congestion: parseFloat(sliderW2.value),
            w_priority: parseFloat(sliderW3.value),
        };
    }

    async function runEvaluation(showToastAlert = true) {
        const payload = getRequestPayload();
        try {
            const res = await fetch('/api/allocation/evaluate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            const data = await res.json();

            if (data.status === 'success') {
                renderRecommendation(data.recommended_slot, data.candidates.slice(1, 4));
                renderCandidatesTable(data.candidates);
                if (showToastAlert && window.showToast) {
                    window.showToast(`Evaluated ${data.candidates_count} available slots! Optimal bay: ${data.recommended_slot ? data.recommended_slot.slot_code : 'None'}`);
                }
            } else {
                renderEmptyState(data.message);
                if (showToastAlert && window.showToast) {
                    window.showToast(data.message || 'No slots available', 'warning');
                }
            }
        } catch (e) {
            console.error('Evaluation error:', e);
        }
    }

    async function executeAllocation() {
        const payload = getRequestPayload();
        if (!payload.vehicle_plate) {
            if (window.showToast) window.showToast('Please enter a vehicle license plate', 'warning');
            return;
        }

        try {
            const res = await fetch('/api/allocation/request', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            const data = await res.json();

            if (data.status === 'success') {
                const alloc = data.data;
                renderRecommendation({
                    slot_code: alloc.slot.slot_code,
                    zone: alloc.slot.zone,
                    total_score: alloc.total_score,
                    breakdown: alloc.breakdown,
                    explanation: alloc.explanation,
                }, alloc.alternatives || []);

                if (window.showToast) {
                    window.showToast(`Success! Assigned ${alloc.slot.slot_code} (Ticket: ${alloc.ticket_number})`);
                }
                if (window.syncNavbarStats) window.syncNavbarStats();
                await runEvaluation(false);
            } else if (window.showToast) {
                window.showToast(data.message || 'Allocation failed', 'error');
            }
        } catch (e) {
            console.error('Allocation execute error:', e);
        }
    }

    function renderRecommendation(best, alternatives = []) {
        if (!best) {
            renderEmptyState('No available spaces match the given criteria.');
            return;
        }

        document.getElementById('dispSlotCode').textContent = best.slot_code;
        document.getElementById('dispSlotZone').textContent = best.zone;
        document.getElementById('badgeBestScore').textContent = `Final Score: ${best.total_score}`;

        const bd = best.breakdown;
        document.getElementById('dispScoreDist').textContent = bd.weighted_distance.toFixed(2);
        document.getElementById('dispDistMeters').textContent = `${bd.raw_distance_meters}m`;
        document.getElementById('dispScoreCong').textContent = bd.weighted_congestion.toFixed(2);
        document.getElementById('dispCongPct').textContent = `${bd.zone_congestion_pct}%`;
        document.getElementById('dispScorePrio').textContent = bd.weighted_priority.toFixed(2);

        document.getElementById('dispExplanation').innerHTML = `
            <i class="fa-solid fa-circle-check text-success me-1"></i>
            <strong>Recommendation Reason:</strong> ${best.explanation}
        `;

        const altContainer = document.getElementById('dispAlternativesList');
        if (alternatives && alternatives.length > 0) {
            altContainer.innerHTML = alternatives.map(a => {
                const dist = a.distance ?? (a.breakdown ? a.breakdown.raw_distance_meters : a.distance_m);
                return `<span class="badge bg-slate-800 text-info font-mono me-1">${a.slot_code} (${a.zone}, ${dist}m, Score: ${a.total_score})</span>`;
            }).join(' ');
        } else {
            altContainer.textContent = 'None (optimal candidate selected)';
        }
    }

    function renderEmptyState(msg) {
        document.getElementById('dispSlotCode').textContent = 'None';
        document.getElementById('dispSlotZone').textContent = 'No Space';
        document.getElementById('badgeBestScore').textContent = 'Score: N/A';
        document.getElementById('dispExplanation').textContent = msg || 'No available slots meet the constraints.';
        document.getElementById('rankedCandidatesTableBody').innerHTML = `
            <tr><td colspan="8" class="text-center text-slate-500 py-3">${msg || 'No slots available'}</td></tr>
        `;
    }

    function renderCandidatesTable(candidates) {
        const tbody = document.getElementById('rankedCandidatesTableBody');
        if (!tbody) return;

        if (!candidates || candidates.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" class="text-center text-slate-500 py-3">No available slots to rank</td></tr>';
            return;
        }

        tbody.innerHTML = candidates.map((c, idx) => {
            const isRank1 = idx === 0;
            const rankBadge = isRank1
                ? '<span class="badge bg-success font-mono">#1 BEST</span>'
                : `<span class="badge bg-slate-800 text-slate-300 font-mono">#${idx + 1}</span>`;

            const bd = c.breakdown;
            return `
                <tr class="${isRank1 ? 'table-active border-start border-3 border-success' : ''}">
                    <td>${rankBadge}</td>
                    <td class="font-mono fw-bold text-white">${c.slot_code}</td>
                    <td>${c.zone}</td>
                    <td><span class="badge bg-dark border border-slate-700">${c.slot_type}</span></td>
                    <td class="font-mono">${bd.raw_distance_meters}m <span class="text-slate-500 fs-8">(${bd.weighted_distance.toFixed(1)})</span></td>
                    <td class="font-mono">${bd.zone_congestion_pct}% <span class="text-slate-500 fs-8">(${bd.weighted_congestion.toFixed(1)})</span></td>
                    <td class="font-mono">${bd.priority_penalty_score} <span class="text-slate-500 fs-8">(${bd.weighted_priority.toFixed(1)})</span></td>
                    <td class="font-mono fw-bold text-info">${c.total_score.toFixed(2)}</td>
                </tr>
            `;
        }).join('');
    }

    const btnReleaseSlot = document.getElementById('btnReleaseSlot');
    if (btnReleaseSlot) {
        btnReleaseSlot.addEventListener('click', async () => {
            const key = document.getElementById('inputReleaseKey').value.trim();
            const alertBox = document.getElementById('releaseResultAlert');
            if (!key) {
                if (window.showToast) window.showToast('Enter ticket number or plate to release', 'warning');
                return;
            }

            try {
                const res = await fetch('/api/allocation/release', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ticket_number: key, vehicle_plate: key }),
                });
                const d = await res.json();

                if (d.status === 'success') {
                    alertBox.className = 'alert alert-success fs-8 py-2 px-3 mb-0';
                    alertBox.textContent = d.message;
                    alertBox.classList.remove('d-none');
                    if (window.showToast) window.showToast(d.message);
                    if (window.syncNavbarStats) window.syncNavbarStats();
                    document.getElementById('inputReleaseKey').value = '';
                    await runEvaluation(false);
                } else {
                    alertBox.className = 'alert alert-danger fs-8 py-2 px-3 mb-0';
                    alertBox.textContent = d.message || 'Release failed';
                    alertBox.classList.remove('d-none');
                }
            } catch (e) {
                if (window.showToast) window.showToast('Failed to release slot', 'error');
            }
        });
    }

    document.getElementById('btnPreviewEvaluation').addEventListener('click', () => runEvaluation(true));
    document.getElementById('btnExecuteAllocation').addEventListener('click', executeAllocation);

    runEvaluation(false);
});
