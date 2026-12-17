document.addEventListener('DOMContentLoaded', () => {
    const rangeConfidence = document.getElementById('rangeConfidence');
    const labelConfidenceVal = document.getElementById('labelConfidenceVal');
    const btnRunInference = document.getElementById('btnRunInference');
    const cvLoadingOverlay = document.getElementById('cvLoadingOverlay');
    const processedImgOutput = document.getElementById('processedImgOutput');
    const processingStatusTag = document.getElementById('processingStatusTag');
    const btnDownloadProcessed = document.getElementById('btnDownloadProcessed');

    if (rangeConfidence && labelConfidenceVal) {
        rangeConfidence.addEventListener('input', () => {
            labelConfidenceVal.textContent = parseFloat(rangeConfidence.value).toFixed(2);
        });
    }

    async function checkCVStatus() {
        try {
            const res = await fetch('/api/cv/status');
            const data = await res.json();
            if (data.status === 'success') {
                const badge = document.getElementById('cvModelStatusBadge');
                if (badge) {
                    badge.innerHTML = `
                        <span class="status-pulse-dot bg-success"></span>
                        <span>Model: <strong class="text-info">${data.model_name}</strong></span>
                    `;
                }
            }
        } catch (e) {
            console.error('CV status check error:', e);
        }
    }

    if (btnRunInference) {
        btnRunInference.addEventListener('click', async () => {
            const activeTab = document.querySelector('#inputTabs .nav-link.active');
            const tabId = activeTab ? activeTab.getAttribute('data-bs-target') : '#tabSample';
            const syncDB = document.getElementById('checkSyncDB').checked;
            const confidence = rangeConfidence ? parseFloat(rangeConfidence.value) : 0.35;

            cvLoadingOverlay.classList.remove('d-none');
            processingStatusTag.textContent = 'Processing Inference...';
            processingStatusTag.className = 'badge bg-warning text-dark fs-8 font-mono';
            btnRunInference.classList.add('disabled');

            try {
                if (tabId === '#tabSample') {
                    const selectSample = document.getElementById('selectSampleMedia');
                    const selectedOption = selectSample.options[selectSample.selectedIndex];
                    const isVideo = selectedOption.getAttribute('data-type') === 'video';
                    const sampleName = selectSample.value;

                    if (isVideo) {
                        await processVideoRequest({ sample_name: sampleName, confidence });
                    } else {
                        await processImageRequest({ sample_name: sampleName, sync_db: syncDB, confidence });
                    }
                } else if (tabId === '#tabUploadImg') {
                    const fileInput = document.getElementById('fileUploadImage');
                    if (!fileInput.files || fileInput.files.length === 0) {
                        if (window.showToast) window.showToast('Please select an image file to upload', 'warning');
                        return;
                    }
                    const formData = new FormData();
                    formData.append('image', fileInput.files[0]);
                    formData.append('confidence', String(confidence));
                    await processImageFormData(formData, syncDB, confidence);
                } else if (tabId === '#tabUploadVid') {
                    const fileInput = document.getElementById('fileUploadVideo');
                    if (!fileInput.files || fileInput.files.length === 0) {
                        if (window.showToast) window.showToast('Please select a video file to upload', 'warning');
                        return;
                    }
                    const formData = new FormData();
                    formData.append('video', fileInput.files[0]);
                    formData.append('confidence', String(confidence));
                    await processVideoFormData(formData, confidence);
                }
            } catch (err) {
                console.error('Inference execution failed:', err);
                if (window.showToast) window.showToast('Inference failed: ' + err.message, 'error');
            } finally {
                cvLoadingOverlay.classList.add('d-none');
                btnRunInference.classList.remove('disabled');
                if (window.syncNavbarStats) window.syncNavbarStats();
            }
        });
    }

    async function processImageRequest(payload) {
        const url = `/api/cv/process-image?sync_db=${payload.sync_db ? 'true' : 'false'}&confidence=${encodeURIComponent(payload.confidence)}`;
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const data = await res.json();
        handleImageResult(data);
    }

    async function processImageFormData(formData, syncDB, confidence) {
        const url = `/api/cv/process-image?sync_db=${syncDB ? 'true' : 'false'}&confidence=${encodeURIComponent(confidence)}`;
        const res = await fetch(url, { method: 'POST', body: formData });
        const data = await res.json();
        handleImageResult(data);
    }

    function updateTelemetryPanels(stats, detections, slotResults) {
        if (stats) {
            document.getElementById('valDetectionsCount').textContent = stats.vehicles_detected ?? 0;
            document.getElementById('valAvgConfidence').textContent = `${Math.round((stats.avg_confidence || 0) * 100)}%`;
            document.getElementById('valOccupiedBays').textContent = stats.occupied_count ?? 0;
            document.getElementById('valVacantBays').textContent = stats.vacant_count ?? 0;
        }

        let cars = 0, motos = 0, trucks = 0, buses = 0;
        (detections || []).forEach(d => {
            const cls = (d.class_name || '').toUpperCase();
            if (cls === 'CAR') cars++;
            else if (cls === 'MOTORCYCLE') motos++;
            else if (cls === 'TRUCK') trucks++;
            else if (cls === 'BUS') buses++;
        });
        document.getElementById('clsCarCount').textContent = cars;
        document.getElementById('clsMotoCount').textContent = motos;
        document.getElementById('clsTruckCount').textContent = trucks;
        document.getElementById('clsBusCount').textContent = buses;

        if (slotResults) renderSlotMappingTable(slotResults);
        if (detections) renderVehicleDetectionsTable(detections);
    }

    function handleImageResult(data) {
        if (data.status !== 'success') {
            if (window.showToast) window.showToast(data.message || 'Detection error', 'error');
            return;
        }

        document.getElementById('videoKeyframesSection').classList.add('d-none');
        processedImgOutput.src = data.processed_image_url + '?t=' + Date.now();
        btnDownloadProcessed.href = data.processed_image_url;
        btnDownloadProcessed.classList.remove('d-none');

        processingStatusTag.textContent = 'Inference Done (100%)';
        processingStatusTag.className = 'badge bg-success fs-8 font-mono';

        updateTelemetryPanels(data.stats, data.detections, data.slot_results);

        if (window.showToast) {
            window.showToast(`AI detected ${data.stats.vehicles_detected} vehicles with ${Math.round(data.stats.avg_confidence * 100)}% confidence!`);
        }
    }

    async function processVideoRequest(payload) {
        const res = await fetch(`/api/cv/process-video?confidence=${encodeURIComponent(payload.confidence)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const data = await res.json();
        handleVideoResult(data);
    }

    async function processVideoFormData(formData, confidence) {
        const res = await fetch(`/api/cv/process-video?confidence=${encodeURIComponent(confidence)}`, {
            method: 'POST',
            body: formData,
        });
        const data = await res.json();
        handleVideoResult(data);
    }

    function handleVideoResult(data) {
        if (data.status !== 'success') {
            if (window.showToast) window.showToast(data.message || 'Video processing error', 'error');
            return;
        }

        processingStatusTag.textContent = `Video Analyzed (${data.total_frames} frames @ ${data.fps} fps)`;
        processingStatusTag.className = 'badge bg-info text-dark fs-8 font-mono';

        if (data.latest_annotated_frame) {
            processedImgOutput.src = data.latest_annotated_frame + '?t=' + Date.now();
            btnDownloadProcessed.href = data.latest_annotated_frame;
            btnDownloadProcessed.classList.remove('d-none');
        }

        updateTelemetryPanels(data.stats, data.detections, data.slot_results);

        const kfSection = document.getElementById('videoKeyframesSection');
        const kfRow = document.getElementById('keyframesRow');
        kfSection.classList.remove('d-none');
        kfRow.innerHTML = '';

        data.keyframes.forEach(kf => {
            const col = document.createElement('div');
            col.className = 'col-6 col-md-4 col-lg-2';
            col.innerHTML = `
                <div class="p-1 rounded bg-slate-900 border border-slate-800 text-center cursor-pointer" onclick="document.getElementById('processedImgOutput').src = '${kf.image_url}'">
                    <img src="${kf.image_url}" class="img-fluid rounded mb-1" style="height: 70px; object-fit: cover;">
                    <div class="fs-8 font-mono text-slate-300">F#${kf.frame_index} (${kf.timestamp_sec}s)</div>
                    <div class="fs-8 text-info font-mono">${kf.detections_count} cars</div>
                </div>
            `;
            kfRow.appendChild(col);
        });

        if (window.showToast) {
            window.showToast(`Processed CCTV video: ${data.total_frames} frames analyzed across keyframe timeline!`);
        }
    }

    function renderSlotMappingTable(slotResults) {
        const tbody = document.getElementById('slotResultsTableBody');
        const countSpan = document.getElementById('countSlotResults');
        if (!tbody) return;

        countSpan.textContent = slotResults.length;
        tbody.innerHTML = slotResults.map(s => {
            let statusBadge = '<span class="badge bg-success">AVAILABLE</span>';
            if (s.status === 'OCCUPIED') statusBadge = '<span class="badge bg-danger">OCCUPIED</span>';
            else if (s.status === 'RESERVED') statusBadge = '<span class="badge bg-primary">RESERVED</span>';
            else if (s.status === 'MAINTENANCE') statusBadge = '<span class="badge bg-warning text-dark">MAINTENANCE</span>';

            const overlapText = s.is_occupied
                ? `<strong class="text-danger font-mono">${Math.round(s.overlap_ratio * 100)}% IoU</strong>`
                : '<span class="text-slate-500 font-mono">0%</span>';
            const matchedEntity = s.is_occupied
                ? `${s.vehicle_type} (${Math.round(s.detection_confidence * 100)}%)`
                : '<span class="text-slate-500">None</span>';

            return `
                <tr>
                    <td class="font-mono fw-bold text-white">${s.slot_code}</td>
                    <td>${s.zone}</td>
                    <td><span class="badge bg-slate-800 text-slate-300">${s.slot_type}</span></td>
                    <td>${statusBadge}</td>
                    <td>${overlapText}</td>
                    <td>${matchedEntity}</td>
                </tr>
            `;
        }).join('');
    }

    function renderVehicleDetectionsTable(detections) {
        const tbody = document.getElementById('vehicleDetectionsTableBody');
        const countSpan = document.getElementById('countVehicleDetections');
        if (!tbody) return;

        countSpan.textContent = detections.length;
        if (detections.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center text-slate-500 py-3">No vehicles detected in this frame</td></tr>';
            return;
        }

        tbody.innerHTML = detections.map((d, idx) => `
            <tr>
                <td class="font-mono text-slate-400">${idx + 1}</td>
                <td><span class="badge bg-primary-subtle text-primary border border-primary-subtle">${d.class_name}</span></td>
                <td class="font-mono text-info fw-semibold">${Math.round(d.confidence * 100)}%</td>
                <td class="font-mono text-slate-300 fs-8">[${d.bbox.join(', ')}]</td>
                <td><span class="badge bg-dark border border-slate-700">${d.method || 'YOLOv8'}</span></td>
            </tr>
        `).join('');
    }

    checkCVStatus();
});
