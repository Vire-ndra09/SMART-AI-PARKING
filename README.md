# Smart Public Parking Guidance & Dynamic Space Allocation System

An end-to-end intelligent public parking management platform built with **Flask**, **SQLite / SQLAlchemy**, **OpenCV**, **Ultralytics YOLOv8**, **Bootstrap 5**, and **Chart.js**.

## Core Modules

1. **Admin Intelligence Dashboard (`/dashboard`)**: Live capacity & utilization telemetry, zone congestion gauges, Chart.js analytics (hourly entry activity & vehicle category breakdown), and live audit registry.
2. **AI Vehicle Detection (`/cv-detector`)**: YOLOv8 object detection with automatic OpenCV contour fallback, spatial IoU + centroid polygon occupancy mapping, confidence slider control, and CCTV video keyframe analysis.
3. **Interactive Digital Twin Floorplan (`/parking-layout`)**: 22 parking bays across 4 zones (`Zone A`, `Zone B`, `Zone C`, `Zone EV`) rendered as an interactive 2D SVG map with status filters and manual override modal.
4. **Dynamic Space Allocation Engine (`/allocation`)**: Multi-objective cost minimization (`Slot Score = W1*Distance + W2*Congestion + W3*Priority Penalty`), weight calibration sliders, and transparent candidate ranking.
5. **Driver Portal & Smart Kiosk (`/driver`)**: Automated slot request, deterministic QR digital parking pass, turn-by-turn wayfinding guidance, and live checkout billing & barrier release.

## Quickstart

```bash
pip install -r requirements.txt
python -m unittest tests/test_engines.py -v
python app.py
```

Open `http://127.0.0.1:5000` in your browser.
