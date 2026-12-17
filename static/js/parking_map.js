document.addEventListener('DOMContentLoaded', () => {
    let allSlots = [];
    let currentFilter = 'ALL';
    const svgGroup = document.getElementById('svgSlotsGroup');
    const slotTableBody = document.getElementById('slotTableBody');
    const inputSearchSlot = document.getElementById('inputSearchSlot');
    const slotModal = new bootstrap.Modal(document.getElementById('slotModal'));

    async function fetchSlots() {
        try {
            const res = await fetch('/api/parking/slots');
            const data = await res.json();
            if (data.status === 'success') {
                allSlots = data.slots;
                document.getElementById('countAll').textContent = allSlots.length;
                renderFloorplan();
                renderTable();
            }
        } catch (e) {
            console.error('fetchSlots error:', e);
        }
    }

    function renderFloorplan() {
        if (!svgGroup) return;
        svgGroup.innerHTML = '';

        const filtered = filterSlotsList(allSlots);

        allSlots.forEach(slot => {
            const isDimmed = !filtered.some(f => f.slot_code === slot.slot_code);

            let fillColor = 'rgba(16, 185, 129, 0.2)';
            let strokeColor = '#10b981';
            let statusText = 'AVAIL';

            if (slot.status === 'OCCUPIED') {
                fillColor = 'rgba(239, 68, 68, 0.35)';
                strokeColor = '#ef4444';
                statusText = 'OCCUPIED';
            } else if (slot.status === 'RESERVED') {
                fillColor = 'rgba(59, 130, 246, 0.35)';
                strokeColor = '#3b82f6';
                statusText = 'RESERVED';
            } else if (slot.status === 'MAINTENANCE') {
                fillColor = 'rgba(245, 158, 11, 0.35)';
                strokeColor = '#f59e0b';
                statusText = 'MAINT';
            }

            const opacity = isDimmed ? '0.25' : '1.0';

            const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
            g.setAttribute('class', 'svg-slot-element');
            g.setAttribute('style', `cursor: pointer; opacity: ${opacity}; transition: opacity 0.2s ease;`);
            g.setAttribute('data-code', slot.slot_code);

            const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
            rect.setAttribute('x', slot.x);
            rect.setAttribute('y', slot.y);
            rect.setAttribute('width', slot.width);
            rect.setAttribute('height', slot.height);
            rect.setAttribute('fill', fillColor);
            rect.setAttribute('stroke', strokeColor);
            rect.setAttribute('stroke-width', '2.5');
            rect.setAttribute('rx', '4');
            g.appendChild(rect);

            const stopper = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
            const stopperY = slot.y > 300 ? slot.y + slot.height - 14 : slot.y + 10;
            stopper.setAttribute('x', slot.x + 10);
            stopper.setAttribute('y', stopperY);
            stopper.setAttribute('width', slot.width - 20);
            stopper.setAttribute('height', '5');
            stopper.setAttribute('fill', '#475569');
            stopper.setAttribute('rx', '2');
            g.appendChild(stopper);

            const textCode = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            textCode.setAttribute('x', slot.x + slot.width / 2);
            textCode.setAttribute('y', slot.y + 35);
            textCode.setAttribute('fill', '#ffffff');
            textCode.setAttribute('font-size', '15');
            textCode.setAttribute('font-family', "'JetBrains Mono', monospace");
            textCode.setAttribute('font-weight', 'bold');
            textCode.setAttribute('text-anchor', 'middle');
            textCode.textContent = slot.slot_code;
            g.appendChild(textCode);

            const textStatus = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            textStatus.setAttribute('x', slot.x + slot.width / 2);
            textStatus.setAttribute('y', slot.y + 60);
            textStatus.setAttribute('fill', strokeColor);
            textStatus.setAttribute('font-size', '10');
            textStatus.setAttribute('font-family', "'Plus Jakarta Sans', sans-serif");
            textStatus.setAttribute('font-weight', '700');
            textStatus.setAttribute('text-anchor', 'middle');
            textStatus.textContent = statusText;
            g.appendChild(textStatus);

            let categoryBadge = '';
            let catColor = '#cbd5e1';
            if (slot.slot_type === 'EV') {
                categoryBadge = 'EV BAY';
                catColor = '#10b981';
            } else if (slot.slot_type === 'ACCESSIBLE') {
                categoryBadge = 'PRM';
                catColor = '#38bdf8';
            } else if (slot.slot_type === 'MOTORCYCLE') {
                categoryBadge = 'BIKE';
                catColor = '#f59e0b';
            } else if (slot.slot_type === 'VIP') {
                categoryBadge = 'VIP';
                catColor = '#fbbf24';
            }

            if (categoryBadge) {
                const textCat = document.createElementNS('http://www.w3.org/2000/svg', 'text');
                textCat.setAttribute('x', slot.x + slot.width / 2);
                textCat.setAttribute('y', slot.y + slot.height - 25);
                textCat.setAttribute('fill', catColor);
                textCat.setAttribute('font-size', '9');
                textCat.setAttribute('font-family', "'JetBrains Mono', monospace");
                textCat.setAttribute('font-weight', 'bold');
                textCat.setAttribute('text-anchor', 'middle');
                textCat.textContent = categoryBadge;
                g.appendChild(textCat);
            }

            if (slot.status === 'OCCUPIED' && slot.current_vehicle_plate) {
                const textPlate = document.createElementNS('http://www.w3.org/2000/svg', 'text');
                textPlate.setAttribute('x', slot.x + slot.width / 2);
                textPlate.setAttribute('y', slot.y + 90);
                textPlate.setAttribute('fill', '#fca5a5');
                textPlate.setAttribute('font-size', '9');
                textPlate.setAttribute('font-family', "'JetBrains Mono', monospace");
                textPlate.setAttribute('font-weight', 'bold');
                textPlate.setAttribute('text-anchor', 'middle');
                textPlate.textContent = slot.current_vehicle_plate;
                g.appendChild(textPlate);
            }

            const textDist = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            textDist.setAttribute('x', slot.x + slot.width / 2);
            textDist.setAttribute('y', slot.y + slot.height - 8);
            textDist.setAttribute('fill', '#64748b');
            textDist.setAttribute('font-size', '8');
            textDist.setAttribute('font-family', "'JetBrains Mono', monospace");
            textDist.setAttribute('text-anchor', 'middle');
            textDist.textContent = `${slot.distance_from_entrance}m`;
            g.appendChild(textDist);

            g.addEventListener('click', () => openSlotModal(slot));
            svgGroup.appendChild(g);
        });
    }

    function renderTable() {
        if (!slotTableBody) return;
        const filtered = filterSlotsList(allSlots);
        const search = (inputSearchSlot ? inputSearchSlot.value : '').toLowerCase().trim();

        const displayed = filtered.filter(s => {
            if (!search) return true;
            return s.slot_code.toLowerCase().includes(search)
                || s.zone.toLowerCase().includes(search)
                || (s.current_vehicle_plate && s.current_vehicle_plate.toLowerCase().includes(search));
        });

        if (displayed.length === 0) {
            slotTableBody.innerHTML = '<tr><td colspan="9" class="text-center text-slate-500 py-3">No matching parking slots found</td></tr>';
            return;
        }

        slotTableBody.innerHTML = displayed.map(s => {
            let statusBadge = '<span class="badge bg-success">AVAILABLE</span>';
            if (s.status === 'OCCUPIED') statusBadge = '<span class="badge bg-danger">OCCUPIED</span>';
            else if (s.status === 'RESERVED') statusBadge = '<span class="badge bg-primary">RESERVED</span>';
            else if (s.status === 'MAINTENANCE') statusBadge = '<span class="badge bg-warning text-dark">MAINTENANCE</span>';

            const plate = s.current_vehicle_plate ? `<strong class="text-white font-mono">${s.current_vehicle_plate}</strong>` : '<span class="text-slate-600">--</span>';
            const vtype = s.current_vehicle_type ? `<span class="badge bg-slate-800 text-slate-300 font-mono">${s.current_vehicle_type}</span>` : '<span class="text-slate-600">--</span>';
            const updated = s.last_status_change ? new Date(s.last_status_change).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--';

            return `
                <tr>
                    <td class="font-mono fw-bold text-info">${s.slot_code}</td>
                    <td>${s.zone}</td>
                    <td><span class="badge bg-dark border border-slate-700">${s.slot_type}</span></td>
                    <td class="font-mono">${s.distance_from_entrance}m</td>
                    <td>${statusBadge}</td>
                    <td>${plate}</td>
                    <td>${vtype}</td>
                    <td>${updated}</td>
                    <td>
                        <button class="btn btn-outline-light btn-sm py-0 px-2 fs-8 btn-edit-slot" data-code="${s.slot_code}">
                            <i class="fa-solid fa-pen-to-square"></i> Edit
                        </button>
                    </td>
                </tr>
            `;
        }).join('');

        document.querySelectorAll('.btn-edit-slot').forEach(btn => {
            btn.addEventListener('click', () => {
                const code = btn.getAttribute('data-code');
                const slot = allSlots.find(s => s.slot_code === code);
                if (slot) openSlotModal(slot);
            });
        });
    }

    function filterSlotsList(slots) {
        if (currentFilter === 'ALL') return slots;
        if (currentFilter === 'AVAILABLE') return slots.filter(s => s.status === 'AVAILABLE');
        if (currentFilter === 'OCCUPIED') return slots.filter(s => s.status === 'OCCUPIED');
        if (currentFilter === 'EV') return slots.filter(s => s.slot_type === 'EV');
        if (currentFilter === 'ACCESSIBLE') return slots.filter(s => s.slot_type === 'ACCESSIBLE');
        return slots;
    }

    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filter-btn').forEach(b => {
                b.classList.remove('btn-primary', 'active');
                b.classList.add('btn-outline-light');
            });
            btn.classList.remove('btn-outline-light');
            btn.classList.add('btn-primary', 'active');
            currentFilter = btn.getAttribute('data-filter');
            renderFloorplan();
            renderTable();
        });
    });

    if (inputSearchSlot) {
        inputSearchSlot.addEventListener('input', () => renderTable());
    }

    function openSlotModal(slot) {
        document.getElementById('modalSlotCode').textContent = slot.slot_code;
        document.getElementById('modalHiddenSlotCode').value = slot.slot_code;
        document.getElementById('modalSlotZone').textContent = slot.zone;
        document.getElementById('modalSlotType').textContent = slot.slot_type;
        document.getElementById('modalSlotDist').textContent = `${slot.distance_from_entrance} meters`;
        document.getElementById('modalSlotCoords').textContent = `X:${slot.x}, Y:${slot.y}, W:${slot.width}, H:${slot.height}`;

        document.getElementById('modalSelectStatus').value = slot.status;
        document.getElementById('modalInputPlate').value = slot.current_vehicle_plate || '';
        document.getElementById('modalSelectVehicleType').value = slot.current_vehicle_type || 'CAR';

        slotModal.show();
    }

    const btnSaveSlotChanges = document.getElementById('btnSaveSlotChanges');
    if (btnSaveSlotChanges) {
        btnSaveSlotChanges.addEventListener('click', async () => {
            const slotCode = document.getElementById('modalHiddenSlotCode').value;
            const newStatus = document.getElementById('modalSelectStatus').value;
            const vehiclePlate = document.getElementById('modalInputPlate').value.trim();
            const vehicleType = document.getElementById('modalSelectVehicleType').value;

            try {
                const res = await fetch(`/api/parking/slots/${slotCode}/status`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        status: newStatus,
                        vehicle_plate: vehiclePlate || null,
                        vehicle_type: vehicleType,
                    }),
                });
                const d = await res.json();
                if (d.status === 'success') {
                    slotModal.hide();
                    if (window.showToast) window.showToast(`Slot ${slotCode} updated successfully!`);
                    await fetchSlots();
                    if (window.syncNavbarStats) window.syncNavbarStats();
                } else if (window.showToast) {
                    window.showToast(d.message || 'Failed to update slot', 'error');
                }
            } catch (err) {
                if (window.showToast) window.showToast('Error updating slot', 'error');
            }
        });
    }

    const btnReloadLayout = document.getElementById('btnReloadLayout');
    if (btnReloadLayout) {
        btnReloadLayout.addEventListener('click', async () => {
            await fetchSlots();
            if (window.showToast) window.showToast('Parking layout reloaded!');
        });
    }

    const btnTriggerScan = document.getElementById('btnTriggerScan');
    if (btnTriggerScan) {
        btnTriggerScan.addEventListener('click', async () => {
            btnTriggerScan.classList.add('disabled');
            try {
                const res = await fetch('/api/cv/process-image?sync_db=true', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ sample_name: 'sample_parking_lot_day.jpg' }),
                });
                const d = await res.json();
                if (d.status === 'success') {
                    if (window.showToast) window.showToast(`Camera AI Scan complete: Synced ${d.stats.occupied_count} occupied bays!`);
                    await fetchSlots();
                    if (window.syncNavbarStats) window.syncNavbarStats();
                }
            } catch (e) {
                if (window.showToast) window.showToast('Scan failed', 'error');
            } finally {
                btnTriggerScan.classList.remove('disabled');
            }
        });
    }

    fetchSlots();
    setInterval(fetchSlots, 10000);
});
