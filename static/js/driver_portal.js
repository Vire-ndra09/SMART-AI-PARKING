document.addEventListener('DOMContentLoaded', () => {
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
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Optimizing Space Allocation...';
            btn.classList.add('disabled');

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
                    displayDigitalPass(currentTicket);

                    if (window.showToast) {
                        window.showToast(`Allocated Bay ${currentTicket.slot.slot_code}! Digital pass generated.`);
                    }
                    if (window.syncNavbarStats) window.syncNavbarStats();
                    updateKioskCounters();
                    document.getElementById('tabPass-tab').click();
                } else if (window.showToast) {
                    window.showToast(data.message || 'No space available', 'error');
                }
            } catch (err) {
                if (window.showToast) window.showToast('Allocation request failed', 'error');
            } finally {
                btn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> <span>Find &amp; Allocate Best Parking Bay</span>';
                btn.classList.remove('disabled');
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
                const inTopLeft = r < 3 && c < 3;
                const inTopRight = r < 3 && c > 5;
                const inBottomLeft = r > 5 && c < 3;
                if (inTopLeft || inTopRight || inBottomLeft) continue;

                hash ^= (r * 31 + c * 17);
                hash = Math.imul(hash, 16777619);
                if ((hash >>> 0) % 2 === 0) {
                    const x = 10 + c * 9;
                    const y = 10 + r * 9;
                    rects.push(`<rect x="${x}" y="${y}" width="7" height="7" fill="#000000"/>`);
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
                <strong class="text-white">Step 1: Enter Main Inflow Barrier</strong>
                <p class="fs-8 text-slate-400 mb-0">Proceed through Entrance Gate on West perimeter. Barrier opens via AI recognition.</p>
            </div>
            <div class="mb-3 position-relative ps-3">
                <span class="position-absolute top-0 start-0 translate-middle-x p-1 bg-info rounded-circle"></span>
                <strong class="text-white">Step 2: Follow Yellow Drive Lane</strong>
                <p class="fs-8 text-slate-400 mb-0">Drive straight along Central Aisle for approximately ${Math.max(5, Math.round(dist * 0.7))} meters.</p>
            </div>
            <div class="mb-3 position-relative ps-3">
                <span class="position-absolute top-0 start-0 translate-middle-x p-1 bg-warning rounded-circle"></span>
                <strong class="text-white">Step 3: Turn ${directionTurn} into ${slot.zone}</strong>
                <p class="fs-8 text-slate-400 mb-0">Follow overhead LED guidance signage displaying <code>[${slot.slot_code}]</code>.</p>
            </div>
            <div class="position-relative ps-3">
                <span class="position-absolute top-0 start-0 translate-middle-x p-1 bg-success rounded-circle"></span>
                <strong class="text-success">Step 4: Park in Bay ${slot.slot_code}</strong>
                <p class="fs-8 text-slate-400 mb-0">Bay is reserved for ${slot.current_vehicle_plate}. Pull forward to wheel stopper.</p>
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

            btnPayAndRelease.classList.add('disabled');
            btnPayAndRelease.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Processing Payment...';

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
                    document.getElementById('checkoutSuccessMsg').textContent = `${d.message} Exit barrier opened. Have a safe journey!`;

                    document.getElementById('ticketContainer').classList.add('d-none');
                    document.getElementById('noPassPrompt').classList.remove('d-none');
                    currentTicket = null;

                    if (window.showToast) window.showToast('Payment processed & slot released!');
                    if (window.syncNavbarStats) window.syncNavbarStats();
                    updateKioskCounters();
                } else if (window.showToast) {
                    window.showToast(d.message || 'Checkout failed', 'error');
                }
            } catch (err) {
                if (window.showToast) window.showToast('Checkout error', 'error');
            } finally {
                btnPayAndRelease.classList.remove('disabled');
                btnPayAndRelease.innerHTML = '<i class="fa-solid fa-circle-check"></i> <span>Confirm Payment &amp; Open Exit Barrier</span>';
            }
        });
    }

    updateKioskCounters();
    setInterval(updateKioskCounters, 10000);
});
