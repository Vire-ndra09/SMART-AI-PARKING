# SMART AI PARKING — Smart Public Parking Guidance & Dynamic Space Allocation System

> **Live Website (GitHub Pages):** [https://vire-ndra09.github.io/SMART-AI-PARKING/](https://vire-ndra09.github.io/SMART-AI-PARKING/)  
> **Complete Source Bundle (Teacher Review):** [SMART_AI_PARKING_COMPLETE_CODE.md](SMART_AI_PARKING_COMPLETE_CODE.md)

An end-to-end intelligent public parking management platform built with **Flask**, **SQLite / SQLAlchemy**, **OpenCV**, **Ultralytics YOLOv8**, **Bootstrap 5**, and **Chart.js**.

---

## Core Modules

1. **Public Website (`/`, `/smart-ai-parking`)**: Real-time bay counter, 4-zone availability cards, instant bay booking, fee lookup & checkout, and tariff table.
2. **Operations Dashboard (`/dashboard`)**: Live capacity & occupancy metrics, quick vehicle check-in/out, zone utilization bars, live bay status grid, and Chart.js analytics.
3. **Camera Vehicle Detection (`/cv-detector`)**: YOLOv8 + OpenCV contour detection, spatial IoU & centroid polygon occupancy mapping, confidence slider control, and CCTV video keyframe analysis.
4. **Interactive Lot Map (`/parking-layout`)**: 22 parking bays across 4 zones (`Zone A`, `Zone B`, `Zone C`, `Zone EV`) rendered as an interactive 2D SVG map with status filters and manual override modal.
5. **Dynamic Slot Assignment (`/allocation`)**: Multi-objective cost minimization (`Slot Score = W1*Distance + W2*Congestion + W3*Priority Penalty`), weight calibration sliders, and transparent candidate ranking.
6. **Driver Entry & Checkout Kiosk (`/driver`)**: Automated bay allocation, deterministic QR digital parking pass, turn-by-turn wayfinding directions, and live checkout billing & barrier release.

---

## Quickstart (Run Locally)

```powershell
pip install -r requirements.txt
python -m unittest tests/test_engines.py -v
python smoke_test.py
python app.py
```

Open `http://127.0.0.1:5000/` in your browser.

---

## Public Hosting Links

- **GitHub Pages (Interactive Web Demo)**: Automatically built from `docs/` via `.github/workflows/pages.yml` → `https://vire-ndra09.github.io/SMART-AI-PARKING/` *(Enable once in **Repo Settings → Pages → Source: GitHub Actions**)*.
- **Full Python + Flask + YOLOv8 Cloud Hosting (Render)**: Includes `render.yaml` and `Procfile` (`gunicorn app:app`) for 1-click deployment on [Render](https://dashboard.render.com).
