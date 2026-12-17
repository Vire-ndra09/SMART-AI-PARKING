document.addEventListener('DOMContentLoaded', () => {
    const STORAGE_KEY = 'parkgrid_active_ticket';
    let currentTicket = null;

    async function updateKioskCounters() {
        try {
            const res = await fetch('/api/parking/stats');
            const data = await res.json();
            if (data.status === 'success') {
                document.getElementById('kioskAvailCount').textContent = data.stats.available_spaces;
                document.getElementById('kioskOccCount').textContent = data.stats.occupied_spaces;
            }
        } catch (e) {
            console.error('Kiosk stats error:', e);
        }
    }

    async function loadActiveParkedVehicles() {
        const tbody = document.getElementById('activeParkedTableBody');
        if (!tbody) return;

        try {
            const res = await fetch('/api/allocation/logs?status=ACTIVE&limit=20');
            const data = await res.json();
            if (data.status !== 'success') return;

            if (data.logs.length === 0) {
                tbody.innerHTML = '<tr><td colspan="5" class="text-center text-slate-400 py-3">No active parked vehicles</td></tr>';
                // Clear stale localStorage ticket if DB has none
                localStorage.removeItem(STORAGE_KEY);
                return;
            }

            tbody.innerHTML = data.logs.map(log => `
                <tr>
                    <td class="font-mono text-info">${log.ticket_number}</td>
                    <td><span class="badge bg-slate-800 text-white font-mono">${log.slot_code}</span></td>
                    <td class="font-mono text-white">${log.vehicle_plate}</td>
                    <td class="text-slate-300">${log.driver_name || 'Guest'}</td>
                    <td>
                        <button class="btn btn-outline-primary btn-sm py-0 px-2 fs-8 btn-select-checkout" data-ticket="${log.ticket_number}">
                            Select
                        </button>
                    </td>
                </tr>
            `).join('');

            tbody.querySelectorAll('.btn-select-checkout').forEach(btn => {
                btn.addEventListener('click', () => {
                    const ticket = btn.getAttribute('data-ticket');
                    document.getElementById('checkoutLookupKey').value = ticket;
                    lookupBill();
                });
            });

            // Restore saved pass if still active in DB
            const savedRaw = localStorage.getItem(STORAGE_KEY);
            if (savedRaw) {
                try {
                    const saved = JSON.parse(savedRaw);
                    const stillActive = data.logs.some(l => l.ticket_number === saved.ticket_number);
                    if (stillActive) {
                        currentTicket = saved;
                        displayDigitalPass(saved);
                    } else {
                        localStorage.removeItem(STORAGE_KEY);
                    }
                } catch (_) {
                    localStorage.removeItem(STORAGE_KEY);
                }
            }
        } catch (e) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center text-danger py-3">Error loading active vehicles</td></tr>';
        }
    }

    const catRadios = document.querySelectorAll('input[name="vehicleCategory"]');
    const driverNeedsEV = document.getElementById('driverNeedsEV');
    const driverHasPRM = document.getElementById('driverHasPRM');

    catRadios.forEach(radio => {
        radio.addEventListener('change', () => {
            if (radio.checked) {
                driverNeedsEV.checked = (radio.value === 'EV');
                driverHasPRM.checked = (radio.value === 'ACCESSIBLE');
            }
        });
    });

    const driverForm = document.getElementById('driverRequestForm');
    if (driverForm) {
        driverForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const errBox = document.getElementById('driverBookingError');
            if (errBox) errBox.classList.add('d-none');

            const plate = document.getElementById('driverPlate').value.trim().toUpperCase();
            const name = document.getElementById('driverName').value.trim() || 'Guest Driver';
            const selectedCat = document.querySelector('input[name="vehicleCategory"]:checked').value;
            const needsEV = driverNeedsEV.checked;
            const hasPRM = driverHasPRM.checked;

            if (!plate) {
                if (window.showToast) window.showToast('Please enter a valid vehicle plate', 'warning');
                return;
            }

            const btn = document.getElementById('btnRequestSlotDriver');
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-1"></i> Allocating...';
            btn.disabled = true;

            try {
                const res = await fetch('/api/allocation/request', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        vehicle_plate: plate,
                        driver_name: name,
                        vehicle_type: selectedCat,
                        requires_ev_charging: needsEV,
                        has_accessible_pass: hasPRM,
                    }),
                });
                const data = await res.json();

                if (data.status === 'success') {
                    currentTicket = data.data;
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(currentTicket));
                    displayDigitalPass(currentTicket);

                    if (window.showToast) {
                        window.showToast(`Allocated Bay ${currentTicket.slot.slot_code} to ${plate}`);
                    }
                    if (window.syncNavbarStats) window.syncNavbarStats();
                    updateKioskCounters();
                    loadActiveParkedVehicles();
                    document.getElementById('tabPass-tab').click();
                } else {
                    if (errBox) {
                        errBox.textContent = data.message || 'Allocation failed';
                        errBox.classList.remove('d-none');
                    }
                    if (window.showToast) window.showToast(data.message || 'No space available', 'error');
                }
            } catch (err) {
                if (window.showToast) window.showToast('Allocation request failed', 'error');
            } finally {
                btn.innerHTML = '<i class="fa-solid fa-check me-1"></i> Allocate Parking Bay';
                btn.disabled = false;
            }
        });
    }

    function renderDeterministicQR(svgEl, seedText) {
        if (!svgEl) return;
        let hash = 2166136261;
        for (let i = 0; i < seedText.length; i++) {
            hash ^= seedText.charCodeAt(i);
            hash = Math.imul(hash, 16777619);
        }

        const rects = [
            '<rect width="100" height="100" fill="#ffffff"/>',
            '<rect x="5" y="5" width="24" height="24" fill="#000000"/><rect x="9" y="9" width="16" height="16" fill="#ffffff"/><rect x="13" y="13" width="8" height="8" fill="#000000"/>',
            '<rect x="71" y="5" width="24" height="24" fill="#000000"/><rect x="75" y="9" width="16" height="16" fill="#ffffff"/><rect x="79" y="13" width="8" height="8" fill="#000000"/>',
            '<rect x="5" y="71" width="24" height="24" fill="#000000"/><rect x="9" y="75" width="16" height="16" fill="#ffffff"/><rect x="13" y="79" width="8" height="8" fill="#000000"/>',
        ];

        for (let r = 0; r < 9; r++) {
            for (let c = 0; c < 9; c++) {
                if ((r < 3 && c < 3) || (r < 3 && c > 5) || (r > 5 && c < 3)) continue;
                hash ^= (r * 31 + c * 17);
                hash = Math.imul(hash, 16777619);
                if ((hash >>> 0) % 2 === 0) {
                    rects.push(`<rect x="${10 + c * 9}" y="${10 + r * 9}" width="7" height="7" fill="#000000"/>`);
                }
            }
        }
        svgEl.innerHTML = rects.join('');
    }

    function displayDigitalPass(ticketData) {
        const noPassPrompt = document.getElementById('noPassPrompt');
        const ticketContainer = document.getElementById('ticketContainer');
        if (!ticketContainer) return;

        noPassPrompt.classList.add('d-none');
        ticketContainer.classList.remove('d-none');

        const slot = ticketData.slot;
        document.getElementById('ticketNumberDisp').textContent = ticketData.ticket_number;
        document.getElementById('ticketSlotCode').textContent = slot.slot_code;
        document.getElementById('ticketSlotZone').textContent = slot.zone;
        document.getElementById('ticketPlateDisp').textContent = slot.current_vehicle_plate || '--';
        document.getElementById('ticketTypeDisp').textContent = slot.slot_type;
        document.getElementById('ticketEntryTimeDisp').textContent = new Date(ticketData.entry_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        renderDeterministicQR(document.getElementById('ticketQRCodeSvg'), `${ticketData.ticket_number}:${slot.slot_code}`);

        let rate = '₹20 / hr';
        if (slot.slot_type === 'EV') rate = '₹30 / hr';
        else if (slot.slot_type === 'ACCESSIBLE') rate = '₹15 / hr';
        else if (slot.slot_type === 'MOTORCYCLE') rate = '₹10 / hr';
        else if (slot.slot_type === 'VIP') rate = '₹50 / hr';
        document.getElementById('ticketRateDisp').textContent = rate;

        const guidanceContainer = document.getElementById('guidanceSteps');
        const dist = slot.distance_from_entrance;
        const directionTurn = slot.zone.includes('Zone A') || slot.zone.includes('Zone B') ? 'LEFT' : 'RIGHT';

        guidanceContainer.innerHTML = `
            <div class="mb-3 position-relative ps-3">
                <span class="position-absolute top-0 start-0 translate-middle-x p-1 bg-primary rounded-circle"></span>
                <strong class="text-white">Step 1: Enter Main Gate</strong>
                <p class="fs-8 text-slate-400 mb-0">Proceed through West Entrance Barrier.</p>
            </div>
            <div class="mb-3 position-relative ps-3">
                <span class="position-absolute top-0 start-0 translate-middle-x p-1 bg-info rounded-circle"></span>
                <strong class="text-white">Step 2: Central Drive Aisle</strong>
                <p class="fs-8 text-slate-400 mb-0">Continue straight for ~${Math.max(5, Math.round(dist * 0.7))} meters.</p>
            </div>
            <div class="mb-3 position-relative ps-3">
                <span class="position-absolute top-0 start-0 translate-middle-x p-1 bg-warning rounded-circle"></span>
                <strong class="text-white">Step 3: Turn ${directionTurn} into ${slot.zone}</strong>
                <p class="fs-8 text-slate-400 mb-0">Follow bay signage to <code>${slot.slot_code}</code>.</p>
            </div>
            <div class="position-relative ps-3">
                <span class="position-absolute top-0 start-0 translate-middle-x p-1 bg-success rounded-circle"></span>
                <strong class="text-success">Step 4: Park in Bay ${slot.slot_code}</strong>
                <p class="fs-8 text-slate-400 mb-0">Reserved for ${slot.current_vehicle_plate}.</p>
            </div>
        `;

        const checkoutLookup = document.getElementById('checkoutLookupKey');
        if (checkoutLookup) checkoutLookup.value = ticketData.ticket_number;
    }

    const btnQuickExitFromPass = document.getElementById('btnQuickExitFromPass');
    if (btnQuickExitFromPass) {
        btnQuickExitFromPass.addEventListener('click', () => {
            document.getElementById('tabExit-tab').click();
            lookupBill();
        });
    }

    const btnLookupBill = document.getElementById('btnLookupBill');
    if (btnLookupBill) {
        btnLookupBill.addEventListener('click', lookupBill);
    }

    async function lookupBill() {
        const key = document.getElementById('checkoutLookupKey').value.trim();
        if (!key) {
            if (window.showToast) window.showToast('Please enter ticket number or license plate', 'warning');
            return;
        }

        const invoiceCard = document.getElementById('checkoutInvoiceCard');
        const notice = document.getElementById('checkoutSuccessNotice');
        notice.classList.add('d-none');

        try {
            const res = await fetch(`/api/allocation/lookup?key=${encodeURIComponent(key)}`);
            const d = await res.json();
            if (d.status !== 'success') {
                invoiceCard.classList.add('d-none');
                if (window.showToast) window.showToast(d.message || 'No active parking session found', 'warning');
                return;
            }

            const bill = d.data;
            invoiceCard.classList.remove('d-none');
            document.getElementById('invTicketNo').textContent = bill.ticket_number;
            document.getElementById('invSlotCode').textContent = bill.slot_code;
            document.getElementById('invPlate').textContent = bill.vehicle_plate;
            document.getElementById('invEntry').textContent = new Date(bill.entry_time).toLocaleTimeString();
            document.getElementById('invExit').textContent = new Date(bill.exit_time).toLocaleTimeString();
            document.getElementById('invDuration').textContent = `${bill.duration_minutes} minutes`;
            document.getElementById('invTotalAmount').textContent = `₹${Number(bill.fee_amount).toFixed(2)}`;
        } catch (err) {
            if (window.showToast) window.showToast('Failed to fetch bill details', 'error');
        }
    }

    const btnPayAndRelease = document.getElementById('btnPayAndRelease');
    if (btnPayAndRelease) {
        btnPayAndRelease.addEventListener('click', async () => {
            const key = document.getElementById('checkoutLookupKey').value.trim();
            if (!key) return;

            btnPayAndRelease.disabled = true;
            btnPayAndRelease.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-1"></i> Processing...';

            try {
                const res = await fetch('/api/allocation/release', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ticket_number: key, vehicle_plate: key }),
                });
                const d = await res.json();

                if (d.status === 'success') {
                    document.getElementById('checkoutInvoiceCard').classList.add('d-none');
                    const notice = document.getElementById('checkoutSuccessNotice');
                    notice.classList.remove('d-none');
                    document.getElementById('checkoutSuccessMsg').textContent = d.message;

                    document.getElementById('ticketContainer').classList.add('d-none');
                    document.getElementById('noPassPrompt').classList.remove('d-none');
                    localStorage.removeItem(STORAGE_KEY);
                    currentTicket = null;

                    if (window.showToast) window.showToast('Payment processed & bay released');
                    if (window.syncNavbarStats) window.syncNavbarStats();
                    updateKioskCounters();
                    loadActiveParkedVehicles();
                } else if (window.showToast) {
                    window.showToast(d.message || 'Checkout failed', 'error');
                }
            } catch (err) {
                if (window.showToast) window.showToast('Checkout error', 'error');
            } finally {
                btnPayAndRelease.disabled = false;
                btnPayAndRelease.innerHTML = '<i class="fa-solid fa-circle-check me-1"></i> Confirm Payment &amp; Release Bay';
            }
        });
    }

    updateKioskCounters();
    loadActiveParkedVehicles();
    setInterval(updateKioskCounters, 10000);
});
