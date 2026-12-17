# SMART AI PARKING — Complete Project Source Code & Documentation

**Project Title:** Computer Vision-Based Smart Public Parking Guidance and Dynamic Space Allocation System  
**Tech Stack:** Python 3.13, Flask 3.1, Flask-SQLAlchemy, SQLite, Ultralytics YOLOv8 (`yolov8n.pt`), OpenCV (`cv2`), NumPy, Bootstrap 5.3, Chart.js

---

## System Overview & Modules

1. **Public Website (`/`, `/smart-ai-parking`)**: Live free-bay counter, 4-zone availability cards, instant bay booking, ticket lookup & checkout, and tariff table.
2. **Operations Dashboard (`/dashboard`)**: KPI cards, quick vehicle check-in/out, zone utilization bars, live bay status grid, activity log, and Chart.js analytics.
3. **Camera Vehicle Detection (`/cv-detector`)**: YOLOv8 + OpenCV contour detection, spatial IoU & centroid polygon occupancy mapping, image & CCTV video keyframe analysis.
4. **Parking Lot Map (`/parking-layout`)**: Interactive 2D SVG floorplan across 22 bays (`Zone A`, `Zone B`, `Zone C`, `Zone EV`) with manual status override modal.
5. **Dynamic Slot Assignment (`/allocation`)**: Multi-objective cost minimization:
   `Slot Score = (W1 × Distance) + (W2 × Congestion) + (W3 × Priority Penalty)`
6. **Driver Entry & Checkout Kiosk (`/driver`)**: 3-step booking wizard, deterministic QR digital pass, turn-by-turn wayfinding directions, and live fee checkout.

## How to Run

```powershell
python -m unittest tests/test_engines.py -v
python smoke_test.py
python app.py
```

Open `http://127.0.0.1:5000/` in your browser.

---

## Table of Contents (Source Files)

1. `requirements.txt`
2. `config.py`
3. `app.py`
4. `models/__init__.py`
5. `models/database.py`
6. `core/__init__.py`
7. `core/slot_manager.py`
8. `core/allocation_engine.py`
9. `core/cv_engine.py`
10. `core/sample_generator.py`
11. `api/__init__.py`
12. `api/parking_api.py`
13. `api/allocation_api.py`
14. `api/cv_api.py`
15. `static/css/style.css`
16. `static/js/admin_dashboard.js`
17. `static/js/cv_detector.js`
18. `static/js/parking_map.js`
19. `static/js/allocation_simulator.js`
20. `static/js/driver_portal.js`
21. `templates/base.html`
22. `templates/website.html`
23. `templates/admin_dashboard.html`
24. `templates/cv_detection.html`
25. `templates/parking_layout.html`
26. `templates/allocation.html`
27. `templates/driver_portal.html`
28. `tests/test_engines.py`
29. `smoke_test.py`
30. `.github/workflows/ci.yml`

---

## 1. `requirements.txt`

````text
Flask>=3.0.0
Flask-SQLAlchemy>=3.1.0
SQLAlchemy>=2.0.0
opencv-python>=4.8.0
ultralytics>=8.0.0
torch>=2.0.0
torchvision>=0.15.0
numpy>=1.24.0
python-dotenv>=1.0.0
Pillow>=10.0.0
````

## 2. `config.py`

````python
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent

# Keep Ultralytics settings inside a writable workspace folder
os.environ['YOLO_CONFIG_DIR'] = str(BASE_DIR / '.ultralytics')


class Config:
    BASE_DIR = BASE_DIR
    SECRET_KEY = os.getenv('SECRET_KEY', 'smart-parking-cv-secret-key-2026')
    SQLALCHEMY_DATABASE_URI = os.getenv('DATABASE_URL', f'sqlite:///{BASE_DIR / "parking_system.db"}')
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    # Upload and static storage
    UPLOAD_FOLDER = BASE_DIR / 'static' / 'uploads'
    PROCESSED_FOLDER = BASE_DIR / 'static' / 'processed'
    SAMPLE_MEDIA_FOLDER = BASE_DIR / 'static' / 'sample_media'
    MAX_CONTENT_LENGTH = 100 * 1024 * 1024  # 100 MB max for video uploads

    # Computer Vision Configuration
    YOLO_MODEL_PATH = os.getenv('YOLO_MODEL_PATH', str(BASE_DIR / 'yolov8n.pt'))
    DEFAULT_CONFIDENCE_THRESHOLD = 0.35
    IOU_OCCUPANCY_THRESHOLD = 0.20

    # Dynamic Space Allocation Weights (Default)
    WEIGHT_DISTANCE = 0.45
    WEIGHT_CONGESTION = 0.35
    WEIGHT_PRIORITY = 0.20

    # Hourly Parking Rates (INR)
    RATES = {
        'REGULAR': 20.0,
        'CAR': 20.0,
        'EV': 30.0,
        'ACCESSIBLE': 15.0,
        'MOTORCYCLE': 10.0,
        'TRUCK': 40.0,
        'VIP': 50.0,
    }
````

## 3. `app.py`

````python
import os
from flask import Flask, render_template
from config import Config
from models.database import db
from core.slot_manager import SlotManager
from core.sample_generator import ParkingSampleGenerator
from api.parking_api import parking_bp
from api.allocation_api import allocation_bp
from api.cv_api import cv_bp


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    db.init_app(app)
    app.register_blueprint(parking_bp)
    app.register_blueprint(allocation_bp)
    app.register_blueprint(cv_bp)

    os.makedirs(Config.UPLOAD_FOLDER, exist_ok=True)
    os.makedirs(Config.PROCESSED_FOLDER, exist_ok=True)
    os.makedirs(Config.SAMPLE_MEDIA_FOLDER, exist_ok=True)

    with app.app_context():
        db.create_all()
        SlotManager.initialize_default_slots()
        try:
            ParkingSampleGenerator.ensure_sample_media()
        except Exception as e:
            print(f'[Warning] Sample media generation: {e}')

    @app.route('/')
    @app.route('/smart-ai-parking')
    def website_home():
        """Public Website Landing Page for SMART AI PARKING"""
        return render_template('website.html', active_page='home')

    @app.route('/dashboard')
    def admin_dashboard():
        """MODULE 1: Admin Analytics & Operations Dashboard"""
        return render_template('admin_dashboard.html', active_page='dashboard')

    @app.route('/cv-detector')
    def cv_detector():
        """MODULE 2: AI Vehicle Detection & Frame-by-Frame CV Engine"""
        return render_template('cv_detection.html', active_page='cv_detector')

    @app.route('/parking-layout')
    def parking_layout():
        """MODULE 3: Parking Slot Grid, Zone Mapping & Visual Inspector"""
        return render_template('parking_layout.html', active_page='parking_layout')

    @app.route('/allocation')
    def allocation_view():
        """MODULE 4: Dynamic Weighted Space Allocation Engine & Formula Inspector"""
        return render_template('allocation.html', active_page='allocation')

    @app.route('/driver')
    def driver_interface():
        """MODULE 5: Driver Mobile/Kiosk Portal, Pass Generator & Checkout"""
        return render_template('driver_portal.html', active_page='driver')

    return app


app = create_app()

if __name__ == '__main__':
    print('\n' + '=' * 60)
    print(' SMART PUBLIC PARKING GUIDANCE & DYNAMIC ALLOCATION SYSTEM')
    print('=' * 60)
    print(' Running at:       http://127.0.0.1:5000')
    print(' Admin Dashboard:  http://127.0.0.1:5000/dashboard')
    print(' CV Detector:      http://127.0.0.1:5000/cv-detector')
    print(' Parking Layout:   http://127.0.0.1:5000/parking-layout')
    print(' Allocation Sim:   http://127.0.0.1:5000/allocation')
    print(' Driver Portal:    http://127.0.0.1:5000/driver')
    print('=' * 60 + '\n')
    app.run(host='127.0.0.1', port=5000, debug=True)
````

## 4. `models/__init__.py`

````python
from models.database import db, ParkingSlot, AllocationLog, CVDetectionLog, SystemSetting

__all__ = ['db', 'ParkingSlot', 'AllocationLog', 'CVDetectionLog', 'SystemSetting']
````

## 5. `models/database.py`

````python
import json
from datetime import datetime, timezone
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()


class ParkingSlot(db.Model):
    __tablename__ = 'parking_slots'

    id = db.Column(db.Integer, primary_key=True)
    slot_code = db.Column(db.String(20), unique=True, nullable=False, index=True)
    zone = db.Column(db.String(50), nullable=False, default='Zone A', index=True)
    slot_type = db.Column(db.String(30), nullable=False, default='REGULAR')  # REGULAR, EV, ACCESSIBLE, MOTORCYCLE, VIP
    status = db.Column(db.String(30), nullable=False, default='AVAILABLE')    # AVAILABLE, OCCUPIED, RESERVED, MAINTENANCE

    # 2D & CV layout coordinates
    x = db.Column(db.Integer, nullable=False, default=0)
    y = db.Column(db.Integer, nullable=False, default=0)
    width = db.Column(db.Integer, nullable=False, default=100)
    height = db.Column(db.Integer, nullable=False, default=160)
    polygon_json = db.Column(db.Text, nullable=True)  # JSON string of [[x1,y1], [x2,y2], [x3,y3], [x4,y4]]

    # Navigation & allocation metrics
    distance_from_entrance = db.Column(db.Float, nullable=False, default=10.0)
    current_vehicle_plate = db.Column(db.String(30), nullable=True)
    current_vehicle_type = db.Column(db.String(30), nullable=True)
    last_status_change = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    is_active = db.Column(db.Boolean, default=True)

    def to_dict(self):
        coords = []
        if self.polygon_json:
            try:
                coords = json.loads(self.polygon_json)
            except Exception:
                coords = []
        if not coords:
            coords = [
                [self.x, self.y],
                [self.x + self.width, self.y],
                [self.x + self.width, self.y + self.height],
                [self.x, self.y + self.height],
            ]

        return {
            'id': self.id,
            'slot_code': self.slot_code,
            'zone': self.zone,
            'slot_type': self.slot_type,
            'status': self.status,
            'x': self.x,
            'y': self.y,
            'width': self.width,
            'height': self.height,
            'polygon': coords,
            'distance_from_entrance': round(self.distance_from_entrance, 1),
            'current_vehicle_plate': self.current_vehicle_plate,
            'current_vehicle_type': self.current_vehicle_type,
            'last_status_change': self.last_status_change.isoformat() if self.last_status_change else None,
            'is_active': self.is_active,
        }


class AllocationLog(db.Model):
    __tablename__ = 'allocation_logs'

    id = db.Column(db.Integer, primary_key=True)
    ticket_number = db.Column(db.String(50), unique=True, nullable=False, index=True)
    slot_id = db.Column(db.Integer, db.ForeignKey('parking_slots.id'), nullable=False)
    slot_code = db.Column(db.String(20), nullable=False)
    vehicle_plate = db.Column(db.String(30), nullable=False)
    vehicle_type = db.Column(db.String(30), nullable=False)
    driver_name = db.Column(db.String(100), default='Guest Driver')
    entry_time = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    exit_time = db.Column(db.DateTime, nullable=True)
    duration_minutes = db.Column(db.Integer, nullable=True)
    fee_amount = db.Column(db.Float, nullable=True)
    status = db.Column(db.String(20), default='ACTIVE')  # ACTIVE, COMPLETED, CANCELLED

    # Recommendation explainability metrics
    allocation_score = db.Column(db.Float, nullable=True)
    allocation_reason = db.Column(db.Text, nullable=True)
    score_breakdown_json = db.Column(db.Text, nullable=True)

    slot = db.relationship('ParkingSlot', backref='allocations')

    def to_dict(self):
        breakdown = {}
        if self.score_breakdown_json:
            try:
                breakdown = json.loads(self.score_breakdown_json)
            except Exception:
                breakdown = {}
        return {
            'id': self.id,
            'ticket_number': self.ticket_number,
            'slot_id': self.slot_id,
            'slot_code': self.slot_code,
            'vehicle_plate': self.vehicle_plate,
            'vehicle_type': self.vehicle_type,
            'driver_name': self.driver_name,
            'entry_time': self.entry_time.isoformat() if self.entry_time else None,
            'exit_time': self.exit_time.isoformat() if self.exit_time else None,
            'duration_minutes': self.duration_minutes,
            'fee_amount': round(self.fee_amount, 2) if self.fee_amount is not None else 0.0,
            'status': self.status,
            'allocation_score': round(self.allocation_score, 2) if self.allocation_score is not None else None,
            'allocation_reason': self.allocation_reason,
            'score_breakdown': breakdown,
        }


class CVDetectionLog(db.Model):
    __tablename__ = 'cv_detection_logs'

    id = db.Column(db.Integer, primary_key=True)
    timestamp = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), index=True)
    source_filename = db.Column(db.String(255), nullable=True)
    source_type = db.Column(db.String(30), default='IMAGE')  # IMAGE, VIDEO, SIMULATION
    vehicles_detected = db.Column(db.Integer, default=0)
    occupied_slots = db.Column(db.Integer, default=0)
    vacant_slots = db.Column(db.Integer, default=0)
    avg_confidence = db.Column(db.Float, default=0.0)
    processed_image_url = db.Column(db.String(255), nullable=True)

    def to_dict(self):
        return {
            'id': self.id,
            'timestamp': self.timestamp.isoformat() if self.timestamp else None,
            'source_filename': self.source_filename,
            'source_type': self.source_type,
            'vehicles_detected': self.vehicles_detected,
            'occupied_slots': self.occupied_slots,
            'vacant_slots': self.vacant_slots,
            'avg_confidence': round(self.avg_confidence, 2),
            'processed_image_url': self.processed_image_url,
        }


class SystemSetting(db.Model):
    __tablename__ = 'system_settings'

    id = db.Column(db.Integer, primary_key=True)
    key = db.Column(db.String(50), unique=True, nullable=False)
    value = db.Column(db.String(255), nullable=False)
    description = db.Column(db.String(255), nullable=True)

    @classmethod
    def get_val(cls, key, default=None):
        item = cls.query.filter_by(key=key).first()
        return item.value if item else default
````

## 6. `core/__init__.py`

````python
# Core parking management, computer vision, and dynamic allocation modules
````

## 7. `core/slot_manager.py`

````python
import json
from datetime import datetime, timedelta, timezone
from models.database import db, ParkingSlot, AllocationLog

# Predefined parking lot layout coordinates matching a 1320x700 aerial frame and 2D SVG map
DEFAULT_SLOTS_CONFIG = [
    # Zone A (Entrance Wing - Near gate)
    {'code': 'A-01', 'zone': 'Zone A', 'type': 'ACCESSIBLE', 'dist': 6.0,  'x': 60,   'y': 100, 'w': 90, 'h': 160},
    {'code': 'A-02', 'zone': 'Zone A', 'type': 'ACCESSIBLE', 'dist': 8.5,  'x': 170,  'y': 100, 'w': 90, 'h': 160},
    {'code': 'A-03', 'zone': 'Zone A', 'type': 'REGULAR',    'dist': 11.0, 'x': 280,  'y': 100, 'w': 90, 'h': 160},
    {'code': 'A-04', 'zone': 'Zone A', 'type': 'REGULAR',    'dist': 13.5, 'x': 390,  'y': 100, 'w': 90, 'h': 160},
    {'code': 'A-05', 'zone': 'Zone A', 'type': 'REGULAR',    'dist': 16.0, 'x': 500,  'y': 100, 'w': 90, 'h': 160},
    {'code': 'A-06', 'zone': 'Zone A', 'type': 'REGULAR',    'dist': 18.5, 'x': 610,  'y': 100, 'w': 90, 'h': 160},

    # Zone B (Central East Wing)
    {'code': 'B-01', 'zone': 'Zone B', 'type': 'REGULAR',    'dist': 22.0, 'x': 740,  'y': 100, 'w': 90, 'h': 160},
    {'code': 'B-02', 'zone': 'Zone B', 'type': 'REGULAR',    'dist': 24.5, 'x': 850,  'y': 100, 'w': 90, 'h': 160},
    {'code': 'B-03', 'zone': 'Zone B', 'type': 'REGULAR',    'dist': 27.0, 'x': 960,  'y': 100, 'w': 90, 'h': 160},
    {'code': 'B-04', 'zone': 'Zone B', 'type': 'REGULAR',    'dist': 29.5, 'x': 1070, 'y': 100, 'w': 90, 'h': 160},
    {'code': 'B-05', 'zone': 'Zone B', 'type': 'MOTORCYCLE', 'dist': 25.0, 'x': 1180, 'y': 100, 'w': 70, 'h': 160},
    {'code': 'B-06', 'zone': 'Zone B', 'type': 'MOTORCYCLE', 'dist': 27.0, 'x': 1180, 'y': 440, 'w': 70, 'h': 160},

    # Zone C (West Aisle - South side)
    {'code': 'C-01', 'zone': 'Zone C', 'type': 'REGULAR',    'dist': 32.0, 'x': 60,   'y': 440, 'w': 90, 'h': 160},
    {'code': 'C-02', 'zone': 'Zone C', 'type': 'REGULAR',    'dist': 34.5, 'x': 170,  'y': 440, 'w': 90, 'h': 160},
    {'code': 'C-03', 'zone': 'Zone C', 'type': 'REGULAR',    'dist': 37.0, 'x': 280,  'y': 440, 'w': 90, 'h': 160},
    {'code': 'C-04', 'zone': 'Zone C', 'type': 'REGULAR',    'dist': 39.5, 'x': 390,  'y': 440, 'w': 90, 'h': 160},
    {'code': 'C-05', 'zone': 'Zone C', 'type': 'VIP',        'dist': 30.0, 'x': 500,  'y': 440, 'w': 90, 'h': 160},
    {'code': 'C-06', 'zone': 'Zone C', 'type': 'VIP',        'dist': 32.5, 'x': 610,  'y': 440, 'w': 90, 'h': 160},

    # Zone EV (Eco Charging Bay - South East side)
    {'code': 'EV-01', 'zone': 'Zone EV', 'type': 'EV',       'dist': 18.0, 'x': 740,  'y': 440, 'w': 90, 'h': 160},
    {'code': 'EV-02', 'zone': 'Zone EV', 'type': 'EV',       'dist': 20.5, 'x': 850,  'y': 440, 'w': 90, 'h': 160},
    {'code': 'EV-03', 'zone': 'Zone EV', 'type': 'EV',       'dist': 23.0, 'x': 960,  'y': 440, 'w': 90, 'h': 160},
    {'code': 'EV-04', 'zone': 'Zone EV', 'type': 'EV',       'dist': 25.5, 'x': 1070, 'y': 440, 'w': 90, 'h': 160},
]


class SlotManager:
    @staticmethod
    def initialize_default_slots():
        """Ensure default 22-slot parking layout and realistic baseline telemetry exist in DB."""
        if ParkingSlot.query.count() > 0:
            return

        now = datetime.now(timezone.utc)
        created_slots = {}

        for item in DEFAULT_SLOTS_CONFIG:
            poly = [
                [item['x'], item['y']],
                [item['x'] + item['w'], item['y']],
                [item['x'] + item['w'], item['y'] + item['h']],
                [item['x'], item['y'] + item['h']],
            ]
            slot = ParkingSlot(
                slot_code=item['code'],
                zone=item['zone'],
                slot_type=item['type'],
                status='AVAILABLE',
                x=item['x'],
                y=item['y'],
                width=item['w'],
                height=item['h'],
                polygon_json=json.dumps(poly),
                distance_from_entrance=item['dist'],
                last_status_change=now,
                is_active=True,
            )
            db.session.add(slot)
            created_slots[item['code']] = slot

        db.session.flush()

        # Baseline sample state for immediate visual demonstration
        initial_occupied = [
            ('A-03', 'DL-01-AB-1234', 'CAR', 'Rohan Mehta', 38, 18.4),
            ('B-02', 'MH-02-CD-5678', 'CAR', 'Priya Nair', 24, 24.9),
            ('EV-01', 'KA-03-EV-9999', 'EV', 'Vikram Rao', 52, 16.2),
        ]
        for idx, (code, plate, vtype, driver, mins_ago, score) in enumerate(initial_occupied, start=1):
            slot = created_slots[code]
            slot.status = 'OCCUPIED'
            slot.current_vehicle_plate = plate
            slot.current_vehicle_type = vtype
            slot.last_status_change = now - timedelta(minutes=mins_ago)

            if AllocationLog.query.count() < 10:
                db.session.add(AllocationLog(
                    ticket_number=f"TKT-{now.strftime('%Y%m%d')}-DEMO0{idx}",
                    slot_id=slot.id,
                    slot_code=slot.slot_code,
                    vehicle_plate=plate,
                    vehicle_type=vtype,
                    driver_name=driver,
                    entry_time=now - timedelta(minutes=mins_ago),
                    status='ACTIVE',
                    allocation_score=score,
                    allocation_reason=f"Baseline active allocation in {slot.zone} ({slot.distance_from_entrance}m from gate).",
                ))

        # Reserved VIP slot & Maintenance slot
        if 'C-05' in created_slots:
            created_slots['C-05'].status = 'RESERVED'
            created_slots['C-05'].current_vehicle_plate = 'VIP-001'
            created_slots['C-05'].current_vehicle_type = 'CAR'
            created_slots['C-05'].last_status_change = now - timedelta(minutes=15)

        if 'C-04' in created_slots:
            created_slots['C-04'].status = 'MAINTENANCE'
            created_slots['C-04'].last_status_change = now - timedelta(hours=2)

        # Seed a few completed trips if allocation_logs is still minimal, so analytics reflect DB rows
        if AllocationLog.query.filter_by(status='COMPLETED').count() == 0:
            completed_samples = [
                ('A-04', 'GJ-05-XY-4411', 'CAR', 'Ananya Patel', 210, 65, 21.7, 21.0),
                ('B-05', 'DL-09-MK-8820', 'MOTORCYCLE', 'Kabir Verma', 165, 45, 10.0, 18.5),
                ('EV-02', 'TN-01-EV-3021', 'EV', 'Sneha Iyer', 120, 90, 45.0, 17.8),
                ('A-01', 'KA-01-PR-1102', 'ACCESSIBLE', 'Arjun Singh', 95, 50, 15.0, 9.4),
            ]
            for idx, (code, plate, vtype, driver, mins_ago, dur, fee, score) in enumerate(completed_samples, start=1):
                slot = created_slots[code]
                entry_t = now - timedelta(minutes=mins_ago)
                exit_t = entry_t + timedelta(minutes=dur)
                db.session.add(AllocationLog(
                    ticket_number=f"TKT-{now.strftime('%Y%m%d')}-HIST0{idx}",
                    slot_id=slot.id,
                    slot_code=slot.slot_code,
                    vehicle_plate=plate,
                    vehicle_type=vtype,
                    driver_name=driver,
                    entry_time=entry_t,
                    exit_time=exit_t,
                    duration_minutes=dur,
                    fee_amount=fee,
                    status='COMPLETED',
                    allocation_score=score,
                    allocation_reason=f"Completed visit in {slot.zone} ({dur} mins).",
                ))

        db.session.commit()

    @staticmethod
    def get_all_slots():
        return ParkingSlot.query.order_by(ParkingSlot.id).all()

    @staticmethod
    def get_slot_by_code(slot_code):
        return ParkingSlot.query.filter_by(slot_code=slot_code).first()

    @staticmethod
    def update_slot_status(slot_code, status, vehicle_plate=None, vehicle_type=None):
        slot = ParkingSlot.query.filter_by(slot_code=slot_code).first()
        if not slot:
            return None, 'Slot not found'

        status = status.upper()
        if status not in ['AVAILABLE', 'OCCUPIED', 'RESERVED', 'MAINTENANCE']:
            return None, 'Invalid status. Must be AVAILABLE, OCCUPIED, RESERVED, or MAINTENANCE'

        now = datetime.now(timezone.utc)
        slot.status = status
        slot.last_status_change = now

        if status == 'AVAILABLE':
            # Close any active allocation log tied to this slot
            active_logs = AllocationLog.query.filter_by(slot_id=slot.id, status='ACTIVE').all()
            for log in active_logs:
                entry_t = log.entry_time if log.entry_time.tzinfo else log.entry_time.replace(tzinfo=timezone.utc)
                mins = max(1, int((now - entry_t).total_seconds()) // 60)
                log.exit_time = now
                log.duration_minutes = mins
                log.fee_amount = round(max(1.0, mins / 60.0) * 20.0, 2)
                log.status = 'COMPLETED'
            slot.current_vehicle_plate = None
            slot.current_vehicle_type = None
        else:
            clean_plate = vehicle_plate.strip().upper() if vehicle_plate else None
            clean_type = (vehicle_type.strip().upper() if vehicle_type else None) or 'CAR'
            if clean_plate is not None:
                slot.current_vehicle_plate = clean_plate
            elif status == 'OCCUPIED' and not slot.current_vehicle_plate:
                slot.current_vehicle_plate = f'WALKIN-{slot.slot_code}'

            slot.current_vehicle_type = clean_type

            if status == 'OCCUPIED':
                plate_to_log = slot.current_vehicle_plate or f'WALKIN-{slot.slot_code}'
                existing_active = AllocationLog.query.filter_by(slot_id=slot.id, status='ACTIVE').first()
                if existing_active:
                    existing_active.vehicle_plate = plate_to_log
                    existing_active.vehicle_type = clean_type
                else:
                    import uuid
                    db.session.add(AllocationLog(
                        ticket_number=f"TKT-{now.strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}",
                        slot_id=slot.id,
                        slot_code=slot.slot_code,
                        vehicle_plate=plate_to_log,
                        vehicle_type=clean_type,
                        driver_name='Manual Entry',
                        entry_time=now,
                        status='ACTIVE',
                        allocation_score=0.0,
                        allocation_reason=f'Manually assigned to {slot.slot_code} by operator.',
                    ))

        db.session.commit()
        return slot, 'Updated successfully'

    @staticmethod
    def get_zone_congestion():
        """Calculates occupancy & congestion percentage for each zone."""
        slots = ParkingSlot.query.filter_by(is_active=True).all()
        zones = {}
        for s in slots:
            if s.zone not in zones:
                zones[s.zone] = {'total': 0, 'occupied': 0, 'available': 0, 'reserved': 0, 'maintenance': 0}
            zones[s.zone]['total'] += 1
            if s.status == 'OCCUPIED':
                zones[s.zone]['occupied'] += 1
            elif s.status == 'AVAILABLE':
                zones[s.zone]['available'] += 1
            elif s.status == 'RESERVED':
                zones[s.zone]['reserved'] += 1
            elif s.status == 'MAINTENANCE':
                zones[s.zone]['maintenance'] += 1

        stats = {}
        for z_name, data in zones.items():
            tot = data['total']
            occ = data['occupied']
            congestion_pct = round(((occ + data['reserved']) / tot * 100.0), 1) if tot > 0 else 0.0
            stats[z_name] = {
                'total': tot,
                'occupied': occ,
                'available': data['available'],
                'reserved': data['reserved'],
                'maintenance': data['maintenance'],
                'congestion_percentage': congestion_pct,
            }
        return stats

    @staticmethod
    def get_overall_stats():
        total = ParkingSlot.query.filter_by(is_active=True).count()
        available = ParkingSlot.query.filter_by(is_active=True, status='AVAILABLE').count()
        occupied = ParkingSlot.query.filter_by(is_active=True, status='OCCUPIED').count()
        reserved = ParkingSlot.query.filter_by(is_active=True, status='RESERVED').count()
        maintenance = ParkingSlot.query.filter_by(is_active=True, status='MAINTENANCE').count()
        utilization = round(((occupied + reserved) / total * 100.0), 1) if total > 0 else 0.0

        return {
            'total_spaces': total,
            'available_spaces': available,
            'occupied_spaces': occupied,
            'reserved_spaces': reserved,
            'maintenance_spaces': maintenance,
            'utilization_percentage': utilization,
        }
````

## 8. `core/allocation_engine.py`

````python
import json
import uuid
from datetime import datetime, timezone
from config import Config
from core.slot_manager import SlotManager
from models.database import db, AllocationLog, ParkingSlot


class DynamicAllocationEngine:
    def __init__(self, w_dist=Config.WEIGHT_DISTANCE, w_cong=Config.WEIGHT_CONGESTION, w_prio=Config.WEIGHT_PRIORITY):
        self.w_dist = float(w_dist)
        self.w_cong = float(w_cong)
        self.w_prio = float(w_prio)

    def evaluate_slots(self, vehicle_type='CAR', requires_ev_charging=False, has_accessible_pass=False, preferred_zone=None):
        """
        Evaluates all available slots and computes a dynamic weighted cost score for each.
        Returns a sorted list of scored candidates (lowest score = highest recommendation).
        """
        available_slots = ParkingSlot.query.filter_by(is_active=True, status='AVAILABLE').all()
        if not available_slots:
            return [], 'No available parking spaces at this time.'

        zone_congestion = SlotManager.get_zone_congestion()
        all_distances = [s.distance_from_entrance for s in available_slots]
        max_dist = max(all_distances) if all_distances else 50.0
        if max_dist <= 0:
            max_dist = 1.0

        vtype = (vehicle_type or 'CAR').strip().upper()
        candidates = []

        for slot in available_slots:
            norm_dist = (slot.distance_from_entrance / max_dist) * 100.0
            z_data = zone_congestion.get(slot.zone, {'congestion_percentage': 20.0})
            cong_pct = z_data['congestion_percentage']

            priority_penalty = 0.0
            penalty_reasons = []

            # Accessible / PRM compliance
            if slot.slot_type == 'ACCESSIBLE':
                if has_accessible_pass or vtype == 'ACCESSIBLE':
                    penalty_reasons.append('Optimal accessible bay reserved for disability/PRM badge holders.')
                else:
                    priority_penalty += 500.0
                    penalty_reasons.append('High penalty: Slot reserved for drivers with accessibility permits.')
            elif has_accessible_pass or vtype == 'ACCESSIBLE':
                priority_penalty += 30.0
                penalty_reasons.append('Standard bay: driver requested accessible bay nearer to pedestrian access.')

            # EV charging compliance
            if slot.slot_type == 'EV':
                if requires_ev_charging or vtype == 'EV':
                    penalty_reasons.append('Dedicated EV charging bay with Level 2 / DC Fast Charger.')
                else:
                    priority_penalty += 120.0
                    penalty_reasons.append('High penalty: EV fast charging bay should remain open for electric vehicles.')
            elif requires_ev_charging or vtype == 'EV':
                priority_penalty += 120.0
                penalty_reasons.append('Slot lacks EV charging station infrastructure.')

            # Motorcycle sizing compliance
            if slot.slot_type == 'MOTORCYCLE':
                if vtype == 'MOTORCYCLE':
                    penalty_reasons.append('Dedicated motorcycle bay size.')
                else:
                    priority_penalty += 300.0
                    penalty_reasons.append('Incompatible bay dimensions for four-wheeled vehicle.')
            elif vtype == 'MOTORCYCLE':
                priority_penalty += 25.0
                penalty_reasons.append('Full-size bay: compact motorcycle bay preferred to optimize space.')

            # VIP tier
            if slot.slot_type == 'VIP':
                priority_penalty += 40.0
                penalty_reasons.append('Premium reserved tier slot.')

            # Preferred zone adjustment
            if preferred_zone and preferred_zone != 'ANY':
                if slot.zone == preferred_zone:
                    priority_penalty -= 15.0
                    penalty_reasons.append(f'Matches driver requested preferred zone: {preferred_zone}.')
                else:
                    priority_penalty += 15.0

            weighted_distance = self.w_dist * norm_dist
            weighted_congestion = self.w_cong * cong_pct
            weighted_priority = self.w_prio * max(0.0, priority_penalty)
            total_score = weighted_distance + weighted_congestion + weighted_priority

            explanation = (
                f"Slot {slot.slot_code} in {slot.zone} scored {total_score:.1f}. "
                f"Distance: {slot.distance_from_entrance}m (normalized {norm_dist:.1f}), "
                f"Zone Congestion: {cong_pct:.1f}%, "
                f"Category Penalty: {priority_penalty:.1f}."
            )
            if penalty_reasons:
                explanation += ' ' + ' '.join(penalty_reasons)

            candidates.append({
                'slot': slot,
                'total_score': round(total_score, 2),
                'breakdown': {
                    'raw_distance_meters': round(slot.distance_from_entrance, 1),
                    'normalized_distance': round(norm_dist, 1),
                    'weighted_distance': round(weighted_distance, 2),
                    'zone_congestion_pct': round(cong_pct, 1),
                    'weighted_congestion': round(weighted_congestion, 2),
                    'priority_penalty_score': round(priority_penalty, 1),
                    'weighted_priority': round(weighted_priority, 2),
                    'w_distance': self.w_dist,
                    'w_congestion': self.w_cong,
                    'w_priority': self.w_prio,
                },
                'reasons': penalty_reasons,
                'explanation': explanation,
            })

        candidates.sort(key=lambda item: item['total_score'])
        return candidates, None

    def allocate_best_slot(self, vehicle_plate, vehicle_type='CAR', driver_name='Guest Driver',
                           requires_ev_charging=False, has_accessible_pass=False, preferred_zone=None):
        """
        Finds the optimal slot, marks it OCCUPIED to prevent double-booking,
        and creates a verifiable Digital Parking Ticket.
        """
        plate = (vehicle_plate or '').strip().upper()
        if not plate:
            return None, 'Vehicle license plate is required.'

        existing = AllocationLog.query.filter_by(vehicle_plate=plate, status='ACTIVE').first()
        if existing:
            return None, f"Vehicle {plate} already has an active allocation at slot {existing.slot_code} (Ticket: {existing.ticket_number})."

        candidates, err = self.evaluate_slots(
            vehicle_type=vehicle_type,
            requires_ev_charging=requires_ev_charging,
            has_accessible_pass=has_accessible_pass,
            preferred_zone=preferred_zone,
        )
        if not candidates:
            return None, err or 'No suitable parking space found for the specified criteria.'

        valid_candidates = [c for c in candidates if c['breakdown']['priority_penalty_score'] < 200.0]
        if not valid_candidates:
            valid_candidates = candidates

        best = valid_candidates[0]
        selected_slot = best['slot']
        now = datetime.now(timezone.utc)
        vtype = (vehicle_type or 'CAR').strip().upper()

        selected_slot.status = 'OCCUPIED'
        selected_slot.current_vehicle_plate = plate
        selected_slot.current_vehicle_type = vtype
        selected_slot.last_status_change = now

        ticket_number = f"TKT-{now.strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
        log = AllocationLog(
            ticket_number=ticket_number,
            slot_id=selected_slot.id,
            slot_code=selected_slot.slot_code,
            vehicle_plate=plate,
            vehicle_type=vtype,
            driver_name=(driver_name or 'Guest Driver').strip(),
            entry_time=now,
            status='ACTIVE',
            allocation_score=best['total_score'],
            allocation_reason=best['explanation'],
            score_breakdown_json=json.dumps(best['breakdown']),
        )
        db.session.add(log)
        db.session.commit()

        alternatives = [
            {
                'slot_code': alt['slot'].slot_code,
                'zone': alt['slot'].zone,
                'slot_type': alt['slot'].slot_type,
                'distance': alt['breakdown']['raw_distance_meters'],
                'total_score': alt['total_score'],
            }
            for alt in valid_candidates[1:4]
        ]

        return {
            'ticket_number': ticket_number,
            'slot': selected_slot.to_dict(),
            'total_score': best['total_score'],
            'breakdown': best['breakdown'],
            'explanation': best['explanation'],
            'alternatives': alternatives,
            'entry_time': log.entry_time.isoformat(),
        }, None

    @staticmethod
    def _compute_fee_details(alloc, now=None):
        """Computes live duration and fee for an active allocation record."""
        now = now or datetime.now(timezone.utc)
        entry_time = alloc.entry_time
        if entry_time.tzinfo is None:
            entry_time = entry_time.replace(tzinfo=timezone.utc)

        duration_seconds = max(60, int((now - entry_time).total_seconds()))
        duration_minutes = max(1, duration_seconds // 60)
        duration_hours = max(1.0, duration_minutes / 60.0)
        base_rate = Config.RATES.get((alloc.vehicle_type or 'CAR').upper(), 20.0)
        fee = round(duration_hours * base_rate, 2)
        return now, duration_minutes, fee, base_rate

    @classmethod
    def preview_checkout(cls, ticket_or_plate):
        """Looks up an active ticket or plate and calculates the live checkout estimate without releasing."""
        key = (ticket_or_plate or '').strip().upper()
        if not key:
            return None, 'Ticket number or vehicle plate is required.'

        alloc = AllocationLog.query.filter(
            ((AllocationLog.ticket_number == key) | (AllocationLog.vehicle_plate == key)),
            AllocationLog.status == 'ACTIVE',
        ).first()

        if alloc:
            now, duration_minutes, fee, rate = cls._compute_fee_details(alloc)
            return {
                'ticket_number': alloc.ticket_number,
                'slot_code': alloc.slot_code,
                'vehicle_plate': alloc.vehicle_plate,
                'vehicle_type': alloc.vehicle_type,
                'driver_name': alloc.driver_name,
                'entry_time': alloc.entry_time.isoformat(),
                'exit_time': now.isoformat(),
                'duration_minutes': duration_minutes,
                'hourly_rate': rate,
                'fee_amount': fee,
            }, None

        slot = ParkingSlot.query.filter_by(current_vehicle_plate=key, status='OCCUPIED').first()
        if slot:
            now = datetime.now(timezone.utc)
            rate = Config.RATES.get((slot.current_vehicle_type or 'CAR').upper(), 20.0)
            return {
                'ticket_number': f"MANUAL-{slot.slot_code}",
                'slot_code': slot.slot_code,
                'vehicle_plate': slot.current_vehicle_plate,
                'vehicle_type': slot.current_vehicle_type or 'CAR',
                'driver_name': 'Walk-in Driver',
                'entry_time': (slot.last_status_change or now).isoformat(),
                'exit_time': now.isoformat(),
                'duration_minutes': 60,
                'hourly_rate': rate,
                'fee_amount': round(rate, 2),
            }, None

        return None, 'No active parking allocation found for this ticket or vehicle plate.'

    @classmethod
    def release_slot(cls, ticket_or_plate):
        """Releases slot on vehicle exit, computes final billing, and marks slot AVAILABLE."""
        key = (ticket_or_plate or '').strip().upper()
        alloc = AllocationLog.query.filter(
            ((AllocationLog.ticket_number == key) | (AllocationLog.vehicle_plate == key)),
            AllocationLog.status == 'ACTIVE',
        ).first()

        if not alloc:
            slot = ParkingSlot.query.filter_by(current_vehicle_plate=key, status='OCCUPIED').first()
            if slot:
                slot.status = 'AVAILABLE'
                slot.current_vehicle_plate = None
                slot.current_vehicle_type = None
                slot.last_status_change = datetime.now(timezone.utc)
                db.session.commit()
                return {'slot_code': slot.slot_code, 'message': f"Slot {slot.slot_code} released successfully."}, None
            return None, 'No active parking allocation found for this ticket or vehicle plate.'

        now, duration_minutes, fee, _ = cls._compute_fee_details(alloc)
        alloc.exit_time = now
        alloc.duration_minutes = duration_minutes
        alloc.fee_amount = fee
        alloc.status = 'COMPLETED'

        slot = db.session.get(ParkingSlot, alloc.slot_id)
        if slot:
            slot.status = 'AVAILABLE'
            slot.current_vehicle_plate = None
            slot.current_vehicle_type = None
            slot.last_status_change = now

        db.session.commit()

        return {
            'ticket_number': alloc.ticket_number,
            'slot_code': alloc.slot_code,
            'vehicle_plate': alloc.vehicle_plate,
            'entry_time': alloc.entry_time.isoformat(),
            'exit_time': now.isoformat(),
            'duration_minutes': duration_minutes,
            'fee_amount': fee,
            'message': f"Slot {alloc.slot_code} released. Duration: {duration_minutes} min, Total Fee: ₹{fee}",
        }, None
````

## 9. `core/cv_engine.py`

````python
import os
from pathlib import Path
import cv2
import numpy as np
from config import Config

# COCO dataset vehicle class IDs
COCO_VEHICLE_CLASSES = {
    2: 'CAR',
    3: 'MOTORCYCLE',
    5: 'BUS',
    7: 'TRUCK',
}


class CVEvaluationEngine:
    def __init__(self, model_path=Config.YOLO_MODEL_PATH, conf_threshold=Config.DEFAULT_CONFIDENCE_THRESHOLD):
        self.conf_threshold = float(conf_threshold)
        self.model_path = model_path
        self.model = None
        self.use_yolo = False
        self._init_detector()

    def _init_detector(self):
        """Loads Ultralytics YOLOv8 model; falls back gracefully to OpenCV contour detector if unavailable."""
        try:
            ultralytics_dir = Path(Config.BASE_DIR) / '.ultralytics'
            ultralytics_dir.mkdir(parents=True, exist_ok=True)
            os.environ['YOLO_CONFIG_DIR'] = str(ultralytics_dir)

            from ultralytics import YOLO
            if os.path.exists(self.model_path):
                self.model = YOLO(self.model_path)
                self.use_yolo = True
                print(f"[CV Engine] Loaded YOLOv8 model from {self.model_path}")
            else:
                # Only load default weight name if cached or downloadable
                self.model = YOLO('yolov8n.pt')
                self.use_yolo = True
                print("[CV Engine] Loaded YOLOv8 model: yolov8n.pt")
        except Exception as e:
            print(f"[CV Engine] YOLO initialization note: {e}. Using OpenCV contour/feature detector.")
            self.model = None
            self.use_yolo = False

    def detect_vehicles(self, image_bgr, conf_threshold=None):
        """
        Detects vehicles in an image using YOLOv8 with an OpenCV edge/contour fallback.
        Returns list of dicts: [{'bbox': [x1, y1, x2, y2], 'class_name': str, 'confidence': float, 'method': str}]
        """
        threshold = float(conf_threshold) if conf_threshold is not None else self.conf_threshold
        detected_vehicles = []

        if self.use_yolo and self.model is not None:
            try:
                results = self.model(image_bgr, conf=threshold, verbose=False)
                for r in results:
                    for box in r.boxes:
                        cls_id = int(box.cls[0].item())
                        conf = float(box.conf[0].item())
                        if cls_id in COCO_VEHICLE_CLASSES and conf >= threshold:
                            x1, y1, x2, y2 = [int(v) for v in box.xyxy[0].tolist()]
                            detected_vehicles.append({
                                'bbox': [x1, y1, x2, y2],
                                'class_name': COCO_VEHICLE_CLASSES[cls_id],
                                'confidence': round(conf, 2),
                                'method': 'YOLOv8',
                            })
                if detected_vehicles:
                    return detected_vehicles
            except Exception as e:
                print(f"[CV Engine] YOLO inference exception: {e}. Executing OpenCV fallback.")

        # OpenCV Computer Vision fallback:
        # Combine edge contours with foreground fill verification so real vehicles are detected
        # while thin painted bay lines, road arrows, and empty bays are ignored.
        gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
        blurred = cv2.GaussianBlur(gray, (5, 5), 0)
        edges = cv2.Canny(blurred, 45, 135)
        kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))
        closed = cv2.dilate(edges, kernel, iterations=1)

        # Estimate dominant road/asphalt background color dynamically via median
        bg_color = np.median(image_bgr.reshape(-1, 3), axis=0).astype(np.int16)
        color_diff = np.max(np.abs(image_bgr.astype(np.int16) - bg_color), axis=2)
        fg_mask = (color_diff > 16).astype(np.uint8)

        contours, _ = cv2.findContours(closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        h_img, w_img = image_bgr.shape[:2]
        img_area = float(w_img * h_img)
        min_area = img_area * 0.003
        max_area = img_area * 0.05

        for cnt in contours:
            x, y, w, h = cv2.boundingRect(cnt)
            box_area = float(w * h)
            if box_area < min_area or box_area > max_area:
                continue

            aspect_ratio = float(w) / float(h) if h > 0 else 0.0
            if not (0.35 <= aspect_ratio <= 2.4):
                continue

            # Check interior 50% core region: a real vehicle fills its center;
            # empty painted bays and thin lane arrows do not.
            cx1 = x + int(w * 0.25)
            cy1 = y + int(h * 0.25)
            cx2 = max(cx1 + 1, x + int(w * 0.75))
            cy2 = max(cy1 + 1, y + int(h * 0.75))
            core_fg = fg_mask[cy1:cy2, cx1:cx2]
            if core_fg.size == 0:
                continue

            core_fill_ratio = float(np.count_nonzero(core_fg)) / float(core_fg.size)
            if core_fill_ratio < 0.45:
                continue

            roi_edges = edges[y:y + h, x:x + w]
            edge_density = float(np.count_nonzero(roi_edges)) / box_area
            conf = min(0.95, max(0.62, 0.55 + core_fill_ratio * 0.28 + min(0.12, edge_density * 1.5)))
            if conf < threshold:
                continue

            cls_name = 'MOTORCYCLE' if (w < 55 or aspect_ratio < 0.52) else 'CAR'
            if box_area > img_area * 0.035:
                cls_name = 'TRUCK'

            detected_vehicles.append({
                'bbox': [x, y, x + w, y + h],
                'class_name': cls_name,
                'confidence': round(conf, 2),
                'method': 'OpenCV-EdgeContour',
            })

        return detected_vehicles

    @staticmethod
    def calculate_box_overlap(box1, box2):
        """Calculates intersection area between [x1, y1, x2, y2] boxes."""
        ix1 = max(box1[0], box2[0])
        iy1 = max(box1[1], box2[1])
        ix2 = min(box1[2], box2[2])
        iy2 = min(box1[3], box2[3])
        if ix2 > ix1 and iy2 > iy1:
            return float((ix2 - ix1) * (iy2 - iy1))
        return 0.0

    def analyze_parking_occupancy(self, image_bgr, slots_list, conf_threshold=None):
        """
        Detects vehicles in image_bgr, maps them to parking slots via spatial overlap & centroid containment,
        draws HUD annotations, and returns (annotated_image, slot_results, detected_vehicles, summary_stats).
        """
        detected_vehicles = self.detect_vehicles(image_bgr, conf_threshold=conf_threshold)

        slot_results = []
        occupied_count = 0
        vacant_count = 0
        reserved_count = 0
        maintenance_count = 0

        annotated = image_bgr.copy()
        overlay = image_bgr.copy()

        for slot in slots_list:
            slot_poly = slot.get('polygon')
            slot_x = slot['x']
            slot_y = slot['y']
            slot_w = slot['width']
            slot_h = slot['height']
            slot_area = float(max(1, slot_w * slot_h))
            slot_box = [slot_x, slot_y, slot_x + slot_w, slot_y + slot_h]

            if not slot_poly:
                slot_poly = [
                    [slot_x, slot_y],
                    [slot_x + slot_w, slot_y],
                    [slot_x + slot_w, slot_y + slot_h],
                    [slot_x, slot_y + slot_h],
                ]

            is_occupied = False
            matching_vehicle = None
            max_overlap_ratio = 0.0

            for v in detected_vehicles:
                vbox = v['bbox']
                inter_area = self.calculate_box_overlap(slot_box, vbox)
                overlap_ratio = inter_area / slot_area

                vcx = (vbox[0] + vbox[2]) / 2.0
                vcy = (vbox[1] + vbox[3]) / 2.0
                centroid_inside = (slot_x <= vcx <= slot_x + slot_w) and (slot_y <= vcy <= slot_y + slot_h)

                if overlap_ratio >= Config.IOU_OCCUPANCY_THRESHOLD or (centroid_inside and overlap_ratio >= 0.12):
                    if overlap_ratio > max_overlap_ratio:
                        max_overlap_ratio = overlap_ratio
                        is_occupied = True
                        matching_vehicle = v

            current_status = slot.get('status', 'AVAILABLE')

            if is_occupied:
                final_status = 'OCCUPIED'
                occupied_count += 1
                color_bgr = (0, 0, 230)      # RED
                status_text = 'OCCUPIED'
            elif current_status == 'RESERVED':
                final_status = 'RESERVED'
                reserved_count += 1
                color_bgr = (235, 140, 0)    # BLUE
                status_text = 'RESERVED'
            elif current_status == 'MAINTENANCE':
                final_status = 'MAINTENANCE'
                maintenance_count += 1
                color_bgr = (0, 220, 220)    # YELLOW
                status_text = 'MAINTENANCE'
            else:
                final_status = 'AVAILABLE'
                vacant_count += 1
                color_bgr = (0, 200, 0)      # GREEN
                status_text = 'AVAILABLE'

            pts = np.array(slot_poly, np.int32).reshape((-1, 1, 2))
            cv2.fillPoly(overlay, [pts], color_bgr)
            cv2.polylines(annotated, [pts], True, color_bgr, 3)

            header_y = max(20, slot_y - 8)
            badge_text = f"{slot['slot_code']}: {status_text}"
            (text_w, text_h), _ = cv2.getTextSize(badge_text, cv2.FONT_HERSHEY_SIMPLEX, 0.48, 2)
            cv2.rectangle(annotated, (slot_x, header_y - text_h - 4), (slot_x + text_w + 8, header_y + 4), color_bgr, -1)
            cv2.putText(annotated, badge_text, (slot_x + 4, header_y), cv2.FONT_HERSHEY_SIMPLEX, 0.48, (255, 255, 255), 1)

            slot_results.append({
                'slot_code': slot['slot_code'],
                'zone': slot['zone'],
                'slot_type': slot.get('slot_type', 'REGULAR'),
                'status': final_status,
                'is_occupied': is_occupied,
                'overlap_ratio': round(max_overlap_ratio, 2),
                'vehicle_type': matching_vehicle['class_name'] if matching_vehicle else None,
                'detection_confidence': matching_vehicle['confidence'] if matching_vehicle else None,
            })

        cv2.addWeighted(overlay, 0.35, annotated, 0.65, 0, annotated)

        for v in detected_vehicles:
            bx1, by1, bx2, by2 = v['bbox']
            cv2.rectangle(annotated, (bx1, by1), (bx2, by2), (255, 0, 255), 2)
            label = f"{v['class_name']} {int(v['confidence'] * 100)}%"
            (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.5, 1)
            cv2.rectangle(annotated, (bx1, max(0, by1 - th - 6)), (bx1 + tw + 6, by1), (255, 0, 255), -1)
            cv2.putText(annotated, label, (bx1 + 3, max(12, by1 - 4)), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)

        hud_bg = annotated[10:90, 10:400]
        if hud_bg.shape[0] > 0 and hud_bg.shape[1] > 0:
            black_rect = np.zeros_like(hud_bg)
            cv2.addWeighted(black_rect, 0.72, hud_bg, 0.28, 0, hud_bg)
            annotated[10:90, 10:400] = hud_bg

        cv2.putText(annotated, 'AI SMART PARKING VISION SYSTEM', (20, 32), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 255, 255), 2)
        cv2.putText(annotated, f"Total Slots: {len(slots_list)} | Vehicles: {len(detected_vehicles)}", (20, 52), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1)
        cv2.putText(annotated, f"Vacant: {vacant_count} | Occupied: {occupied_count} | Res: {reserved_count}", (20, 72), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (100, 255, 100), 1)

        avg_conf = 0.0
        if detected_vehicles:
            avg_conf = sum(v['confidence'] for v in detected_vehicles) / len(detected_vehicles)

        summary_stats = {
            'total_slots': len(slots_list),
            'vacant_count': vacant_count,
            'occupied_count': occupied_count,
            'reserved_count': reserved_count,
            'maintenance_count': maintenance_count,
            'vehicles_detected': len(detected_vehicles),
            'avg_confidence': round(avg_conf, 2),
            'occupancy_rate_pct': round((occupied_count / len(slots_list) * 100.0), 1) if slots_list else 0.0,
        }

        return annotated, slot_results, detected_vehicles, summary_stats
````

## 10. `core/sample_generator.py`

````python
import os
from datetime import datetime
import cv2
import numpy as np
from config import Config
from core.slot_manager import DEFAULT_SLOTS_CONFIG


class ParkingSampleGenerator:
    """
    Generates realistic parking lot benchmark images and CCTV video clips
    matching the exact coordinates in DEFAULT_SLOTS_CONFIG.
    """

    @staticmethod
    def draw_realistic_car(img, cx, cy, width, height, color_bgr):
        """Draws a top-down vehicle with shadow, chassis, windshields, roof, and lights."""
        x1 = cx - width // 2
        y1 = cy - height // 2
        x2 = cx + width // 2
        y2 = cy + height // 2

        cv2.ellipse(img, (cx, cy + 4), (width // 2 + 6, height // 2 + 8), 0, 0, 360, (30, 30, 30), -1)
        cv2.rectangle(img, (x1, y1), (x2, y2), color_bgr, -1)
        darker = tuple(max(0, c - 40) for c in color_bgr)
        cv2.rectangle(img, (x1, y1), (x2, y2), darker, 2)

        glass_color = (60, 50, 40)
        cv2.rectangle(img, (x1 + 6, y1 + 15), (x2 - 6, y1 + 40), glass_color, -1)
        cv2.rectangle(img, (x1 + 6, y2 - 40), (x2 - 6, y2 - 15), glass_color, -1)
        cv2.rectangle(img, (x1 + 10, y1 + 40), (x2 - 10, y2 - 40), darker, -1)
        cv2.rectangle(img, (x1 + 4, y1 + 42), (x1 + 9, y2 - 42), glass_color, -1)
        cv2.rectangle(img, (x2 - 9, y1 + 42), (x2 - 4, y2 - 42), glass_color, -1)

        # Headlights & taillights
        cv2.circle(img, (x1 + 8, y1 + 3), 4, (180, 255, 255), -1)
        cv2.circle(img, (x2 - 8, y1 + 3), 4, (180, 255, 255), -1)
        cv2.circle(img, (x1 + 8, y2 - 3), 4, (0, 0, 230), -1)
        cv2.circle(img, (x2 - 8, y2 - 3), 4, (0, 0, 230), -1)

    @classmethod
    def generate_parking_scene(cls, occupied_codes=('A-01', 'A-04', 'B-02', 'B-05', 'C-02', 'EV-01', 'EV-03')):
        """Renders a 1320x700 aerial parking lot image."""
        width, height = 1320, 700
        scene = np.full((height, width, 3), 48, dtype=np.uint8)

        # Central drive aisle & yellow dashed divider
        cv2.rectangle(scene, (40, 280), (1280, 420), (55, 55, 55), -1)
        for x in range(60, 1260, 40):
            cv2.line(scene, (x, 350), (x + 20, 350), (0, 215, 255), 3)

        cv2.arrowedLine(scene, (200, 320), (320, 320), (220, 220, 220), 4, tipLength=0.3)
        cv2.arrowedLine(scene, (900, 380), (780, 380), (220, 220, 220), 4, tipLength=0.3)

        cv2.rectangle(scene, (10, 270), (40, 430), (0, 140, 255), -1)
        cv2.putText(scene, 'ENTRANCE', (12, 360), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 2)

        colors = [
            (190, 40, 30),
            (30, 30, 180),
            (210, 210, 210),
            (35, 120, 35),
            (20, 20, 20),
            (200, 160, 40),
        ]

        for slot in DEFAULT_SLOTS_CONFIG:
            sx, sy, sw, sh = slot['x'], slot['y'], slot['w'], slot['h']
            cv2.rectangle(scene, (sx, sy), (sx + sw, sy + sh), (42, 42, 42), -1)
            cv2.rectangle(scene, (sx, sy), (sx + sw, sy + sh), (220, 220, 220), 2)

            stopper_y = sy + sh - 15 if sy > 300 else sy + 15
            cv2.rectangle(scene, (sx + 10, stopper_y - 4), (sx + sw - 10, stopper_y + 4), (100, 100, 100), -1)

            text_y = sy + 35 if sy > 300 else sy + sh - 25
            cv2.putText(scene, slot['code'], (sx + 12, text_y), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (160, 160, 160), 1)

            if slot['type'] == 'EV':
                cv2.putText(scene, '[EV]', (sx + sw - 42, text_y), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (255, 200, 0), 1)
            elif slot['type'] == 'ACCESSIBLE':
                cv2.putText(scene, '[PRM]', (sx + sw - 48, text_y), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (255, 120, 0), 1)

            if slot['code'] in occupied_codes:
                car_cx = sx + sw // 2
                car_cy = sy + sh // 2
                car_w = int(sw * 0.78)
                car_h = int(sh * 0.82)
                color = colors[sum(ord(ch) for ch in slot['code']) % len(colors)]
                cls.draw_realistic_car(scene, car_cx, car_cy, car_w, car_h, color)

        return scene

    @classmethod
    def ensure_sample_media(cls):
        """Generates sample test images and short CCTV video in static/sample_media/."""
        target_dir = Config.SAMPLE_MEDIA_FOLDER
        os.makedirs(target_dir, exist_ok=True)
        os.makedirs(Config.UPLOAD_FOLDER, exist_ok=True)
        os.makedirs(Config.PROCESSED_FOLDER, exist_ok=True)

        img_day_path = target_dir / 'sample_parking_lot_day.jpg'
        if not img_day_path.exists():
            img1 = cls.generate_parking_scene(occupied_codes=['A-01', 'A-04', 'B-02', 'B-05', 'C-02', 'EV-01', 'EV-03'])
            cv2.imwrite(str(img_day_path), img1)

        img_busy_path = target_dir / 'sample_parking_lot_busy.jpg'
        if not img_busy_path.exists():
            img2 = cls.generate_parking_scene(occupied_codes=[
                'A-01', 'A-02', 'A-03', 'A-05', 'B-01', 'B-02', 'B-03',
                'C-01', 'C-03', 'C-05', 'EV-01', 'EV-02', 'EV-04',
            ])
            cv2.imwrite(str(img_busy_path), img2)

        video_path = target_dir / 'sample_parking_cctv.mp4'
        if not video_path.exists():
            cls.generate_sample_video(str(video_path))

    @classmethod
    def generate_sample_video(cls, output_path, num_frames=45):
        """Generates an MP4 CCTV clip showing a vehicle entering and parking in A-05."""
        fourcc = cv2.VideoWriter_fourcc(*'mp4v')
        fps = 10
        width, height = 1320, 700
        out = cv2.VideoWriter(output_path, fourcc, fps, (width, height))

        base = cls.generate_parking_scene(occupied_codes=['A-01', 'B-02', 'C-03', 'EV-02'])
        start_x, start_y = 60, 320
        target_x, target_y = 545, 180

        for i in range(num_frames):
            frame = base.copy()
            progress = float(i) / max(1, num_frames - 1)

            if progress < 0.6:
                t = progress / 0.6
                cx = int(start_x + t * (target_x - start_x))
                cy = start_y
            else:
                t = (progress - 0.6) / 0.4
                cx = target_x
                cy = int(start_y + t * (target_y - start_y))

            cls.draw_realistic_car(frame, cx, cy, 70, 130, (220, 70, 20))
            ts = f"CAM-01 [ENTRANCE & NORTH BAY] | FRAME {i + 1:03d}/{num_frames} | {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}"
            cv2.putText(frame, ts, (width - 640, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0, 255, 0), 1)
            out.write(frame)

        out.release()
````

## 11. `api/__init__.py`

````python
# REST API blueprint package
````

## 12. `api/parking_api.py`

````python
from flask import Blueprint, jsonify, request
from core.slot_manager import SlotManager
from models.database import db, ParkingSlot, AllocationLog, CVDetectionLog

parking_bp = Blueprint('parking_api', __name__, url_prefix='/api/parking')


@parking_bp.route('/slots', methods=['GET'])
def get_slots():
    """Returns all parking slots with real-time status and coordinates."""
    slots = SlotManager.get_all_slots()
    return jsonify({
        'status': 'success',
        'count': len(slots),
        'slots': [s.to_dict() for s in slots],
    })


@parking_bp.route('/stats', methods=['GET'])
def get_stats():
    """Returns overall parking statistics and utilization."""
    stats = SlotManager.get_overall_stats()
    return jsonify({
        'status': 'success',
        'stats': stats,
    })


@parking_bp.route('/zones', methods=['GET'])
def get_zone_stats():
    """Returns occupancy and congestion percentages grouped by zone."""
    zones = SlotManager.get_zone_congestion()
    return jsonify({
        'status': 'success',
        'zones': zones,
    })


@parking_bp.route('/slots/<slot_code>/status', methods=['POST'])
def update_slot(slot_code):
    """Admin or sensor override for slot status."""
    data = request.get_json() or {}
    new_status = data.get('status')
    vehicle_plate = data.get('vehicle_plate')
    vehicle_type = data.get('vehicle_type')

    if not new_status:
        return jsonify({'status': 'error', 'message': 'Missing status parameter'}), 400

    slot, msg = SlotManager.update_slot_status(slot_code, new_status, vehicle_plate, vehicle_type)
    if not slot:
        return jsonify({'status': 'error', 'message': msg}), 400

    return jsonify({
        'status': 'success',
        'message': msg,
        'slot': slot.to_dict(),
    })


@parking_bp.route('/reset', methods=['POST'])
def reset_slots():
    """Resets all slots and demo logs cleanly back to baseline demonstration state."""
    AllocationLog.query.delete()
    CVDetectionLog.query.delete()
    ParkingSlot.query.delete()
    db.session.commit()
    SlotManager.initialize_default_slots()
    return jsonify({
        'status': 'success',
        'message': 'Parking layout reset to default state successfully',
    })
````

## 13. `api/allocation_api.py`

````python
from datetime import datetime, timedelta, timezone
from flask import Blueprint, jsonify, request
from config import Config
from core.allocation_engine import DynamicAllocationEngine
from models.database import AllocationLog

allocation_bp = Blueprint('allocation_api', __name__, url_prefix='/api/allocation')


@allocation_bp.route('/evaluate', methods=['POST'])
def evaluate():
    """Simulates dynamic slot scoring for user parameters without locking slots."""
    data = request.get_json() or {}
    vehicle_type = data.get('vehicle_type', 'CAR')
    requires_ev = bool(data.get('requires_ev_charging', False))
    accessible_pass = bool(data.get('has_accessible_pass', False))
    preferred_zone = data.get('preferred_zone', None)

    w_dist = data.get('w_distance', Config.WEIGHT_DISTANCE)
    w_cong = data.get('w_congestion', Config.WEIGHT_CONGESTION)
    w_prio = data.get('w_priority', Config.WEIGHT_PRIORITY)

    engine = DynamicAllocationEngine(w_dist=w_dist, w_cong=w_cong, w_prio=w_prio)
    candidates, err = engine.evaluate_slots(
        vehicle_type=vehicle_type,
        requires_ev_charging=requires_ev,
        has_accessible_pass=accessible_pass,
        preferred_zone=preferred_zone,
    )

    if err and not candidates:
        return jsonify({'status': 'error', 'message': err}), 400

    results = [
        {
            'slot_code': c['slot'].slot_code,
            'zone': c['slot'].zone,
            'slot_type': c['slot'].slot_type,
            'distance_m': c['slot'].distance_from_entrance,
            'total_score': c['total_score'],
            'breakdown': c['breakdown'],
            'explanation': c['explanation'],
            'reasons': c['reasons'],
        }
        for c in candidates
    ]

    return jsonify({
        'status': 'success',
        'candidates_count': len(results),
        'recommended_slot': results[0] if results else None,
        'candidates': results,
    })


@allocation_bp.route('/request', methods=['POST'])
def request_slot():
    """Submits a driver parking allocation request, locks optimal bay, and issues pass."""
    data = request.get_json() or {}
    vehicle_plate = data.get('vehicle_plate', '').strip().upper()
    vehicle_type = data.get('vehicle_type', 'CAR').strip().upper()
    driver_name = data.get('driver_name', 'Guest Driver').strip()
    requires_ev = bool(data.get('requires_ev_charging', False))
    accessible_pass = bool(data.get('has_accessible_pass', False))
    preferred_zone = data.get('preferred_zone', None)

    if not vehicle_plate:
        return jsonify({'status': 'error', 'message': 'Vehicle License Plate number is required.'}), 400

    w_dist = data.get('w_distance', Config.WEIGHT_DISTANCE)
    w_cong = data.get('w_congestion', Config.WEIGHT_CONGESTION)
    w_prio = data.get('w_priority', Config.WEIGHT_PRIORITY)

    engine = DynamicAllocationEngine(w_dist=w_dist, w_cong=w_cong, w_prio=w_prio)
    allocation_result, err = engine.allocate_best_slot(
        vehicle_plate=vehicle_plate,
        vehicle_type=vehicle_type,
        driver_name=driver_name,
        requires_ev_charging=requires_ev,
        has_accessible_pass=accessible_pass,
        preferred_zone=preferred_zone,
    )

    if err:
        return jsonify({'status': 'error', 'message': err}), 400

    return jsonify({
        'status': 'success',
        'message': f"Slot {allocation_result['slot']['slot_code']} successfully allocated!",
        'data': allocation_result,
    })


@allocation_bp.route('/lookup', methods=['GET'])
def lookup_bill():
    """Previews live checkout duration and billing amount for an active ticket or plate."""
    key = request.args.get('key', '').strip()
    if not key:
        return jsonify({'status': 'error', 'message': 'Ticket number or vehicle plate is required.'}), 400

    result, err = DynamicAllocationEngine.preview_checkout(key)
    if err:
        return jsonify({'status': 'error', 'message': err}), 404

    return jsonify({
        'status': 'success',
        'data': result,
    })


@allocation_bp.route('/release', methods=['POST'])
def release_slot():
    """Releases slot when vehicle exits; calculates duration and bill."""
    data = request.get_json() or {}
    ticket_or_plate = data.get('ticket_number') or data.get('vehicle_plate')

    if not ticket_or_plate:
        return jsonify({'status': 'error', 'message': 'Ticket number or vehicle plate is required.'}), 400

    result, err = DynamicAllocationEngine.release_slot(ticket_or_plate.strip().upper())
    if err:
        return jsonify({'status': 'error', 'message': err}), 400

    return jsonify({
        'status': 'success',
        'message': result.get('message', 'Slot released successfully.'),
        'data': result,
    })


@allocation_bp.route('/logs', methods=['GET'])
def get_logs():
    """Returns recent parking activity logs."""
    status_filter = request.args.get('status')
    limit = int(request.args.get('limit', 50))

    query = AllocationLog.query.order_by(AllocationLog.entry_time.desc())
    if status_filter:
        query = query.filter_by(status=status_filter.upper())

    logs = query.limit(limit).all()
    return jsonify({
        'status': 'success',
        'count': len(logs),
        'logs': [l.to_dict() for l in logs],
    })


@allocation_bp.route('/analytics', methods=['GET'])
def get_analytics():
    """Generates live parking analytics directly from the SQLite database."""
    now = datetime.now(timezone.utc)
    all_logs = AllocationLog.query.all()

    total_allocations = len(all_logs)
    completed_logs = [l for l in all_logs if l.status == 'COMPLETED']
    active_logs = [l for l in all_logs if l.status == 'ACTIVE']

    total_revenue = sum(c.fee_amount or 0.0 for c in completed_logs)
    durations = [c.duration_minutes for c in completed_logs if c.duration_minutes is not None]
    avg_duration = round(sum(durations) / len(durations)) if durations else 0

    type_counts = {'CAR': 0, 'EV': 0, 'MOTORCYCLE': 0, 'TRUCK': 0, 'ACCESSIBLE': 0}
    for log in all_logs:
        vt = (log.vehicle_type or 'CAR').upper()
        type_counts[vt] = type_counts.get(vt, 0) + 1

    hours = [(now - timedelta(hours=i)).strftime('%H:00') for i in reversed(range(8))]
    hourly_entries = [0] * len(hours)
    for log in all_logs:
        if log.entry_time:
            log_hour = log.entry_time.strftime('%H:00')
            if log_hour in hours:
                hourly_entries[hours.index(log_hour)] += 1

    days = [(now - timedelta(days=i)).strftime('%a') for i in reversed(range(7))]
    daily_entries = [0] * len(days)
    for log in all_logs:
        if log.entry_time:
            log_day = log.entry_time.strftime('%a')
            if log_day in days:
                daily_entries[days.index(log_day)] += 1

    return jsonify({
        'status': 'success',
        'metrics': {
            'total_allocations': total_allocations,
            'active_allocations': len(active_logs),
            'completed_allocations': len(completed_logs),
            'total_revenue': round(total_revenue, 2),
            'avg_parking_duration_min': avg_duration,
        },
        'charts': {
            'vehicle_types': {
                'labels': list(type_counts.keys()),
                'data': list(type_counts.values()),
            },
            'hourly_activity': {
                'labels': hours,
                'data': hourly_entries,
            },
            'weekly_trend': {
                'labels': days,
                'data': daily_entries,
            },
        },
    })
````

## 14. `api/cv_api.py`

````python
import os
import uuid
from datetime import datetime, timezone
import cv2
import numpy as np
from flask import Blueprint, jsonify, request
from werkzeug.utils import secure_filename

from config import Config
from core.cv_engine import CVEvaluationEngine
from core.sample_generator import ParkingSampleGenerator
from core.slot_manager import SlotManager
from models.database import db, CVDetectionLog, ParkingSlot

cv_bp = Blueprint('cv_api', __name__, url_prefix='/api/cv')

cv_engine = CVEvaluationEngine()

ALLOWED_IMAGE_EXTENSIONS = {'png', 'jpg', 'jpeg', 'webp', 'bmp'}
ALLOWED_VIDEO_EXTENSIONS = {'mp4', 'avi', 'mov', 'mkv'}


def allowed_file(filename, allowed_set):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in allowed_set


def _parse_confidence():
    """Extracts optional confidence threshold from query params, JSON body, or form data."""
    raw = request.args.get('confidence')
    if raw is None and request.is_json:
        raw = (request.get_json(silent=True) or {}).get('confidence')
    if raw is None and 'confidence' in request.form:
        raw = request.form.get('confidence')
    if raw is None:
        return None
    try:
        val = float(raw)
        return max(0.05, min(0.95, val))
    except (TypeError, ValueError):
        return None


@cv_bp.route('/status', methods=['GET'])
def get_cv_status():
    """Returns AI model and CV engine configuration info."""
    return jsonify({
        'status': 'success',
        'yolo_active': cv_engine.use_yolo,
        'model_name': 'YOLOv8 Nano (yolov8n.pt)' if cv_engine.use_yolo else 'OpenCV Native Feature Detector',
        'confidence_threshold': cv_engine.conf_threshold,
        'iou_occupancy_threshold': Config.IOU_OCCUPANCY_THRESHOLD,
        'classes_detected': ['CAR', 'MOTORCYCLE', 'BUS', 'TRUCK'],
    })


@cv_bp.route('/sample-media', methods=['GET'])
def list_sample_media():
    """Lists bundled benchmark test images and videos for 1-click evaluation."""
    ParkingSampleGenerator.ensure_sample_media()
    sample_dir = Config.SAMPLE_MEDIA_FOLDER
    items = []
    for f in sorted(os.listdir(sample_dir)):
        path = os.path.join(sample_dir, f)
        if os.path.isfile(path):
            is_video = f.lower().endswith(('.mp4', '.avi', '.mov', '.mkv'))
            items.append({
                'name': f,
                'type': 'video' if is_video else 'image',
                'url': f'/static/sample_media/{f}',
                'size_kb': round(os.path.getsize(path) / 1024, 1),
            })
    return jsonify({'status': 'success', 'samples': items})


@cv_bp.route('/process-image', methods=['POST'])
def process_image():
    """Runs vehicle detection & slot IoU mapping on uploaded or sample image."""
    ParkingSampleGenerator.ensure_sample_media()
    image_path = None
    original_filename = 'sample_parking_lot_day.jpg'

    if 'image' in request.files:
        file = request.files['image']
        if file and allowed_file(file.filename, ALLOWED_IMAGE_EXTENSIONS):
            ext = file.filename.rsplit('.', 1)[1].lower()
            original_filename = secure_filename(file.filename)
            unique_name = f"upload_{uuid.uuid4().hex[:8]}.{ext}"
            image_path = str(Config.UPLOAD_FOLDER / unique_name)
            file.save(image_path)
    elif request.is_json and 'sample_name' in (request.get_json(silent=True) or {}):
        sample_name = secure_filename(request.get_json().get('sample_name', ''))
        image_path = str(Config.SAMPLE_MEDIA_FOLDER / sample_name)
        original_filename = sample_name
    elif 'sample_name' in request.form:
        sample_name = secure_filename(request.form.get('sample_name', ''))
        image_path = str(Config.SAMPLE_MEDIA_FOLDER / sample_name)
        original_filename = sample_name

    if not image_path or not os.path.exists(image_path):
        image_path = str(Config.SAMPLE_MEDIA_FOLDER / 'sample_parking_lot_day.jpg')
        original_filename = 'sample_parking_lot_day.jpg'

    frame = cv2.imread(image_path)
    if frame is None:
        return jsonify({'status': 'error', 'message': 'Failed to read input image'}), 400

    conf_threshold = _parse_confidence()
    slots = [s.to_dict() for s in SlotManager.get_all_slots()]
    annotated_frame, slot_results, detections, stats = cv_engine.analyze_parking_occupancy(
        frame, slots, conf_threshold=conf_threshold
    )

    out_filename = f"processed_{uuid.uuid4().hex[:8]}.jpg"
    out_path = Config.PROCESSED_FOLDER / out_filename
    cv2.imwrite(str(out_path), annotated_frame)

    sync_db = request.args.get('sync_db', 'true').lower() == 'true'
    if sync_db:
        now = datetime.now(timezone.utc)
        for res in slot_results:
            slot_obj = ParkingSlot.query.filter_by(slot_code=res['slot_code']).first()
            if not slot_obj:
                continue
            if res['status'] == 'OCCUPIED':
                slot_obj.status = 'OCCUPIED'
                slot_obj.current_vehicle_type = res.get('vehicle_type') or 'CAR'
                slot_obj.last_status_change = now
            elif slot_obj.status == 'OCCUPIED' and res['status'] == 'AVAILABLE':
                slot_obj.status = 'AVAILABLE'
                slot_obj.current_vehicle_plate = None
                slot_obj.current_vehicle_type = None
                slot_obj.last_status_change = now
        db.session.commit()

    det_log = CVDetectionLog(
        source_filename=original_filename,
        source_type='IMAGE',
        vehicles_detected=stats['vehicles_detected'],
        occupied_slots=stats['occupied_count'],
        vacant_slots=stats['vacant_count'],
        avg_confidence=stats['avg_confidence'],
        processed_image_url=f'/static/processed/{out_filename}',
    )
    db.session.add(det_log)
    db.session.commit()

    return jsonify({
        'status': 'success',
        'stats': stats,
        'detections': detections,
        'slot_results': slot_results,
        'processed_image_url': f'/static/processed/{out_filename}',
        'original_filename': original_filename,
    })


@cv_bp.route('/process-video', methods=['POST'])
def process_video():
    """Processes video frame-by-frame, extracts keyframes, and runs occupancy detection."""
    ParkingSampleGenerator.ensure_sample_media()
    video_path = None
    original_filename = 'sample_parking_cctv.mp4'

    if 'video' in request.files:
        file = request.files['video']
        if file and allowed_file(file.filename, ALLOWED_VIDEO_EXTENSIONS):
            ext = file.filename.rsplit('.', 1)[1].lower()
            original_filename = secure_filename(file.filename)
            unique_name = f"video_{uuid.uuid4().hex[:8]}.{ext}"
            video_path = str(Config.UPLOAD_FOLDER / unique_name)
            file.save(video_path)
    elif request.is_json and 'sample_name' in (request.get_json(silent=True) or {}):
        sample_name = secure_filename(request.get_json().get('sample_name', ''))
        video_path = str(Config.SAMPLE_MEDIA_FOLDER / sample_name)
        original_filename = sample_name
    elif 'sample_name' in request.form:
        sample_name = secure_filename(request.form.get('sample_name', ''))
        video_path = str(Config.SAMPLE_MEDIA_FOLDER / sample_name)
        original_filename = sample_name

    if not video_path or not os.path.exists(video_path):
        video_path = str(Config.SAMPLE_MEDIA_FOLDER / 'sample_parking_cctv.mp4')
        original_filename = 'sample_parking_cctv.mp4'

    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        return jsonify({'status': 'error', 'message': 'Could not open video file'}), 400

    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    fps = cap.get(cv2.CAP_PROP_FPS) or 10.0
    duration_sec = round(total_frames / fps, 1) if fps > 0 else 0.0

    conf_threshold = _parse_confidence()
    slots = [s.to_dict() for s in SlotManager.get_all_slots()]

    num_samples = min(6, max(1, total_frames))
    sample_indices = np.linspace(0, max(0, total_frames - 1), num=num_samples, dtype=int)

    frames_results = []
    latest_processed_url = None
    last_slot_results = []
    last_detections = []
    last_stats = {}

    for idx in sample_indices:
        cap.set(cv2.CAP_PROP_POS_FRAMES, int(idx))
        ret, frame = cap.read()
        if not ret or frame is None:
            continue

        annotated, slot_res, dets, stats = cv_engine.analyze_parking_occupancy(
            frame, slots, conf_threshold=conf_threshold
        )

        out_fname = f"vid_frame_{uuid.uuid4().hex[:8]}.jpg"
        out_p = Config.PROCESSED_FOLDER / out_fname
        cv2.imwrite(str(out_p), annotated)
        latest_processed_url = f'/static/processed/{out_fname}'

        last_slot_results = slot_res
        last_detections = dets
        last_stats = stats

        frames_results.append({
            'frame_index': int(idx),
            'timestamp_sec': round(float(idx) / fps, 2) if fps > 0 else 0.0,
            'image_url': latest_processed_url,
            'stats': stats,
            'detections_count': len(dets),
        })

    cap.release()

    if last_stats:
        det_log = CVDetectionLog(
            source_filename=original_filename,
            source_type='VIDEO',
            vehicles_detected=last_stats['vehicles_detected'],
            occupied_slots=last_stats['occupied_count'],
            vacant_slots=last_stats['vacant_count'],
            avg_confidence=last_stats['avg_confidence'],
            processed_image_url=latest_processed_url,
        )
        db.session.add(det_log)
        db.session.commit()

    return jsonify({
        'status': 'success',
        'video_name': original_filename,
        'total_frames': total_frames,
        'fps': round(fps, 1),
        'duration_sec': duration_sec,
        'keyframes': frames_results,
        'latest_annotated_frame': latest_processed_url,
        'stats': last_stats,
        'slot_results': last_slot_results,
        'detections': last_detections,
    })
````

## 15. `static/css/style.css`

````css
:root {
    --surface-bg: #0c1118;
    --surface-card: #141b26;
    --surface-elevated: #1b2432;
    --surface-input: #0f151f;
    --border-subtle: #253042;
    --border-strong: #334155;
    --accent-primary: #2563eb;
    --accent-success: #16a34a;
    --accent-danger: #dc2626;
    --accent-warning: #d97706;
    --accent-info: #0891b2;
    --text-main: #f1f5f9;
    --text-secondary: #cbd5e1;
    --text-muted: #8b9bb0;
    --font-sans: 'Inter', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
    --font-mono: 'JetBrains Mono', ui-monospace, monospace;
}

body {
    background-color: var(--surface-bg);
    color: var(--text-main);
    font-family: var(--font-sans);
    font-size: 0.9375rem;
    line-height: 1.5;
    overflow-x: hidden;
}

.font-mono {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
}

.tabular-nums {
    font-variant-numeric: tabular-nums;
}

.fs-7 { font-size: 0.875rem; }
.fs-8 { font-size: 0.75rem; }

/* Navigation */
.ops-navbar {
    background-color: #101620;
    border-bottom: 1px solid var(--border-subtle);
}

.ops-navbar .nav-link {
    color: var(--text-muted);
    font-weight: 500;
    font-size: 0.875rem;
    padding: 0.45rem 0.85rem;
    border-radius: 0.45rem;
    transition: color 0.15s ease, background-color 0.15s ease;
}

.ops-navbar .nav-link:hover {
    color: var(--text-main);
    background-color: rgba(255, 255, 255, 0.05);
}

.ops-navbar .nav-link.active {
    color: #ffffff;
    background-color: var(--surface-elevated);
    border: 1px solid var(--border-strong);
}

/* Panels & Cards (clean flat surfaces, no flashy blur/neon) */
.panel-card,
.glass-card {
    background-color: var(--surface-card);
    border: 1px solid var(--border-subtle);
    border-radius: 0.65rem;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
}

.panel-subcard {
    background-color: var(--surface-elevated);
    border: 1px solid var(--border-subtle);
    border-radius: 0.5rem;
}

/* Explicit dark surface & text utilities so all Bootstrap controls stay high-contrast */
.bg-slate-950 { background-color: #090d14 !important; }
.bg-slate-900 { background-color: var(--surface-input) !important; }
.bg-slate-800 { background-color: var(--surface-elevated) !important; }
.text-slate-100 { color: #f1f5f9 !important; }
.text-slate-300 { color: #cbd5e1 !important; }
.text-slate-400 { color: #8b9bb0 !important; }
.text-slate-500 { color: #64748b !important; }
.text-slate-600 { color: #475569 !important; }
.border-slate-700 { border-color: var(--border-strong) !important; }
.border-slate-800 { border-color: var(--border-subtle) !important; }

.form-control,
.form-select {
    background-color: var(--surface-input) !important;
    border: 1px solid var(--border-strong) !important;
    color: var(--text-main) !important;
}

.form-control::placeholder {
    color: #64748b !important;
}

.form-control:focus,
.form-select:focus {
    background-color: var(--surface-input) !important;
    color: #ffffff !important;
    border-color: var(--accent-primary) !important;
    box-shadow: 0 0 0 0.2rem rgba(37, 99, 235, 0.22) !important;
}

.modal-content {
    background-color: var(--surface-card) !important;
    border: 1px solid var(--border-strong) !important;
    color: var(--text-main) !important;
}

.table-dark {
    --bs-table-bg: transparent;
    --bs-table-striped-bg: rgba(255, 255, 255, 0.02);
    --bs-table-hover-bg: rgba(255, 255, 255, 0.04);
    border-color: var(--border-subtle);
}

/* Brand Wordmark & Traffic-Signal Parking Dots */
.brand-signal-dots {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 7px;
    border-radius: 999px;
    background-color: #0b1017;
    border: 1px solid var(--border-strong);
}

.signal-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    display: inline-block;
}
.signal-dot-red    { background-color: #ef4444; box-shadow: 0 0 6px rgba(239, 68, 68, 0.6); }
.signal-dot-yellow { background-color: #facc15; box-shadow: 0 0 6px rgba(250, 204, 21, 0.6); }
.signal-dot-green  { background-color: #22c55e; box-shadow: 0 0 6px rgba(34, 197, 94, 0.6); }

.brand-smart   { color: #f8fafc; }
.brand-ai      { color: #facc15; }
.brand-parking { color: #22c55e; }

/* KPI Metric Tiles with Clean Status Color Accents */
.metric-tile {
    background-color: var(--surface-card);
    border: 1px solid var(--border-subtle);
    border-top: 3px solid var(--border-strong);
    border-radius: 0.65rem;
    padding: 1rem 1.125rem;
    height: 100%;
    transition: transform 0.15s ease, border-color 0.15s ease;
}

.metric-tile:hover {
    transform: translateY(-2px);
}

.metric-tile-blue   { border-top-color: #3b82f6; background: linear-gradient(180deg, rgba(59, 130, 246, 0.08) 0%, var(--surface-card) 65%); }
.metric-tile-green  { border-top-color: #22c55e; background: linear-gradient(180deg, rgba(34, 197, 94, 0.09) 0%, var(--surface-card) 65%); }
.metric-tile-red    { border-top-color: #ef4444; background: linear-gradient(180deg, rgba(239, 68, 68, 0.09) 0%, var(--surface-card) 65%); }
.metric-tile-yellow { border-top-color: #facc15; background: linear-gradient(180deg, rgba(250, 204, 21, 0.09) 0%, var(--surface-card) 65%); }
.metric-tile-cyan   { border-top-color: #06b6d4; background: linear-gradient(180deg, rgba(6, 182, 212, 0.08) 0%, var(--surface-card) 65%); }

.metric-label {
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--text-muted);
    text-transform: uppercase;
    letter-spacing: 0.03em;
}

.metric-value {
    font-size: 1.75rem;
    font-weight: 700;
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
}

/* Subtle live dot */
.status-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    display: inline-block;
}

.status-dot-live {
    background-color: #22c55e;
}

/* Compact bay status grid tile */
.bay-tile {
    background-color: var(--surface-elevated);
    border: 1px solid var(--border-subtle);
    border-radius: 0.45rem;
    padding: 0.5rem 0.35rem;
    text-align: center;
    cursor: pointer;
    transition: border-color 0.15s ease, background-color 0.15s ease, transform 0.12s ease;
}

.bay-tile:hover {
    transform: translateY(-1px);
    border-color: #64748b;
}

.bay-tile.bay-available { border-left: 3px solid #22c55e; background-color: rgba(34, 197, 94, 0.09); }
.bay-tile.bay-occupied  { border-left: 3px solid #ef4444; background-color: rgba(239, 68, 68, 0.09); }
.bay-tile.bay-reserved  { border-left: 3px solid #3b82f6; background-color: rgba(59, 130, 246, 0.09); }
.bay-tile.bay-maint     { border-left: 3px solid #facc15; background-color: rgba(250, 204, 21, 0.09); }

/* Zone Color Accent Cards */
.zone-card-a  { border-left: 3px solid #3b82f6; }
.zone-card-b  { border-left: 3px solid #facc15; }
.zone-card-c  { border-left: 3px solid #ef4444; }
.zone-card-ev { border-left: 3px solid #22c55e; }

.hero-accent-bar {
    height: 3px;
    background: linear-gradient(90deg, #ef4444 0%, #facc15 50%, #22c55e 100%);
    border-radius: 999px;
}

/* Digital Parking Pass */
.ticket-card {
    background-color: var(--surface-elevated);
    border: 1px solid var(--border-strong);
    border-top: 4px solid var(--accent-primary);
    border-radius: 0.75rem;
    position: relative;
}

.cursor-pointer { cursor: pointer; }

.ops-footer {
    background-color: #101620;
    border-top: 1px solid var(--border-subtle);
    color: var(--text-muted);
}

::-webkit-scrollbar {
    width: 7px;
    height: 7px;
}
::-webkit-scrollbar-track {
    background: var(--surface-bg);
}
::-webkit-scrollbar-thumb {
    background: #334155;
    border-radius: 4px;
}
::-webkit-scrollbar-thumb:hover {
    background: #475569;
}
````

## 16. `static/js/admin_dashboard.js`

````javascript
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
````

## 17. `static/js/cv_detector.js`

````javascript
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
````

## 18. `static/js/parking_map.js`

````javascript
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
````

## 19. `static/js/allocation_simulator.js`

````javascript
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
````

## 20. `static/js/driver_portal.js`

````javascript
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
````

## 21. `templates/base.html`

````html
<!DOCTYPE html>
<html lang="en" data-bs-theme="dark">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{% block title %}Dashboard{% endblock %} &middot; SMART AI PARKING</title>

    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.2/css/all.min.css">
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="{{ url_for('static', filename='css/style.css') }}">
    {% block extra_css %}{% endblock %}
</head>
<body class="min-vh-100 d-flex flex-column">

    <nav class="navbar navbar-expand-lg navbar-dark ops-navbar sticky-top py-2">
        <div class="container-fluid px-lg-4">
            <a class="navbar-brand d-flex align-items-center gap-2 me-4" href="{{ url_for('website_home') }}">
                <span class="brand-signal-dots" aria-hidden="true">
                    <span class="signal-dot signal-dot-red"></span>
                    <span class="signal-dot signal-dot-yellow"></span>
                    <span class="signal-dot signal-dot-green"></span>
                </span>
                <span class="fw-bold fs-6 tracking-wide">
                    <span class="brand-smart">SMART</span>
                    <span class="brand-ai">AI</span>
                    <span class="brand-parking">PARKING</span>
                </span>
            </a>

            <button class="navbar-toggler border-0 shadow-none" type="button" data-bs-toggle="collapse" data-bs-target="#navbarContent">
                <i class="fa-solid fa-bars text-slate-300"></i>
            </button>

            <div class="collapse navbar-collapse" id="navbarContent">
                <ul class="navbar-nav me-auto mb-2 mb-lg-0 gap-1">
                    <li class="nav-item">
                        <a class="nav-link {% if active_page == 'home' %}active{% endif %}" href="{{ url_for('website_home') }}">
                            <i class="fa-solid fa-globe me-1"></i> Website
                        </a>
                    </li>
                    <li class="nav-item">
                        <a class="nav-link {% if active_page == 'dashboard' %}active{% endif %}" href="{{ url_for('admin_dashboard') }}">
                            <i class="fa-solid fa-gauge-high me-1"></i> Dashboard
                        </a>
                    </li>
                    <li class="nav-item">
                        <a class="nav-link {% if active_page == 'cv_detector' %}active{% endif %}" href="{{ url_for('cv_detector') }}">
                            <i class="fa-solid fa-video me-1"></i> Camera Detection
                        </a>
                    </li>
                    <li class="nav-item">
                        <a class="nav-link {% if active_page == 'parking_layout' %}active{% endif %}" href="{{ url_for('parking_layout') }}">
                            <i class="fa-solid fa-map me-1"></i> Lot Map
                        </a>
                    </li>
                    <li class="nav-item">
                        <a class="nav-link {% if active_page == 'allocation' %}active{% endif %}" href="{{ url_for('allocation_view') }}">
                            <i class="fa-solid fa-sliders me-1"></i> Slot Assignment
                        </a>
                    </li>
                    <li class="nav-item">
                        <a class="nav-link {% if active_page == 'driver' %}active{% endif %}" href="{{ url_for('driver_interface') }}">
                            <i class="fa-solid fa-ticket me-1"></i> Driver Kiosk
                        </a>
                    </li>
                </ul>

                <div class="d-flex align-items-center gap-3">
                    <div class="d-none d-md-flex align-items-center gap-2 px-3 py-1 rounded panel-subcard fs-8">
                        <span class="status-dot status-dot-live"></span>
                        <span class="text-slate-300">Free Bays: <strong id="navAvailableSlots" class="text-white font-mono">--</strong> / <span id="navTotalSlots" class="font-mono">--</span></span>
                    </div>
                </div>
            </div>
        </div>
    </nav>

    <main class="flex-grow-1 py-4">
        <div class="container-fluid px-lg-4">
            {% block content %}{% endblock %}
        </div>
    </main>

    <div class="toast-container position-fixed bottom-0 end-0 p-3" style="z-index: 1100;">
        <div id="appToast" class="toast align-items-center text-white border-0" role="alert" aria-live="assertive" aria-atomic="true">
            <div class="d-flex">
                <div class="toast-body d-flex align-items-center gap-2" id="toastMessage">
                    <i class="fa-solid fa-circle-info fs-5"></i>
                    <span>Saved.</span>
                </div>
                <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
            </div>
        </div>
    </div>

    <footer class="ops-footer py-3 fs-8">
        <div class="container-fluid px-lg-4 d-flex flex-column flex-md-row justify-content-between align-items-center gap-2">
            <div><strong>SMART AI PARKING</strong> &middot; Smart Public Parking Guidance &amp; Space Allocation System</div>
            <div class="text-slate-500">Flask &bull; SQLite &bull; OpenCV / YOLOv8</div>
        </div>
    </footer>

    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/js/bootstrap.bundle.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>

    <script>
        window.showToast = function(message, type = 'success') {
            const toastEl = document.getElementById('appToast');
            const toastMsg = document.getElementById('toastMessage');
            if (!toastEl) return;

            toastEl.className = `toast align-items-center text-white border-0 ${type === 'error' ? 'bg-danger' : (type === 'warning' ? 'bg-warning text-dark' : 'bg-success')}`;
            const icon = type === 'error' ? 'fa-triangle-exclamation' : (type === 'warning' ? 'fa-circle-exclamation' : 'fa-circle-check');
            toastMsg.innerHTML = `<i class="fa-solid ${icon} fs-5"></i> <span>${message}</span>`;

            const toast = new bootstrap.Toast(toastEl, { delay: 4000 });
            toast.show();
        };

        window.syncNavbarStats = async function() {
            try {
                const res = await fetch('/api/parking/stats');
                const data = await res.json();
                if (data.status === 'success') {
                    const elAvail = document.getElementById('navAvailableSlots');
                    const elTotal = document.getElementById('navTotalSlots');
                    if (elAvail) elAvail.textContent = data.stats.available_spaces;
                    if (elTotal) elTotal.textContent = data.stats.total_spaces;
                }
            } catch (err) {
                console.error('Stats sync error:', err);
            }
        };

        document.addEventListener('DOMContentLoaded', () => {
            syncNavbarStats();
            setInterval(syncNavbarStats, 15000);
        });
    </script>

    {% block extra_js %}{% endblock %}
</body>
</html>
````

## 22. `templates/website.html`

````html
<!DOCTYPE html>
<html lang="en" data-bs-theme="dark">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SMART AI PARKING &mdash; Public Parking Guidance &amp; Booking</title>

    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.2/css/all.min.css">
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="{{ url_for('static', filename='css/style.css') }}">
</head>

<body class="min-vh-100 d-flex flex-column">

    <!-- PUBLIC WEBSITE NAVBAR -->
    <nav class="navbar navbar-expand-lg navbar-dark ops-navbar sticky-top py-2">
        <div class="container">
            <a class="navbar-brand d-flex align-items-center gap-2" href="{{ url_for('website_home') }}">
                <span class="brand-signal-dots" aria-hidden="true">
                    <span class="signal-dot signal-dot-red"></span>
                    <span class="signal-dot signal-dot-yellow"></span>
                    <span class="signal-dot signal-dot-green"></span>
                </span>
                <span class="fw-bold fs-6 tracking-wide">
                    <span class="brand-smart">SMART</span>
                    <span class="brand-ai">AI</span>
                    <span class="brand-parking">PARKING</span>
                </span>
            </a>

            <button class="navbar-toggler border-0 shadow-none" type="button" data-bs-toggle="collapse"
                data-bs-target="#webNav">
                <i class="fa-solid fa-bars text-slate-300"></i>
            </button>

            <div class="collapse navbar-collapse" id="webNav">
                <ul class="navbar-nav me-auto ms-lg-4 mb-2 mb-lg-0 gap-1">
                    <li class="nav-item"><a class="nav-link active" href="#home">Home</a></li>
                    <li class="nav-item"><a class="nav-link" href="#availability">Live Availability</a></li>
                    <li class="nav-item"><a class="nav-link" href="#booking">Book &amp; Pay</a></li>
                    <li class="nav-item"><a class="nav-link" href="#pricing">Pricing</a></li>
                    <li class="nav-item"><a class="nav-link" href="#how-it-works">How It Works</a></li>
                </ul>

                <div class="d-flex align-items-center gap-2">
                    <span class="d-none d-md-inline-flex align-items-center gap-2 px-3 py-1 rounded panel-subcard fs-8">
                        <span class="status-dot status-dot-live"></span>
                        <span class="text-slate-300"><strong id="navWebFree" class="text-success font-mono">--</strong>
                            / <span id="navWebTotal" class="font-mono">--</span> Free</span>
                    </span>
                    <a href="{{ url_for('admin_dashboard') }}" class="btn btn-primary btn-sm px-3 fw-medium">
                        <i class="fa-solid fa-gauge-high me-1"></i> Dashboard
                    </a>
                </div>
            </div>
        </div>
    </nav>

    <main class="flex-grow-1">
        <!-- HERO SECTION -->
        <section id="home" class="py-5 border-bottom border-slate-800">
            <div class="container">
                <div class="row align-items-center g-4">
                    <div class="col-lg-7">
                        <div class="d-inline-flex align-items-center gap-2 px-3 py-1 rounded panel-subcard fs-8 mb-3">
                            <span class="status-dot status-dot-live"></span>
                            <span class="text-slate-300">24/7 Automated Parking Guidance &middot; Live Bay Status</span>
                        </div>
                        <h1 class="display-5 fw-bold mb-2">
                            <span class="brand-smart">SMART</span>
                            <span class="brand-ai">AI</span>
                            <span class="brand-parking">PARKING</span>
                        </h1>
                        <div class="hero-accent-bar mb-3" style="width: 240px;"></div>
                        <p class="text-slate-300 fs-6 mb-4" style="max-width: 580px;">
                            Find available parking bays in real time, reserve the closest spot for your car, EV,
                            two-wheeler, or accessible vehicle, and check out seamlessly without waiting in queues.
                        </p>
                        <div class="d-flex flex-wrap gap-2">
                            <a href="#booking" class="btn btn-primary px-4 py-2 fw-semibold">
                                <i class="fa-solid fa-car me-2"></i>Book a Parking Bay
                            </a>
                            <a href="{{ url_for('parking_layout') }}"
                                class="btn btn-outline-secondary text-light px-4 py-2">
                                <i class="fa-solid fa-map me-2"></i>Interactive Lot Map
                            </a>
                            <a href="{{ url_for('cv_detector') }}" class="btn btn-outline-info px-4 py-2">
                                <i class="fa-solid fa-video me-2"></i>Camera Detection
                            </a>
                        </div>
                    </div>

                    <div class="col-lg-5">
                        <div class="panel-card p-4">
                            <div class="d-flex justify-content-between align-items-center mb-3">
                                <h6 class="fw-semibold text-white mb-0">Live Lot Status</h6>
                                <span class="font-mono fs-8 text-slate-400" id="webSyncTime">Syncing...</span>
                            </div>

                            <div class="row g-2 text-center mb-3">
                                <div class="col-4">
                                    <div class="metric-tile metric-tile-green p-3">
                                        <div class="fs-8 text-success text-uppercase fw-semibold">Free</div>
                                        <div class="fs-3 fw-bold text-success font-mono" id="webAvailCount">--</div>
                                    </div>
                                </div>
                                <div class="col-4">
                                    <div class="metric-tile metric-tile-red p-3">
                                        <div class="fs-8 text-danger text-uppercase fw-semibold">Occupied</div>
                                        <div class="fs-3 fw-bold text-danger font-mono" id="webOccCount">--</div>
                                    </div>
                                </div>
                                <div class="col-4">
                                    <div class="metric-tile metric-tile-yellow p-3">
                                        <div class="fs-8 text-warning text-uppercase fw-semibold">Total</div>
                                        <div class="fs-3 fw-bold text-warning font-mono" id="webTotalCount">--</div>
                                    </div>
                                </div>
                            </div>

                            <div class="d-flex justify-content-between fs-8 text-slate-400 mb-1">
                                <span>Overall Occupancy</span>
                                <span class="font-mono text-white" id="webUtilPct">--%</span>
                            </div>
                            <div class="progress bg-slate-950" style="height: 8px;">
                                <div id="webUtilBar" class="progress-bar bg-primary" style="width: 0%"></div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>

        <!-- LIVE AVAILABILITY BY ZONE -->
        <section id="availability" class="py-5 border-bottom border-slate-800">
            <div class="container">
                <div class="d-flex flex-column flex-md-row justify-content-between align-items-md-end mb-4 gap-2">
                    <div>
                        <h3 class="fw-semibold text-white mb-1">Live Parking Zones</h3>
                        <p class="text-slate-400 fs-7 mb-0">Real-time bay availability across all 4 wings of SMART AI
                            PARKING.</p>
                    </div>
                    <a href="{{ url_for('parking_layout') }}" class="fs-8 text-info text-decoration-none">
                        Open 2D Lot Floorplan &rarr;
                    </a>
                </div>

                <div class="row g-3">
                    <div class="col-sm-6 col-lg-3">
                        <div class="panel-card zone-card-a p-3 h-100">
                            <div class="d-flex justify-content-between align-items-center mb-2">
                                <strong class="text-white">Zone A &middot; Entrance</strong>
                                <span class="badge bg-primary-subtle text-primary font-mono" id="webZoneA_avail">--
                                    free</span>
                            </div>
                            <p class="fs-8 text-slate-400 mb-2">Nearest bays to gate (6m–18m) &middot; Regular &amp; PRM
                            </p>
                            <div class="progress bg-slate-950" style="height: 6px;">
                                <div id="webZoneA_bar" class="progress-bar bg-primary" style="width: 0%"></div>
                            </div>
                        </div>
                    </div>

                    <div class="col-sm-6 col-lg-3">
                        <div class="panel-card zone-card-b p-3 h-100">
                            <div class="d-flex justify-content-between align-items-center mb-2">
                                <strong class="text-white">Zone B &middot; Central</strong>
                                <span class="badge bg-warning-subtle text-warning font-mono" id="webZoneB_avail">--
                                    free</span>
                            </div>
                            <p class="fs-8 text-slate-400 mb-2">Standard &amp; compact motorcycle bays (22m–29m)</p>
                            <div class="progress bg-slate-950" style="height: 6px;">
                                <div id="webZoneB_bar" class="progress-bar bg-warning" style="width: 0%"></div>
                            </div>
                        </div>
                    </div>

                    <div class="col-sm-6 col-lg-3">
                        <div class="panel-card zone-card-c p-3 h-100">
                            <div class="d-flex justify-content-between align-items-center mb-2">
                                <strong class="text-white">Zone C &middot; West Deck</strong>
                                <span class="badge bg-danger-subtle text-danger font-mono" id="webZoneC_avail">--
                                    free</span>
                            </div>
                            <p class="fs-8 text-slate-400 mb-2">Long-stay &amp; VIP bays (30m–40m)</p>
                            <div class="progress bg-slate-950" style="height: 6px;">
                                <div id="webZoneC_bar" class="progress-bar bg-danger" style="width: 0%"></div>
                            </div>
                        </div>
                    </div>

                    <div class="col-sm-6 col-lg-3">
                        <div class="panel-card zone-card-ev p-3 h-100">
                            <div class="d-flex justify-content-between align-items-center mb-2">
                                <strong class="text-white">Zone EV &middot; Charging</strong>
                                <span class="badge bg-success-subtle text-success font-mono" id="webZoneEV_avail">--
                                    free</span>
                            </div>
                            <p class="fs-8 text-slate-400 mb-2">Fast EV charging stations (18m–25m)</p>
                            <div class="progress bg-slate-950" style="height: 6px;">
                                <div id="webZoneEV_bar" class="progress-bar bg-success" style="width: 0%"></div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>

        <!-- BOOKING & CHECKOUT ON WEBSITE -->
        <section id="booking" class="py-5 border-bottom border-slate-800">
            <div class="container">
                <div class="row g-4">
                    <!-- Reserve Bay -->
                    <div class="col-lg-6">
                        <div class="panel-card p-4 h-100">
                            <h4 class="fw-semibold text-white mb-1">Reserve a Parking Bay</h4>
                            <p class="text-slate-400 fs-8 mb-3">Enter your vehicle details to get an instant bay
                                assignment and ticket.</p>

                            <form id="webQuickBookForm" class="row g-3">
                                <div class="col-sm-6">
                                    <label class="form-label fs-8 text-slate-300">Vehicle Plate <span
                                            class="text-danger">*</span></label>
                                    <input type="text" id="webBookPlate" class="form-control font-mono text-uppercase"
                                        placeholder="e.g. DL-01-AB-1234" required>
                                </div>
                                <div class="col-sm-6">
                                    <label class="form-label fs-8 text-slate-300">Driver Name</label>
                                    <input type="text" id="webBookDriver" class="form-control" placeholder="Your name">
                                </div>
                                <div class="col-sm-6">
                                    <label class="form-label fs-8 text-slate-300">Vehicle Type</label>
                                    <select id="webBookType" class="form-select">
                                        <option value="CAR">Standard Car</option>
                                        <option value="EV">Electric Vehicle (EV)</option>
                                        <option value="MOTORCYCLE">Two-Wheeler / Bike</option>
                                        <option value="ACCESSIBLE">Accessible (PRM)</option>
                                    </select>
                                </div>
                                <div class="col-sm-6 d-flex align-items-end">
                                    <button type="submit" id="btnWebQuickBook"
                                        class="btn btn-primary w-100 fw-semibold">
                                        <i class="fa-solid fa-check me-1"></i> Book Nearest Bay
                                    </button>
                                </div>
                            </form>

                            <div id="webBookResult" class="d-none alert alert-success fs-8 mt-3 mb-0"></div>
                        </div>
                    </div>

                    <!-- Pay & Exit -->
                    <div class="col-lg-6">
                        <div class="panel-card p-4 h-100">
                            <h4 class="fw-semibold text-white mb-1">Exit &amp; Fee Checkout</h4>
                            <p class="text-slate-400 fs-8 mb-3">Look up your ticket number or vehicle plate to calculate
                                your fee and open the exit barrier.</p>

                            <div class="input-group mb-3">
                                <input type="text" id="webCheckoutKey" class="form-control font-mono text-uppercase"
                                    placeholder="Ticket # or Vehicle Plate">
                                <button class="btn btn-outline-info" id="btnWebLookup" type="button">Check Bill</button>
                            </div>

                            <div id="webBillBox" class="d-none panel-subcard p-3 mb-3 fs-8">
                                <div class="d-flex justify-content-between mb-2">
                                    <span>Bay: <strong id="webBillSlot" class="text-info font-mono">--</strong></span>
                                    <span>Plate: <strong id="webBillPlate"
                                            class="text-white font-mono">--</strong></span>
                                    <span>Duration: <strong id="webBillDur" class="text-white font-mono">--
                                            min</strong></span>
                                </div>
                                <div
                                    class="d-flex justify-content-between align-items-center border-top border-slate-700 pt-2">
                                    <span class="fs-6 fw-bold text-success font-mono" id="webBillFee">&#8377;0.00</span>
                                    <button class="btn btn-success btn-sm fw-semibold" id="btnWebPayRelease"
                                        type="button">
                                        Confirm Payment &amp; Exit
                                    </button>
                                </div>
                            </div>

                            <div id="webCheckoutMsg" class="d-none alert alert-success fs-8 mb-0"></div>
                        </div>
                    </div>
                </div>
            </div>
        </section>

        <!-- PRICING -->
        <section id="pricing" class="py-5 border-bottom border-slate-800">
            <div class="container">
                <h3 class="fw-semibold text-white mb-1">Hourly Parking Rates</h3>
                <p class="text-slate-400 fs-7 mb-4">Transparent rates billed per hour from entry to exit barrier scan.
                </p>

                <div class="row g-3">
                    <div class="col-6 col-md-4 col-lg">
                        <div class="panel-card p-3 text-center h-100">
                            <div class="fs-8 text-slate-400 text-uppercase mb-1">Two-Wheeler</div>
                            <div class="fs-3 fw-bold text-white font-mono">&#8377;10<span
                                    class="fs-8 text-slate-400">/hr</span></div>
                            <div class="fs-8 text-slate-400 mt-1">Compact bike bays</div>
                        </div>
                    </div>
                    <div class="col-6 col-md-4 col-lg">
                        <div class="panel-card p-3 text-center h-100">
                            <div class="fs-8 text-slate-400 text-uppercase mb-1">Accessible (PRM)</div>
                            <div class="fs-3 fw-bold text-info font-mono">&#8377;15<span
                                    class="fs-8 text-slate-400">/hr</span></div>
                            <div class="fs-8 text-slate-400 mt-1">Priority gate access</div>
                        </div>
                    </div>
                    <div class="col-6 col-md-4 col-lg">
                        <div class="panel-card p-3 text-center h-100">
                            <div class="fs-8 text-slate-400 text-uppercase mb-1">Standard Car</div>
                            <div class="fs-3 fw-bold text-primary font-mono">&#8377;20<span
                                    class="fs-8 text-slate-400">/hr</span></div>
                            <div class="fs-8 text-slate-400 mt-1">Sedan / SUV / Hatchback</div>
                        </div>
                    </div>
                    <div class="col-6 col-md-6 col-lg">
                        <div class="panel-card p-3 text-center h-100">
                            <div class="fs-8 text-slate-400 text-uppercase mb-1">EV Charging</div>
                            <div class="fs-3 fw-bold text-success font-mono">&#8377;30<span
                                    class="fs-8 text-slate-400">/hr</span></div>
                            <div class="fs-8 text-slate-400 mt-1">Dedicated Zone EV</div>
                        </div>
                    </div>
                    <div class="col-12 col-md-6 col-lg">
                        <div class="panel-card p-3 text-center h-100">
                            <div class="fs-8 text-slate-400 text-uppercase mb-1">VIP Tier</div>
                            <div class="fs-3 fw-bold text-warning font-mono">&#8377;50<span
                                    class="fs-8 text-slate-400">/hr</span></div>
                            <div class="fs-8 text-slate-400 mt-1">Reserved West Deck</div>
                        </div>
                    </div>
                </div>
            </div>
        </section>

        <!-- HOW IT WORKS & ADMIN LINKS -->
        <section id="how-it-works" class="py-5">
            <div class="container">
                <h3 class="fw-semibold text-white mb-4">How SMART AI PARKING Works</h3>
                <div class="row g-3">
                    <div class="col-md-4">
                        <div class="panel-card p-4 h-100">
                            <div class="fw-semibold text-white mb-2">1. Camera Occupancy Detection</div>
                            <p class="fs-8 text-slate-400 mb-3">Overhead cameras use YOLOv8 and OpenCV IoU mapping to
                                detect occupied vs vacant bays automatically.</p>
                            <a href="{{ url_for('cv_detector') }}" class="fs-8 text-info text-decoration-none">Open
                                Camera Detection &rarr;</a>
                        </div>
                    </div>
                    <div class="col-md-4">
                        <div class="panel-card p-4 h-100">
                            <div class="fw-semibold text-white mb-2">2. Smart Bay Assignment</div>
                            <p class="fs-8 text-slate-400 mb-3">Our weighted allocation engine balances entrance
                                distance, zone congestion, and EV/PRM requirements.</p>
                            <a href="{{ url_for('allocation_view') }}" class="fs-8 text-info text-decoration-none">Open
                                Slot Assignment &rarr;</a>
                        </div>
                    </div>
                    <div class="col-md-4">
                        <div class="panel-card p-4 h-100">
                            <div class="fw-semibold text-white mb-2">3. Digital Pass &amp; Dashboard</div>
                            <p class="fs-8 text-slate-400 mb-3">Drivers receive a QR pass with wayfinding directions
                                while operators monitor telemetry on the Dashboard.</p>
                            <a href="{{ url_for('admin_dashboard') }}" class="fs-8 text-info text-decoration-none">Open
                                Operations Dashboard &rarr;</a>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    </main>

    <!-- TOAST -->
    <div class="toast-container position-fixed bottom-0 end-0 p-3" style="z-index: 1100;">
        <div id="appToast" class="toast align-items-center text-white border-0" role="alert">
            <div class="d-flex">
                <div class="toast-body d-flex align-items-center gap-2" id="toastMessage">
                    <i class="fa-solid fa-circle-info fs-5"></i>
                    <span>Done.</span>
                </div>
                <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
            </div>
        </div>
    </div>

    <footer class="ops-footer py-3 fs-8">
        <div class="container d-flex flex-column flex-md-row justify-content-between align-items-center gap-2">
            <div><strong>SMART AI PARKING</strong> &middot; Intelligent Parking Guidance System</div>
            <div class="d-flex gap-3">
                <a href="{{ url_for('admin_dashboard') }}" class="text-slate-400 text-decoration-none">Dashboard</a>
                <a href="{{ url_for('parking_layout') }}" class="text-slate-400 text-decoration-none">Lot Map</a>
                <a href="{{ url_for('driver_interface') }}" class="text-slate-400 text-decoration-none">Driver Kiosk</a>
            </div>
        </div>
    </footer>

    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/js/bootstrap.bundle.min.js"></script>
    <script>
        window.showToast = function (message, type = 'success') {
            const toastEl = document.getElementById('appToast');
            const toastMsg = document.getElementById('toastMessage');
            if (!toastEl) return;
            toastEl.className = `toast align-items-center text-white border-0 ${type === 'error' ? 'bg-danger' : (type === 'warning' ? 'bg-warning text-dark' : 'bg-success')}`;
            const icon = type === 'error' ? 'fa-triangle-exclamation' : (type === 'warning' ? 'fa-circle-exclamation' : 'fa-circle-check');
            toastMsg.innerHTML = `<i class="fa-solid ${icon} fs-5"></i> <span>${message}</span>`;
            new bootstrap.Toast(toastEl, { delay: 4000 }).show();
        };

        document.addEventListener('DOMContentLoaded', () => {
            async function loadWebsiteStatus() {
                try {
                    const [sRes, zRes] = await Promise.all([
                        fetch('/api/parking/stats'),
                        fetch('/api/parking/zones'),
                    ]);
                    const sData = await sRes.json();
                    const zData = await zRes.json();

                    if (sData.status === 'success') {
                        const s = sData.stats;
                        document.getElementById('webAvailCount').textContent = s.available_spaces;
                        document.getElementById('webOccCount').textContent = s.occupied_spaces;
                        document.getElementById('webTotalCount').textContent = s.total_spaces;
                        document.getElementById('navWebFree').textContent = s.available_spaces;
                        document.getElementById('navWebTotal').textContent = s.total_spaces;
                        document.getElementById('webUtilPct').textContent = `${s.utilization_percentage}%`;
                        document.getElementById('webUtilBar').style.width = `${s.utilization_percentage}%`;
                        document.getElementById('webSyncTime').textContent = 'Updated ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    }
                    if (zData.status === 'success') {
                        const z = zData.zones;
                        const map = [
                            ['Zone A', 'webZoneA_avail', 'webZoneA_bar'],
                            ['Zone B', 'webZoneB_avail', 'webZoneB_bar'],
                            ['Zone C', 'webZoneC_avail', 'webZoneC_bar'],
                            ['Zone EV', 'webZoneEV_avail', 'webZoneEV_bar'],
                        ];
                        map.forEach(([name, availId, barId]) => {
                            if (z[name]) {
                                document.getElementById(availId).textContent = `${z[name].available}/${z[name].total} free`;
                                document.getElementById(barId).style.width = `${z[name].congestion_percentage}%`;
                            }
                        });
                    }
                } catch (err) {
                    console.error('Website status error:', err);
                }
            }

            const form = document.getElementById('webQuickBookForm');
            if (form) {
                form.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    const plate = document.getElementById('webBookPlate').value.trim().toUpperCase();
                    const driver = document.getElementById('webBookDriver').value.trim() || 'Guest Driver';
                    const vtype = document.getElementById('webBookType').value;
                    const box = document.getElementById('webBookResult');
                    const btn = document.getElementById('btnWebQuickBook');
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
                            localStorage.setItem('parkgrid_active_ticket', JSON.stringify(d.data));
                            box.className = 'alert alert-success fs-8 mt-3 mb-0';
                            box.innerHTML = `Booked Bay <strong>${d.data.slot.slot_code}</strong> (${d.data.slot.zone}) &middot; Ticket: <code>${d.data.ticket_number}</code> &middot; <a href="/driver" class="alert-link">View Digital Pass</a>`;
                            box.classList.remove('d-none');
                            document.getElementById('webCheckoutKey').value = d.data.ticket_number;
                            form.reset();
                            window.showToast(`Bay ${d.data.slot.slot_code} reserved for ${plate}`);
                            loadWebsiteStatus();
                        } else {
                            box.className = 'alert alert-danger fs-8 mt-3 mb-0';
                            box.textContent = d.message || 'Booking failed';
                            box.classList.remove('d-none');
                        }
                    } catch (err) {
                        window.showToast('Booking request failed', 'error');
                    } finally {
                        btn.disabled = false;
                    }
                });
            }

            const btnLookup = document.getElementById('btnWebLookup');
            const btnPay = document.getElementById('btnWebPayRelease');
            if (btnLookup) {
                btnLookup.addEventListener('click', async () => {
                    const key = document.getElementById('webCheckoutKey').value.trim();
                    const billBox = document.getElementById('webBillBox');
                    const msgBox = document.getElementById('webCheckoutMsg');
                    msgBox.classList.add('d-none');
                    if (!key) return window.showToast('Enter ticket # or plate', 'warning');

                    const res = await fetch(`/api/allocation/lookup?key=${encodeURIComponent(key)}`);
                    const d = await res.json();
                    if (d.status !== 'success') {
                        billBox.classList.add('d-none');
                        return window.showToast(d.message || 'Not found', 'warning');
                    }
                    document.getElementById('webBillSlot').textContent = d.data.slot_code;
                    document.getElementById('webBillPlate').textContent = d.data.vehicle_plate;
                    document.getElementById('webBillDur').textContent = `${d.data.duration_minutes} min`;
                    document.getElementById('webBillFee').textContent = `₹${Number(d.data.fee_amount).toFixed(2)}`;
                    billBox.classList.remove('d-none');
                });
            }

            if (btnPay) {
                btnPay.addEventListener('click', async () => {
                    const key = document.getElementById('webCheckoutKey').value.trim();
                    const billBox = document.getElementById('webBillBox');
                    const msgBox = document.getElementById('webCheckoutMsg');
                    if (!key) return;

                    btnPay.disabled = true;
                    try {
                        const res = await fetch('/api/allocation/release', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ ticket_number: key, vehicle_plate: key }),
                        });
                        const d = await res.json();
                        if (d.status === 'success') {
                            billBox.classList.add('d-none');
                            msgBox.className = 'alert alert-success fs-8 mb-0';
                            msgBox.textContent = d.message;
                            msgBox.classList.remove('d-none');
                            localStorage.removeItem('parkgrid_active_ticket');
                            window.showToast('Payment confirmed & bay released');
                            loadWebsiteStatus();
                        } else {
                            window.showToast(d.message || 'Checkout failed', 'error');
                        }
                    } finally {
                        btnPay.disabled = false;
                    }
                });
            }

            loadWebsiteStatus();
            setInterval(loadWebsiteStatus, 12000);
        });
    </script>
</body>

</html>
````

## 23. `templates/admin_dashboard.html`

````html
{% extends 'base.html' %}

{% block title %}Dashboard{% endblock %}

{% block content %}
<div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
    <div>
        <h3 class="fw-bold mb-1 d-flex align-items-center gap-2 flex-wrap">
            <span class="brand-smart">SMART</span>
            <span class="brand-ai">AI</span>
            <span class="brand-parking">PARKING</span>
            <span class="text-slate-400 fw-normal fs-5">&mdash; Dashboard</span>
        </h3>
        <div class="hero-accent-bar mb-2" style="width: 180px;"></div>
        <p class="text-slate-400 mb-0 fs-7">
            Monitor bay occupancy, manage vehicle check-in/check-out, and inspect zone traffic.
        </p>
    </div>
    <div class="d-flex gap-2 flex-wrap">
        <button id="btnRefresh" class="btn btn-outline-secondary btn-sm text-light d-flex align-items-center gap-2 px-3">
            <i class="fa-solid fa-arrows-rotate"></i>
            <span>Refresh</span>
        </button>
        <button id="btnRunCVSync" class="btn btn-outline-info btn-sm d-flex align-items-center gap-2 px-3">
            <i class="fa-solid fa-camera"></i>
            <span>Sync Camera Feed</span>
        </button>
        <button id="btnResetLayout" class="btn btn-outline-danger btn-sm d-flex align-items-center gap-2 px-3" data-bs-toggle="modal" data-bs-target="#resetModal">
            <i class="fa-solid fa-rotate-left"></i>
            <span>Reset Data</span>
        </button>
    </div>
</div>

<!-- KPI STRIP -->
<div class="row g-3 mb-4">
    <div class="col-6 col-md-4 col-xl-2">
        <div class="metric-tile metric-tile-blue">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="metric-label">Total Bays</span>
                <i class="fa-solid fa-warehouse text-primary"></i>
            </div>
            <div class="metric-value text-white" id="statTotalSpaces">--</div>
            <div class="fs-8 text-slate-400 mt-1">Across 4 zones</div>
        </div>
    </div>

    <div class="col-6 col-md-4 col-xl-2">
        <div class="metric-tile metric-tile-green">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="metric-label text-success">Available</span>
                <i class="fa-solid fa-circle-check text-success"></i>
            </div>
            <div class="metric-value text-success" id="statAvailableSpaces">--</div>
            <div class="fs-8 text-slate-400 mt-1">Open for entry</div>
        </div>
    </div>

    <div class="col-6 col-md-4 col-xl-2">
        <div class="metric-tile metric-tile-red">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="metric-label text-danger">Occupied</span>
                <i class="fa-solid fa-car text-danger"></i>
            </div>
            <div class="metric-value text-danger" id="statOccupiedSpaces">--</div>
            <div class="fs-8 text-slate-400 mt-1">Currently parked</div>
        </div>
    </div>

    <div class="col-6 col-md-4 col-xl-2">
        <div class="metric-tile metric-tile-blue">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="metric-label text-primary">Reserved</span>
                <i class="fa-solid fa-bookmark text-primary"></i>
            </div>
            <div class="metric-value text-primary" id="statReservedSpaces">--</div>
            <div class="fs-8 text-slate-400 mt-1">VIP / Hold</div>
        </div>
    </div>

    <div class="col-6 col-md-4 col-xl-2">
        <div class="metric-tile metric-tile-yellow">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="metric-label text-warning">Occupancy</span>
                <i class="fa-solid fa-gauge text-warning"></i>
            </div>
            <div class="metric-value text-warning" id="statUtilizationRate">--%</div>
            <div class="progress bg-slate-950 mt-2" style="height: 5px;">
                <div id="utilizationProgressBar" class="progress-bar bg-warning" role="progressbar" style="width: 0%"></div>
            </div>
        </div>
    </div>

    <div class="col-6 col-md-4 col-xl-2">
        <div class="metric-tile metric-tile-cyan">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="metric-label text-info">Revenue</span>
                <i class="fa-solid fa-indian-rupee-sign text-info"></i>
            </div>
            <div class="metric-value text-info" id="statTotalRevenue">&#8377;--</div>
            <div class="fs-8 text-slate-400 mt-1" id="statCompletedCount">Completed exits</div>
        </div>
    </div>
</div>

<!-- QUICK VEHICLE CHECK-IN & ZONE STATUS -->
<div class="row g-3 mb-4">
    <div class="col-lg-5">
        <div class="panel-card p-3 p-md-4 h-100">
            <h6 class="fw-semibold text-white mb-3">
                <i class="fa-solid fa-car text-primary me-2"></i>Quick Vehicle Check-In
            </h6>
            <form id="quickEntryForm" class="row g-2">
                <div class="col-sm-6">
                    <label class="form-label fs-8 text-slate-400 mb-1">Vehicle Plate <span class="text-danger">*</span></label>
                    <input type="text" id="quickPlate" class="form-control form-control-sm font-mono text-uppercase" placeholder="e.g. DL-01-XY-2026" required>
                </div>
                <div class="col-sm-6">
                    <label class="form-label fs-8 text-slate-400 mb-1">Driver Name</label>
                    <input type="text" id="quickDriver" class="form-control form-control-sm" placeholder="Driver name">
                </div>
                <div class="col-sm-6">
                    <label class="form-label fs-8 text-slate-400 mb-1">Vehicle Type</label>
                    <select id="quickType" class="form-select form-select-sm">
                        <option value="CAR">Standard Car</option>
                        <option value="EV">Electric Vehicle (EV)</option>
                        <option value="MOTORCYCLE">Motorcycle</option>
                        <option value="ACCESSIBLE">Accessible (PRM)</option>
                    </select>
                </div>
                <div class="col-sm-6 d-flex align-items-end">
                    <button type="submit" id="btnQuickAssign" class="btn btn-primary btn-sm w-100 fw-medium">
                        <i class="fa-solid fa-plus me-1"></i> Assign Best Bay
                    </button>
                </div>
            </form>
            <div id="quickEntryFeedback" class="d-none alert alert-success fs-8 py-2 px-3 mt-3 mb-0"></div>
        </div>
    </div>

    <div class="col-lg-7">
        <div class="panel-card p-3 p-md-4 h-100">
            <div class="d-flex justify-content-between align-items-center mb-3">
                <h6 class="fw-semibold text-white mb-0">
                    <i class="fa-solid fa-layer-group text-slate-400 me-2"></i>Zone Utilization
                </h6>
                <span class="fs-8 text-slate-400">Live occupancy by wing</span>
            </div>

            <div class="row g-3">
                <div class="col-sm-6">
                    <div class="panel-subcard zone-card-a p-2 px-3">
                        <div class="d-flex justify-content-between fs-8 mb-1">
                            <span class="fw-semibold text-white">Zone A &middot; Entrance</span>
                            <span class="font-mono text-primary" id="zoneA_pct">--%</span>
                        </div>
                        <div class="progress bg-slate-950 mb-1" style="height: 6px;">
                            <div id="zoneA_bar" class="progress-bar bg-primary" style="width: 0%"></div>
                        </div>
                        <div class="d-flex justify-content-between fs-8 text-slate-400">
                            <span>Occupied: <strong id="zoneA_occ" class="text-danger">--</strong></span>
                            <span>Free: <strong id="zoneA_avail" class="text-success">--</strong></span>
                        </div>
                    </div>
                </div>

                <div class="col-sm-6">
                    <div class="panel-subcard zone-card-b p-2 px-3">
                        <div class="d-flex justify-content-between fs-8 mb-1">
                            <span class="fw-semibold text-white">Zone B &middot; Central</span>
                            <span class="font-mono text-warning" id="zoneB_pct">--%</span>
                        </div>
                        <div class="progress bg-slate-950 mb-1" style="height: 6px;">
                            <div id="zoneB_bar" class="progress-bar bg-warning" style="width: 0%"></div>
                        </div>
                        <div class="d-flex justify-content-between fs-8 text-slate-400">
                            <span>Occupied: <strong id="zoneB_occ" class="text-danger">--</strong></span>
                            <span>Free: <strong id="zoneB_avail" class="text-success">--</strong></span>
                        </div>
                    </div>
                </div>

                <div class="col-sm-6">
                    <div class="panel-subcard zone-card-c p-2 px-3">
                        <div class="d-flex justify-content-between fs-8 mb-1">
                            <span class="fw-semibold text-white">Zone C &middot; West Deck</span>
                            <span class="font-mono text-danger" id="zoneC_pct">--%</span>
                        </div>
                        <div class="progress bg-slate-950 mb-1" style="height: 6px;">
                            <div id="zoneC_bar" class="progress-bar bg-danger" style="width: 0%"></div>
                        </div>
                        <div class="d-flex justify-content-between fs-8 text-slate-400">
                            <span>Occupied: <strong id="zoneC_occ" class="text-danger">--</strong></span>
                            <span>Free: <strong id="zoneC_avail" class="text-success">--</strong></span>
                        </div>
                    </div>
                </div>

                <div class="col-sm-6">
                    <div class="panel-subcard zone-card-ev p-2 px-3">
                        <div class="d-flex justify-content-between fs-8 mb-1">
                            <span class="fw-semibold text-white">Zone EV &middot; Charging</span>
                            <span class="font-mono text-success" id="zoneEV_pct">--%</span>
                        </div>
                        <div class="progress bg-slate-950 mb-1" style="height: 6px;">
                            <div id="zoneEV_bar" class="progress-bar bg-success" style="width: 0%"></div>
                        </div>
                        <div class="d-flex justify-content-between fs-8 text-slate-400">
                            <span>Occupied: <strong id="zoneEV_occ" class="text-danger">--</strong></span>
                            <span>Free: <strong id="zoneEV_avail" class="text-success">--</strong></span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</div>

<!-- LIVE BAY GRID & VEHICLE LOGS -->
<div class="row g-3 mb-4">
    <div class="col-lg-5">
        <div class="panel-card p-3 p-md-4 h-100">
            <div class="d-flex justify-content-between align-items-center mb-3">
                <h6 class="fw-semibold text-white mb-0">Bay Status Grid</h6>
                <a href="{{ url_for('parking_layout') }}" class="fs-8 text-decoration-none text-info">
                    Full Map &rarr;
                </a>
            </div>

            <div class="d-flex flex-wrap gap-3 mb-3 fs-8 text-slate-400">
                <span><span class="badge bg-success">&nbsp;</span> Available</span>
                <span><span class="badge bg-danger">&nbsp;</span> Occupied</span>
                <span><span class="badge bg-primary">&nbsp;</span> Reserved</span>
                <span><span class="badge bg-warning text-dark">&nbsp;</span> Maintenance</span>
            </div>

            <div class="row g-2" id="miniSlotGrid" style="max-height: 330px; overflow-y: auto;">
                <div class="col-12 text-center text-slate-400 py-4">Loading bays...</div>
            </div>
        </div>
    </div>

    <div class="col-lg-7">
        <div class="panel-card p-3 p-md-4 h-100">
            <div class="d-flex justify-content-between align-items-center mb-3">
                <h6 class="fw-semibold text-white mb-0">Recent Parking Logs</h6>
                <span class="fs-8 text-slate-400" id="logCountLabel">-- records</span>
            </div>

            <div class="table-responsive" style="max-height: 360px; overflow-y: auto;">
                <table class="table table-dark table-hover table-sm align-middle fs-8 mb-0">
                    <thead class="text-slate-400 sticky-top" style="background-color: #141b26;">
                        <tr>
                            <th>Ticket</th>
                            <th>Bay</th>
                            <th>Plate</th>
                            <th>Type</th>
                            <th>Entry</th>
                            <th>Status</th>
                            <th>Fee / Action</th>
                        </tr>
                    </thead>
                    <tbody id="activityLogTableBody">
                        <tr>
                            <td colspan="7" class="text-center text-slate-400 py-4">Loading logs...</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>
    </div>
</div>

<!-- CHARTS -->
<div class="row g-3">
    <div class="col-lg-8">
        <div class="panel-card p-3 p-md-4 h-100">
            <div class="d-flex justify-content-between align-items-center mb-3">
                <h6 class="fw-semibold mb-0 text-white">Hourly Entry Volume</h6>
                <span class="fs-8 text-slate-400">Last 8 hours</span>
            </div>
            <div style="height: 230px;">
                <canvas id="chartHourlyEntries"></canvas>
            </div>
        </div>
    </div>

    <div class="col-lg-4">
        <div class="panel-card p-3 p-md-4 h-100">
            <div class="d-flex justify-content-between align-items-center mb-3">
                <h6 class="fw-semibold mb-0 text-white">Vehicle Mix</h6>
                <span class="fs-8 text-slate-400">By category</span>
            </div>
            <div style="height: 230px;" class="d-flex align-items-center justify-content-center">
                <canvas id="chartVehicleTypes"></canvas>
            </div>
        </div>
    </div>
</div>

<!-- Reset Confirmation Modal -->
<div class="modal fade" id="resetModal" tabindex="-1">
    <div class="modal-dialog modal-dialog-centered">
        <div class="modal-content">
            <div class="modal-header border-slate-800">
                <h6 class="modal-title text-danger fw-semibold">
                    <i class="fa-solid fa-triangle-exclamation me-2"></i>Reset Parking Data?
                </h6>
                <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body fs-7 text-slate-300">
                This will reset all 22 parking bays and logs back to the baseline sample state.
            </div>
            <div class="modal-footer border-slate-800">
                <button type="button" class="btn btn-secondary btn-sm" data-bs-dismiss="modal">Cancel</button>
                <button type="button" class="btn btn-danger btn-sm" id="btnConfirmReset" data-bs-dismiss="modal">
                    Reset Layout
                </button>
            </div>
        </div>
    </div>
</div>
{% endblock %}

{% block extra_js %}
<script src="{{ url_for('static', filename='js/admin_dashboard.js') }}"></script>
{% endblock %}
````

## 24. `templates/cv_detection.html`

````html
{% extends 'base.html' %}

{% block title %}AI Vehicle Detection{% endblock %}

{% block content %}
<div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
    <div>
        <h3 class="fw-semibold mb-1 text-white">Camera Vehicle Detection</h3>
        <p class="text-slate-400 mb-0 fs-7">
            Detect vehicles from parking lot images or CCTV feeds and map bay occupancy.
        </p>
    </div>
    <div>
        <div id="cvModelStatusBadge" class="d-inline-flex align-items-center gap-2 px-3 py-1 rounded panel-subcard fs-8 font-mono">
            <span class="status-dot status-dot-live"></span>
            <span>Detector: <strong class="text-info">Checking...</strong></span>
        </div>
    </div>
</div>

<div class="row g-4">
    <div class="col-lg-4">
        <div class="glass-card p-4 mb-4">
            <h5 class="fs-6 fw-semibold text-white mb-3">
                <i class="fa-solid fa-sliders text-primary me-2"></i>Inference Source &amp; Settings
            </h5>

            <ul class="nav nav-pills nav-fill mb-3 bg-slate-800 p-1 rounded-pill fs-8" id="inputTabs" role="tablist">
                <li class="nav-item">
                    <button class="nav-link active rounded-pill py-1" id="tabSample-tab" data-bs-toggle="pill" data-bs-target="#tabSample">
                        Demo Samples
                    </button>
                </li>
                <li class="nav-item">
                    <button class="nav-link rounded-pill py-1" id="tabUploadImg-tab" data-bs-toggle="pill" data-bs-target="#tabUploadImg">
                        Upload Image
                    </button>
                </li>
                <li class="nav-item">
                    <button class="nav-link rounded-pill py-1" id="tabUploadVid-tab" data-bs-toggle="pill" data-bs-target="#tabUploadVid">
                        Upload Video
                    </button>
                </li>
            </ul>

            <div class="tab-content" id="inputTabContent">
                <div class="tab-pane fade show active" id="tabSample">
                    <label class="form-label fs-8 text-slate-300">Select Benchmark Demonstration Scene:</label>
                    <select id="selectSampleMedia" class="form-select form-select-sm bg-slate-900 border-slate-700 text-white mb-3">
                        <option value="sample_parking_lot_day.jpg" data-type="image">Day Scene (Moderate Occupancy ~30%)</option>
                        <option value="sample_parking_lot_busy.jpg" data-type="image">Busy Peak Scene (High Occupancy ~60%)</option>
                        <option value="sample_parking_cctv.mp4" data-type="video">CCTV Surveillance Video (Moving Vehicle Entry)</option>
                    </select>
                </div>

                <div class="tab-pane fade" id="tabUploadImg">
                    <label class="form-label fs-8 text-slate-300">Upload Parking Lot Image (JPG/PNG):</label>
                    <input type="file" id="fileUploadImage" class="form-control form-control-sm bg-slate-900 border-slate-700 text-white mb-3" accept="image/*">
                </div>

                <div class="tab-pane fade" id="tabUploadVid">
                    <label class="form-label fs-8 text-slate-300">Upload CCTV Video (MP4/AVI/MKV):</label>
                    <input type="file" id="fileUploadVideo" class="form-control form-control-sm bg-slate-900 border-slate-700 text-white mb-3" accept="video/*">
                </div>
            </div>

            <div class="mb-3">
                <div class="d-flex justify-content-between fs-8 text-slate-400 mb-1">
                    <span>Detection Confidence Threshold:</span>
                    <strong id="labelConfidenceVal" class="text-white font-mono">0.35</strong>
                </div>
                <input type="range" class="form-range" id="rangeConfidence" min="0.10" max="0.90" step="0.05" value="0.35">
            </div>

            <div class="form-check form-switch mb-4">
                <input class="form-check-input" type="checkbox" id="checkSyncDB" checked>
                <label class="form-check-label fs-8 text-slate-300" for="checkSyncDB">
                    Synchronize Live Parking Database with AI occupancy
                </label>
            </div>

            <button id="btnRunInference" class="btn btn-primary w-100 d-flex align-items-center justify-content-center gap-2 fw-semibold">
                <i class="fa-solid fa-play"></i>
                <span>Run Vision Inference</span>
            </button>
        </div>

        <div class="glass-card p-4">
            <h5 class="fs-6 fw-semibold text-white mb-3">
                <i class="fa-solid fa-square-poll-vertical text-info me-2"></i>Inference Results Telemetry
            </h5>

            <div class="row g-2 text-center mb-3">
                <div class="col-6">
                    <div class="p-2 rounded bg-slate-900 border border-slate-800">
                        <div class="fs-8 text-slate-400 text-uppercase">Vehicles Found</div>
                        <div class="fs-4 fw-bold text-white font-mono" id="valDetectionsCount">0</div>
                    </div>
                </div>
                <div class="col-6">
                    <div class="p-2 rounded bg-slate-900 border border-slate-800">
                        <div class="fs-8 text-slate-400 text-uppercase">Avg Confidence</div>
                        <div class="fs-4 fw-bold text-info font-mono" id="valAvgConfidence">0.0%</div>
                    </div>
                </div>
                <div class="col-6">
                    <div class="p-2 rounded bg-slate-900 border border-slate-800">
                        <div class="fs-8 text-slate-400 text-uppercase">Occupied Bays</div>
                        <div class="fs-4 fw-bold text-danger font-mono" id="valOccupiedBays">0</div>
                    </div>
                </div>
                <div class="col-6">
                    <div class="p-2 rounded bg-slate-900 border border-slate-800">
                        <div class="fs-8 text-slate-400 text-uppercase">Vacant Bays</div>
                        <div class="fs-4 fw-bold text-success font-mono" id="valVacantBays">0</div>
                    </div>
                </div>
            </div>

            <div class="p-2 rounded bg-slate-800 border border-slate-700 fs-8">
                <div class="d-flex justify-content-between mb-1">
                    <span>Cars: <strong id="clsCarCount" class="text-white">0</strong></span>
                    <span>Motorcycles: <strong id="clsMotoCount" class="text-white">0</strong></span>
                </div>
                <div class="d-flex justify-content-between">
                    <span>Trucks: <strong id="clsTruckCount" class="text-white">0</strong></span>
                    <span>Buses: <strong id="clsBusCount" class="text-white">0</strong></span>
                </div>
            </div>
        </div>
    </div>

    <div class="col-lg-8">
        <div class="glass-card p-4 mb-4">
            <div class="d-flex justify-content-between align-items-center mb-3">
                <h5 class="fs-6 fw-semibold text-white mb-0">
                    <i class="fa-solid fa-desktop text-success me-2"></i>Inference Visualization Canvas
                </h5>
                <div class="d-flex gap-2">
                    <span class="badge bg-slate-800 text-slate-300 fs-8 font-mono" id="processingStatusTag">Ready</span>
                    <a id="btnDownloadProcessed" href="#" download="annotated_lot.jpg" class="btn btn-outline-light btn-sm px-2 py-0 fs-8 d-none">
                        <i class="fa-solid fa-download"></i> Save
                    </a>
                </div>
            </div>

            <div class="position-relative bg-dark rounded border border-slate-800 text-center p-1 overflow-hidden" style="min-height: 420px;">
                <img id="processedImgOutput" src="/static/sample_media/sample_parking_lot_day.jpg" class="img-fluid rounded" alt="AI Parking Vision Output" style="max-height: 520px; object-fit: contain;">

                <div id="cvLoadingOverlay" class="position-absolute top-0 start-0 w-100 h-100 bg-dark-glass d-none d-flex flex-column align-items-center justify-content-center">
                    <div class="spinner-border text-primary mb-3" style="width: 3rem; height: 3rem;" role="status"></div>
                    <h6 class="fw-bold text-white mb-1">Processing Neural Network Inference...</h6>
                    <p class="fs-8 text-slate-400 mb-0 font-mono">Running YOLOv8 + OpenCV Slot Spatial IoU Mapping</p>
                </div>
            </div>

            <div class="d-flex flex-wrap justify-content-center gap-4 mt-3 fs-8 text-slate-300">
                <span class="d-flex align-items-center gap-1"><span class="badge bg-success">&nbsp;</span> <strong>GREEN:</strong> Vacant Bay</span>
                <span class="d-flex align-items-center gap-1"><span class="badge bg-danger">&nbsp;</span> <strong>RED:</strong> Occupied Bay</span>
                <span class="d-flex align-items-center gap-1"><span class="badge bg-primary">&nbsp;</span> <strong>BLUE:</strong> Reserved Bay</span>
                <span class="d-flex align-items-center gap-1"><span class="badge bg-warning text-dark">&nbsp;</span> <strong>YELLOW:</strong> Maintenance</span>
                <span class="d-flex align-items-center gap-1"><span class="badge" style="background-color: #ff00ff;">&nbsp;</span> <strong>MAGENTA BOX:</strong> AI Detected Vehicle</span>
            </div>
        </div>

        <div id="videoKeyframesSection" class="glass-card p-4 mb-4 d-none">
            <h5 class="fs-6 fw-semibold text-white mb-3">
                <i class="fa-solid fa-film text-warning me-2"></i>Sequential Video Frame Analysis
            </h5>
            <div class="row g-2" id="keyframesRow"></div>
        </div>

        <div class="glass-card p-4">
            <ul class="nav nav-tabs border-slate-700 mb-3 fs-8" id="detailTabs" role="tablist">
                <li class="nav-item">
                    <button class="nav-link active text-white" id="tabSlotsMap-tab" data-bs-toggle="tab" data-bs-target="#tabSlotsMap">
                        <i class="fa-solid fa-th me-1"></i>Slot Occupancy Mapping (<span id="countSlotResults">22</span>)
                    </button>
                </li>
                <li class="nav-item">
                    <button class="nav-link text-white" id="tabVehiclesList-tab" data-bs-toggle="tab" data-bs-target="#tabVehiclesList">
                        <i class="fa-solid fa-car me-1"></i>Detected Vehicles Telemetry (<span id="countVehicleDetections">0</span>)
                    </button>
                </li>
            </ul>

            <div class="tab-content" id="detailTabContent">
                <div class="tab-pane fade show active" id="tabSlotsMap">
                    <div class="table-responsive" style="max-height: 280px; overflow-y: auto;">
                        <table class="table table-dark table-hover table-sm align-middle fs-8 mb-0">
                            <thead class="text-slate-400 border-slate-700 sticky-top bg-slate-900">
                                <tr>
                                    <th>Slot Code</th>
                                    <th>Zone</th>
                                    <th>Type</th>
                                    <th>Status</th>
                                    <th>Vehicle Overlap IoU</th>
                                    <th>Matched Entity</th>
                                </tr>
                            </thead>
                            <tbody id="slotResultsTableBody">
                                <tr><td colspan="6" class="text-center text-slate-500 py-3">Run vision inference to populate mapping</td></tr>
                            </tbody>
                        </table>
                    </div>
                </div>

                <div class="tab-pane fade" id="tabVehiclesList">
                    <div class="table-responsive" style="max-height: 280px; overflow-y: auto;">
                        <table class="table table-dark table-hover table-sm align-middle fs-8 mb-0">
                            <thead class="text-slate-400 border-slate-700 sticky-top bg-slate-900">
                                <tr>
                                    <th>#</th>
                                    <th>Class</th>
                                    <th>Confidence</th>
                                    <th>Bounding Box [X1, Y1, X2, Y2]</th>
                                    <th>Detector Engine</th>
                                </tr>
                            </thead>
                            <tbody id="vehicleDetectionsTableBody">
                                <tr><td colspan="5" class="text-center text-slate-500 py-3">No vehicles detected yet</td></tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    </div>
</div>
{% endblock %}

{% block extra_js %}
<script src="{{ url_for('static', filename='js/cv_detector.js') }}"></script>
{% endblock %}
````

## 25. `templates/parking_layout.html`

````html
{% extends 'base.html' %}

{% block title %}Parking Layout & Slot Management{% endblock %}

{% block content %}
<div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
    <div>
        <h3 class="fw-semibold mb-1 text-white">Parking Lot Map &amp; Bays</h3>
        <p class="text-slate-400 mb-0 fs-7">
            Click any bay on the floorplan or table below to inspect or update its status.
        </p>
    </div>
    <div class="d-flex gap-2 flex-wrap">
        <button id="btnReloadLayout" class="btn btn-outline-secondary text-light btn-sm d-flex align-items-center gap-2 px-3">
            <i class="fa-solid fa-arrows-rotate"></i>
            <span>Refresh</span>
        </button>
        <button id="btnTriggerScan" class="btn btn-primary btn-sm d-flex align-items-center gap-2 px-3">
            <i class="fa-solid fa-camera"></i>
            <span>Sync from Camera</span>
        </button>
    </div>
</div>

<div class="glass-card p-3 mb-4">
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div class="d-flex flex-wrap align-items-center gap-1" id="filterButtonGroup">
            <span class="fs-8 text-slate-400 me-2 fw-semibold text-uppercase">Filters:</span>
            <button class="btn btn-sm btn-primary rounded-pill px-3 py-1 fs-8 filter-btn active" data-filter="ALL">All Bays (<span id="countAll">22</span>)</button>
            <button class="btn btn-sm btn-outline-light rounded-pill px-3 py-1 fs-8 filter-btn" data-filter="AVAILABLE">Available</button>
            <button class="btn btn-sm btn-outline-light rounded-pill px-3 py-1 fs-8 filter-btn" data-filter="OCCUPIED">Occupied</button>
            <button class="btn btn-sm btn-outline-light rounded-pill px-3 py-1 fs-8 filter-btn" data-filter="EV">EV Bays</button>
            <button class="btn btn-sm btn-outline-light rounded-pill px-3 py-1 fs-8 filter-btn" data-filter="ACCESSIBLE">Accessible</button>
        </div>
        <div class="d-flex align-items-center gap-3 fs-8 text-slate-300">
            <span class="d-flex align-items-center gap-1"><span class="badge bg-success">&nbsp;</span> Available</span>
            <span class="d-flex align-items-center gap-1"><span class="badge bg-danger">&nbsp;</span> Occupied</span>
            <span class="d-flex align-items-center gap-1"><span class="badge bg-primary">&nbsp;</span> Reserved</span>
            <span class="d-flex align-items-center gap-1"><span class="badge bg-warning text-dark">&nbsp;</span> Maintenance</span>
        </div>
    </div>
</div>

<div class="glass-card p-4 mb-4">
    <div class="d-flex justify-content-between align-items-center mb-3">
        <h5 class="fs-6 fw-semibold text-white mb-0">
            <i class="fa-solid fa-map text-warning me-2"></i>Parking Lot Digital Twin (Interactive Map)
        </h5>
        <span class="badge bg-slate-800 text-slate-300 fs-8 font-mono">Click any slot to inspect or override</span>
    </div>

    <div class="border border-slate-800 rounded bg-slate-950 p-2 position-relative overflow-auto" style="min-height: 480px;">
        <svg id="svgParkingLot" viewBox="0 0 1320 700" width="100%" height="520" style="background-color: #0b1120; border-radius: 8px;">
            <defs>
                <pattern id="gatePattern" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <rect width="5" height="10" fill="#f97316"/>
                    <rect x="5" width="5" height="10" fill="#1e293b"/>
                </pattern>
            </defs>

            <rect x="30" y="270" width="1260" height="150" fill="#1e293b" rx="8"/>
            <line x1="60" y1="345" x2="1270" y2="345" stroke="#facc15" stroke-width="3" stroke-dasharray="25, 20"/>

            <path d="M 220 315 L 340 315 M 325 305 L 340 315 L 325 325" stroke="#94a3b8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
            <path d="M 960 375 L 840 375 M 855 365 L 840 375 L 855 385" stroke="#94a3b8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>

            <rect x="10" y="270" width="30" height="150" fill="url(#gatePattern)" rx="4"/>
            <text x="25" y="340" fill="#ffffff" font-size="12" font-family="'JetBrains Mono', monospace" font-weight="bold" transform="rotate(-90 25 340)" text-anchor="middle">GATE ENTRANCE</text>

            <rect x="50" y="50" width="660" height="35" fill="rgba(59, 130, 246, 0.15)" stroke="#3b82f6" stroke-width="1" rx="6"/>
            <text x="65" y="73" fill="#60a5fa" font-size="14" font-weight="bold">ZONE A: ENTRANCE WING (6m - 18m)</text>

            <rect x="730" y="50" width="530" height="35" fill="rgba(168, 85, 247, 0.15)" stroke="#a855f7" stroke-width="1" rx="6"/>
            <text x="745" y="73" fill="#c084fc" font-size="14" font-weight="bold">ZONE B: CENTRAL WING (22m - 29m)</text>

            <rect x="50" y="615" width="660" height="35" fill="rgba(100, 116, 139, 0.15)" stroke="#64748b" stroke-width="1" rx="6"/>
            <text x="65" y="638" fill="#94a3b8" font-size="14" font-weight="bold">ZONE C: WEST DECK &amp; VIP (30m - 40m)</text>

            <rect x="730" y="615" width="440" height="35" fill="rgba(16, 185, 129, 0.15)" stroke="#10b981" stroke-width="1" rx="6"/>
            <text x="745" y="638" fill="#34d399" font-size="14" font-weight="bold">ZONE EV: ECO CHARGING BAY (18m - 25m)</text>

            <g id="svgSlotsGroup"></g>
        </svg>
    </div>
</div>

<div class="glass-card p-4">
    <div class="d-flex justify-content-between align-items-center mb-3">
        <h5 class="fs-6 fw-semibold text-white mb-0">
            <i class="fa-solid fa-list-check text-info me-2"></i>Parking Bay Management Registry
        </h5>
        <div class="input-group input-group-sm" style="max-width: 260px;">
            <span class="input-group-text bg-slate-800 border-slate-700 text-slate-400"><i class="fa-solid fa-search"></i></span>
            <input type="text" id="inputSearchSlot" class="form-control bg-slate-900 border-slate-700 text-white" placeholder="Search slot ID or Plate...">
        </div>
    </div>

    <div class="table-responsive">
        <table class="table table-dark table-hover table-sm align-middle fs-8 mb-0">
            <thead class="text-slate-400 border-slate-700">
                <tr>
                    <th>Slot ID</th>
                    <th>Zone</th>
                    <th>Category</th>
                    <th>Distance</th>
                    <th>Status</th>
                    <th>Current Vehicle</th>
                    <th>Vehicle Type</th>
                    <th>Last Status Change</th>
                    <th>Action</th>
                </tr>
            </thead>
            <tbody id="slotTableBody">
                <tr><td colspan="9" class="text-center text-slate-500 py-3">Loading parking inventory...</td></tr>
            </tbody>
        </table>
    </div>
</div>

<div class="modal fade" id="slotModal" tabindex="-1">
    <div class="modal-dialog modal-dialog-centered">
        <div class="modal-content bg-slate-900 text-white border border-slate-700">
            <div class="modal-header border-slate-800">
                <h5 class="modal-title fs-6">
                    <i class="fa-solid fa-sliders text-primary me-2"></i>Configure Slot: <strong id="modalSlotCode" class="text-info font-mono">--</strong>
                </h5>
                <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body fs-8 text-slate-300">
                <input type="hidden" id="modalHiddenSlotCode">
                <div class="row g-2 mb-3">
                    <div class="col-6">
                        <label class="form-label text-slate-400">Zone Topology:</label>
                        <div id="modalSlotZone" class="fw-semibold text-white font-mono">--</div>
                    </div>
                    <div class="col-6">
                        <label class="form-label text-slate-400">Bay Category:</label>
                        <div id="modalSlotType" class="fw-semibold text-white font-mono">--</div>
                    </div>
                    <div class="col-6">
                        <label class="form-label text-slate-400">Distance from Entrance:</label>
                        <div id="modalSlotDist" class="fw-semibold text-white font-mono">--</div>
                    </div>
                    <div class="col-6">
                        <label class="form-label text-slate-400">Spatial Coordinates:</label>
                        <div id="modalSlotCoords" class="fw-semibold text-slate-400 font-mono">--</div>
                    </div>
                </div>

                <hr class="border-slate-800">

                <div class="mb-3">
                    <label class="form-label text-slate-300 fw-semibold">Override Status:</label>
                    <select id="modalSelectStatus" class="form-select form-select-sm bg-slate-800 border-slate-700 text-white">
                        <option value="AVAILABLE">AVAILABLE (Green)</option>
                        <option value="OCCUPIED">OCCUPIED (Red)</option>
                        <option value="RESERVED">RESERVED (Blue)</option>
                        <option value="MAINTENANCE">TEMPORARILY UNAVAILABLE / MAINTENANCE (Yellow)</option>
                    </select>
                </div>

                <div class="mb-3">
                    <label class="form-label text-slate-300">Assigned Vehicle Plate (Optional):</label>
                    <input type="text" id="modalInputPlate" class="form-control form-control-sm bg-slate-800 border-slate-700 text-white font-mono" placeholder="e.g. DL-01-AB-1234">
                </div>

                <div class="mb-2">
                    <label class="form-label text-slate-300">Vehicle Type:</label>
                    <select id="modalSelectVehicleType" class="form-select form-select-sm bg-slate-800 border-slate-700 text-white">
                        <option value="CAR">CAR</option>
                        <option value="EV">EV</option>
                        <option value="MOTORCYCLE">MOTORCYCLE</option>
                        <option value="TRUCK">TRUCK</option>
                        <option value="ACCESSIBLE">ACCESSIBLE</option>
                    </select>
                </div>
            </div>
            <div class="modal-footer border-slate-800">
                <button type="button" class="btn btn-secondary btn-sm" data-bs-dismiss="modal">Cancel</button>
                <button type="button" class="btn btn-primary btn-sm" id="btnSaveSlotChanges">Save Changes</button>
            </div>
        </div>
    </div>
</div>
{% endblock %}

{% block extra_js %}
<script src="{{ url_for('static', filename='js/parking_map.js') }}"></script>
{% endblock %}
````

## 26. `templates/allocation.html`

````html
{% extends 'base.html' %}

{% block title %}Dynamic Space Allocation Algorithm{% endblock %}

{% block content %}
<div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
    <div>
        <h3 class="fw-semibold mb-1 text-white">Dynamic Slot Assignment</h3>
        <p class="text-slate-400 mb-0 fs-7">
            Rank available bays by entrance distance, zone load, and vehicle compatibility.
        </p>
    </div>
    <div>
        <span class="badge panel-subcard text-slate-300 fs-8 font-mono px-3 py-2">
            Cost Minimization Model
        </span>
    </div>
</div>

<div class="glass-card p-4 mb-4 border-warning-subtle">
    <div class="row align-items-center g-3">
        <div class="col-lg-7">
            <h5 class="fs-6 fw-semibold text-warning mb-2">
                <i class="fa-solid fa-square-root-variable me-2"></i>Algorithmic Optimization Model
            </h5>
            <div class="p-3 rounded bg-slate-950 border border-slate-800 font-mono text-center fs-6 text-white mb-2 shadow-inner">
                <span class="text-info fw-bold">Slot Score</span> =
                (<span class="text-primary">W<sub>1</sub></span> &times; Distance) +
                (<span class="text-info">W<sub>2</sub></span> &times; Congestion) +
                (<span class="text-warning">W<sub>3</sub></span> &times; Priority Penalty)
            </div>
            <p class="fs-8 text-slate-400 mb-0">
                The allocation engine evaluates all currently available slots, penalizes zone congestion and vehicle category incompatibilities, and deterministically allocates the slot with the <strong>lowest valid score</strong>.
            </p>
        </div>

        <div class="col-lg-5">
            <div class="p-3 rounded bg-slate-900 border border-slate-800 fs-8">
                <div class="fw-semibold text-slate-300 mb-2">Algorithm Weight Calibration:</div>

                <div class="mb-2">
                    <div class="d-flex justify-content-between text-slate-400 mb-1">
                        <span>W1 (Entrance Distance Weight):</span>
                        <strong id="valW1" class="text-primary font-mono">0.45</strong>
                    </div>
                    <input type="range" class="form-range" id="sliderW1" min="0.10" max="0.80" step="0.05" value="0.45">
                </div>

                <div class="mb-2">
                    <div class="d-flex justify-content-between text-slate-400 mb-1">
                        <span>W2 (Zone Congestion Weight):</span>
                        <strong id="valW2" class="text-info font-mono">0.35</strong>
                    </div>
                    <input type="range" class="form-range" id="sliderW2" min="0.10" max="0.80" step="0.05" value="0.35">
                </div>

                <div>
                    <div class="d-flex justify-content-between text-slate-400 mb-1">
                        <span>W3 (Priority &amp; Rules Weight):</span>
                        <strong id="valW3" class="text-warning font-mono">0.20</strong>
                    </div>
                    <input type="range" class="form-range" id="sliderW3" min="0.10" max="0.80" step="0.05" value="0.20">
                </div>
            </div>
        </div>
    </div>
</div>

<div class="row g-4">
    <div class="col-lg-4">
        <div class="glass-card p-4 mb-4">
            <h5 class="fs-6 fw-semibold text-white mb-3">
                <i class="fa-solid fa-car-tunnel text-primary me-2"></i>Parking Request Parameters
            </h5>

            <form id="formAllocationRequest">
                <div class="mb-3">
                    <label class="form-label fs-8 text-slate-300">Vehicle License Plate: <span class="text-danger">*</span></label>
                    <input type="text" id="inputVehiclePlate" class="form-control form-control-sm bg-slate-900 border-slate-700 text-white font-mono" placeholder="e.g. MH-12-PQ-9081" value="MH-12-PQ-9081" required>
                </div>

                <div class="mb-3">
                    <label class="form-label fs-8 text-slate-300">Driver / Guest Name:</label>
                    <input type="text" id="inputDriverName" class="form-control form-control-sm bg-slate-900 border-slate-700 text-white" placeholder="e.g. Dr. Aryan Sharma" value="Dr. Aryan Sharma">
                </div>

                <div class="mb-3">
                    <label class="form-label fs-8 text-slate-300">Vehicle Category:</label>
                    <select id="selectVehicleType" class="form-select form-select-sm bg-slate-900 border-slate-700 text-white font-mono">
                        <option value="CAR" selected>Standard Car (Sedan / SUV / Hatchback)</option>
                        <option value="EV">Electric Vehicle (EV)</option>
                        <option value="MOTORCYCLE">Two-Wheeler / Motorcycle</option>
                        <option value="ACCESSIBLE">Accessible / Mobility Impaired</option>
                        <option value="TRUCK">Heavy Commercial / Delivery Truck</option>
                    </select>
                </div>

                <div class="form-check form-switch mb-2">
                    <input class="form-check-input" type="checkbox" id="checkNeedsEV">
                    <label class="form-check-label fs-8 text-slate-300" for="checkNeedsEV">
                        Requires Fast EV Charging Station
                    </label>
                </div>

                <div class="form-check form-switch mb-3">
                    <input class="form-check-input" type="checkbox" id="checkHasAccessiblePass">
                    <label class="form-check-label fs-8 text-slate-300" for="checkHasAccessiblePass">
                        Has Disability / PRM Parking Permit
                    </label>
                </div>

                <div class="mb-4">
                    <label class="form-label fs-8 text-slate-300">Preferred Zone (Optional):</label>
                    <select id="selectPreferredZone" class="form-select form-select-sm bg-slate-900 border-slate-700 text-white">
                        <option value="ANY" selected>Any Zone (Let Algorithm Optimize)</option>
                        <option value="Zone A">Zone A (Entrance Wing)</option>
                        <option value="Zone B">Zone B (Central Wing)</option>
                        <option value="Zone C">Zone C (West Deck &amp; VIP)</option>
                        <option value="Zone EV">Zone EV (Eco Charging Bay)</option>
                    </select>
                </div>

                <div class="d-grid gap-2">
                    <button type="button" id="btnPreviewEvaluation" class="btn btn-outline-info btn-sm py-2 fw-semibold">
                        <i class="fa-solid fa-calculator me-1"></i> Preview Algorithmic Scores
                    </button>
                    <button type="button" id="btnExecuteAllocation" class="btn btn-success btn-sm py-2 fw-semibold">
                        <i class="fa-solid fa-check-circle me-1"></i> Execute Live Allocation &amp; Issue Pass
                    </button>
                </div>
            </form>
        </div>

        <div class="glass-card p-4">
            <h5 class="fs-6 fw-semibold text-white mb-2">
                <i class="fa-solid fa-right-from-bracket text-danger me-2"></i>Vehicle Exit &amp; Release Tool
            </h5>
            <p class="fs-8 text-slate-400 mb-3">Enter ticket number or vehicle plate to release slot and calculate fee.</p>

            <div class="input-group input-group-sm mb-3">
                <input type="text" id="inputReleaseKey" class="form-control bg-slate-900 border-slate-700 text-white font-mono" placeholder="Ticket # or Plate...">
                <button id="btnReleaseSlot" class="btn btn-outline-danger">Release Bay</button>
            </div>
            <div id="releaseResultAlert" class="d-none alert alert-success fs-8 py-2 px-3 mb-0"></div>
        </div>
    </div>

    <div class="col-lg-8">
        <div id="recommendedSlotCard" class="glass-card p-4 mb-4 border-primary">
            <div class="d-flex justify-content-between align-items-center mb-3">
                <div class="d-flex align-items-center gap-2">
                    <span class="badge bg-primary text-white fs-8">RANK #1 OPTIMAL</span>
                    <h5 class="fs-6 fw-semibold text-white mb-0">Recommended Available Space</h5>
                </div>
                <div id="badgeBestScore" class="badge bg-success-subtle text-success border border-success-subtle font-mono fs-7">
                    Final Score: Calculating...
                </div>
            </div>

            <div class="row align-items-center g-3 mb-3">
                <div class="col-sm-4 text-center">
                    <div class="p-3 rounded bg-slate-950 border border-slate-800">
                        <div class="fs-8 text-slate-400 text-uppercase mb-1">Assigned Slot Bay</div>
                        <div class="display-6 fw-bold text-info font-mono" id="dispSlotCode">P-00</div>
                        <div class="badge bg-slate-800 text-slate-300 font-mono mt-1" id="dispSlotZone">Zone --</div>
                    </div>
                </div>

                <div class="col-sm-8">
                    <div class="row g-2 text-center fs-8">
                        <div class="col-4">
                            <div class="p-2 rounded bg-slate-900 border border-slate-800">
                                <span class="text-slate-400 d-block">Distance (W1)</span>
                                <strong class="text-primary font-mono" id="dispScoreDist">--</strong>
                                <span class="d-block text-slate-500 fs-8" id="dispDistMeters">--m</span>
                            </div>
                        </div>
                        <div class="col-4">
                            <div class="p-2 rounded bg-slate-900 border border-slate-800">
                                <span class="text-slate-400 d-block">Congestion (W2)</span>
                                <strong class="text-info font-mono" id="dispScoreCong">--</strong>
                                <span class="d-block text-slate-500 fs-8" id="dispCongPct">--%</span>
                            </div>
                        </div>
                        <div class="col-4">
                            <div class="p-2 rounded bg-slate-900 border border-slate-800">
                                <span class="text-slate-400 d-block">Priority (W3)</span>
                                <strong class="text-warning font-mono" id="dispScorePrio">--</strong>
                                <span class="d-block text-slate-500 fs-8">Penalty</span>
                            </div>
                        </div>
                    </div>

                    <div class="p-2 rounded bg-slate-800 border border-slate-700 mt-2 fs-8 text-slate-300" id="dispExplanation">
                        <i class="fa-solid fa-circle-info text-info me-1"></i>
                        Click "Preview Algorithmic Scores" or "Execute Live Allocation" to inspect recommendation reason.
                    </div>
                </div>
            </div>

            <div class="fs-8 text-slate-400" id="dispAlternativesContainer">
                <strong>Next Best Alternative Bays:</strong> <span id="dispAlternativesList">--</span>
            </div>
        </div>

        <div class="glass-card p-4">
            <div class="d-flex justify-content-between align-items-center mb-3">
                <h5 class="fs-6 fw-semibold text-white mb-0">
                    <i class="fa-solid fa-list-ol text-warning me-2"></i>Comprehensive Algorithmic Candidate Ranking
                </h5>
                <span class="badge bg-slate-800 text-slate-300 fs-8 font-mono">Sorted Ascending by Cost Score</span>
            </div>

            <div class="table-responsive" style="max-height: 380px; overflow-y: auto;">
                <table class="table table-dark table-hover table-sm align-middle fs-8 mb-0">
                    <thead class="text-slate-400 border-slate-700 sticky-top bg-slate-900">
                        <tr>
                            <th>Rank</th>
                            <th>Slot Code</th>
                            <th>Zone</th>
                            <th>Bay Type</th>
                            <th>Distance</th>
                            <th>Zone Congestion</th>
                            <th>Priority Penalty</th>
                            <th>Total Weighted Score</th>
                        </tr>
                    </thead>
                    <tbody id="rankedCandidatesTableBody">
                        <tr><td colspan="8" class="text-center text-slate-500 py-3">Evaluating candidate slots...</td></tr>
                    </tbody>
                </table>
            </div>
        </div>
    </div>
</div>
{% endblock %}

{% block extra_js %}
<script src="{{ url_for('static', filename='js/allocation_simulator.js') }}"></script>
{% endblock %}
````

## 27. `templates/driver_portal.html`

````html
{% extends 'base.html' %}

{% block title %}Driver Kiosk{% endblock %}

{% block content %}
<div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
    <div>
        <h3 class="fw-semibold mb-1 text-white">Driver Entry &amp; Checkout Kiosk</h3>
        <p class="text-slate-400 mb-0 fs-7">
            Request a parking bay, view your active pass, or complete checkout payment.
        </p>
    </div>
    <div class="d-inline-flex align-items-center gap-3 px-3 py-2 rounded panel-card fs-8">
        <span class="d-flex align-items-center gap-1">
            <span class="status-dot status-dot-live"></span>
            <span>Available: <strong id="kioskAvailCount" class="text-success font-mono">--</strong></span>
        </span>
        <span class="text-slate-600">|</span>
        <span>Occupied: <strong id="kioskOccCount" class="text-danger font-mono">--</strong></span>
    </div>
</div>

<div class="row g-4 justify-content-center">
    <div class="col-lg-8">
        <ul class="nav nav-pills nav-fill mb-4 panel-card p-1 fs-7" id="driverTabs" role="tablist">
            <li class="nav-item">
                <button class="nav-link active py-2" id="tabRequest-tab" data-bs-toggle="pill" data-bs-target="#tabRequest">
                    <i class="fa-solid fa-ticket me-1"></i> 1. Request Bay
                </button>
            </li>
            <li class="nav-item">
                <button class="nav-link py-2" id="tabPass-tab" data-bs-toggle="pill" data-bs-target="#tabPass">
                    <i class="fa-solid fa-qrcode me-1"></i> 2. Digital Pass
                </button>
            </li>
            <li class="nav-item">
                <button class="nav-link py-2" id="tabExit-tab" data-bs-toggle="pill" data-bs-target="#tabExit">
                    <i class="fa-solid fa-receipt me-1"></i> 3. Exit &amp; Pay
                </button>
            </li>
        </ul>

        <div class="tab-content" id="driverTabContent">
            <!-- TAB 1: REQUEST -->
            <div class="tab-pane fade show active" id="tabRequest">
                <div class="panel-card p-4">
                    <h6 class="fw-semibold text-white mb-3">Vehicle &amp; Driver Details</h6>

                    <form id="driverRequestForm">
                        <div class="row g-3 mb-3">
                            <div class="col-md-6">
                                <label class="form-label fs-8 text-slate-300">Vehicle License Plate <span class="text-danger">*</span></label>
                                <input type="text" id="driverPlate" class="form-control font-mono text-uppercase" placeholder="e.g. KA-05-MN-2026" required>
                            </div>
                            <div class="col-md-6">
                                <label class="form-label fs-8 text-slate-300">Driver Name</label>
                                <input type="text" id="driverName" class="form-control" placeholder="e.g. Rohan Sharma" value="Guest Driver">
                            </div>
                        </div>

                        <div class="mb-3">
                            <label class="form-label fs-8 text-slate-300">Vehicle Type</label>
                            <div class="row g-2">
                                <div class="col-6 col-md-3">
                                    <input type="radio" class="btn-check" name="vehicleCategory" id="catCar" value="CAR" checked>
                                    <label class="btn btn-outline-secondary text-light w-100 p-2 text-center fs-8 h-100 d-flex flex-column align-items-center justify-content-center" for="catCar">
                                        <i class="fa-solid fa-car fs-5 mb-1 text-primary"></i>
                                        <span>Standard Car</span>
                                    </label>
                                </div>
                                <div class="col-6 col-md-3">
                                    <input type="radio" class="btn-check" name="vehicleCategory" id="catEV" value="EV">
                                    <label class="btn btn-outline-secondary text-light w-100 p-2 text-center fs-8 h-100 d-flex flex-column align-items-center justify-content-center" for="catEV">
                                        <i class="fa-solid fa-bolt fs-5 mb-1 text-success"></i>
                                        <span>Electric (EV)</span>
                                    </label>
                                </div>
                                <div class="col-6 col-md-3">
                                    <input type="radio" class="btn-check" name="vehicleCategory" id="catMoto" value="MOTORCYCLE">
                                    <label class="btn btn-outline-secondary text-light w-100 p-2 text-center fs-8 h-100 d-flex flex-column align-items-center justify-content-center" for="catMoto">
                                        <i class="fa-solid fa-motorcycle fs-5 mb-1 text-warning"></i>
                                        <span>Two-Wheeler</span>
                                    </label>
                                </div>
                                <div class="col-6 col-md-3">
                                    <input type="radio" class="btn-check" name="vehicleCategory" id="catPRM" value="ACCESSIBLE">
                                    <label class="btn btn-outline-secondary text-light w-100 p-2 text-center fs-8 h-100 d-flex flex-column align-items-center justify-content-center" for="catPRM">
                                        <i class="fa-solid fa-wheelchair fs-5 mb-1 text-info"></i>
                                        <span>Accessible</span>
                                    </label>
                                </div>
                            </div>
                        </div>

                        <div class="panel-subcard p-3 mb-4">
                            <div class="form-check form-switch mb-2">
                                <input class="form-check-input" type="checkbox" id="driverNeedsEV">
                                <label class="form-check-label fs-8 text-slate-300" for="driverNeedsEV">
                                    Requires EV charging port
                                </label>
                            </div>
                            <div class="form-check form-switch mb-0">
                                <input class="form-check-input" type="checkbox" id="driverHasPRM">
                                <label class="form-check-label fs-8 text-slate-300" for="driverHasPRM">
                                    Accessible / PRM permit holder
                                </label>
                            </div>
                        </div>

                        <button type="submit" id="btnRequestSlotDriver" class="btn btn-primary w-100 py-2 fw-semibold fs-7">
                            <i class="fa-solid fa-check me-1"></i> Allocate Parking Bay
                        </button>
                    </form>

                    <div id="driverBookingError" class="d-none alert alert-danger fs-8 mt-3 mb-0"></div>
                </div>
            </div>

            <!-- TAB 2: DIGITAL PASS -->
            <div class="tab-pane fade" id="tabPass">
                <div id="noPassPrompt" class="panel-card p-5 text-center text-slate-400">
                    <i class="fa-solid fa-ticket-simple fs-1 text-slate-600 mb-3"></i>
                    <h6 class="text-white">No Active Pass Selected</h6>
                    <p class="fs-8 text-slate-400">Submit a parking request in Step 1 to generate and save a digital pass.</p>
                    <button class="btn btn-primary btn-sm px-4" onclick="document.getElementById('tabRequest-tab').click();">
                        Request a Bay
                    </button>
                </div>

                <div id="ticketContainer" class="d-none">
                    <div class="ticket-card p-4 text-white mb-4">
                        <div class="d-flex justify-content-between align-items-center border-bottom border-slate-700 pb-3 mb-3">
                            <div>
                                <div class="fw-semibold">PARKING ENTRY PASS</div>
                                <div class="fs-8 text-slate-400 font-mono" id="ticketNumberDisp">TKT-XXXXXX</div>
                            </div>
                            <span class="badge bg-success-subtle text-success border border-success-subtle font-mono">ACTIVE</span>
                        </div>

                        <div class="row align-items-center g-3 mb-4">
                            <div class="col-sm-6 text-center text-sm-start">
                                <div class="fs-8 text-slate-400 text-uppercase">Assigned Bay</div>
                                <div class="display-4 fw-bold text-info font-mono" id="ticketSlotCode">A-00</div>
                                <div class="badge bg-slate-900 text-slate-300 font-mono" id="ticketSlotZone">Zone --</div>
                            </div>

                            <div class="col-sm-6 text-center">
                                <div class="d-inline-block p-2 bg-white rounded">
                                    <svg id="ticketQRCodeSvg" width="100" height="100" viewBox="0 0 100 100"></svg>
                                </div>
                                <div class="fs-8 text-slate-400 mt-1 font-mono">Gate Scanner Code</div>
                            </div>
                        </div>

                        <div class="row g-2 border-top border-slate-700 pt-3 fs-8 font-mono">
                            <div class="col-6 col-md-3">
                                <span class="text-slate-400 d-block">Vehicle Plate</span>
                                <strong class="text-white" id="ticketPlateDisp">--</strong>
                            </div>
                            <div class="col-6 col-md-3">
                                <span class="text-slate-400 d-block">Type</span>
                                <strong class="text-white" id="ticketTypeDisp">--</strong>
                            </div>
                            <div class="col-6 col-md-3">
                                <span class="text-slate-400 d-block">Entry Time</span>
                                <strong class="text-white" id="ticketEntryTimeDisp">--</strong>
                            </div>
                            <div class="col-6 col-md-3">
                                <span class="text-slate-400 d-block">Rate</span>
                                <strong class="text-success" id="ticketRateDisp">&#8377;20 / hr</strong>
                            </div>
                        </div>
                    </div>

                    <div class="panel-card p-4">
                        <h6 class="fw-semibold text-white mb-3">
                            <i class="fa-solid fa-route text-success me-2"></i>Wayfinding Directions
                        </h6>
                        <div class="timeline ps-2 border-start border-2 border-primary ms-2" id="guidanceSteps"></div>

                        <div class="d-flex justify-content-end gap-2 mt-4">
                            <button class="btn btn-outline-secondary text-light btn-sm" onclick="window.print()">
                                <i class="fa-solid fa-print me-1"></i> Print
                            </button>
                            <button class="btn btn-danger btn-sm" id="btnQuickExitFromPass">
                                <i class="fa-solid fa-right-from-bracket me-1"></i> Proceed to Checkout
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- TAB 3: EXIT & PAY -->
            <div class="tab-pane fade" id="tabExit">
                <div class="panel-card p-4 mb-4">
                    <h6 class="fw-semibold text-white mb-3">Checkout &amp; Bay Release</h6>

                    <div class="row g-3 mb-4">
                        <div class="col-md-9">
                            <label class="form-label fs-8 text-slate-300">Ticket # or Vehicle License Plate</label>
                            <div class="input-group">
                                <input type="text" id="checkoutLookupKey" class="form-control font-mono text-uppercase" placeholder="e.g. DL-01-AB-1234 or TKT-...">
                                <button class="btn btn-primary" id="btnLookupBill">Look Up Bill</button>
                            </div>
                        </div>
                    </div>

                    <div id="checkoutInvoiceCard" class="d-none panel-subcard p-4 mb-3">
                        <div class="d-flex justify-content-between align-items-center mb-3">
                            <div>
                                <h6 class="fw-semibold text-white mb-0">Receipt Summary</h6>
                                <span class="fs-8 text-slate-400 font-mono" id="invTicketNo">--</span>
                            </div>
                            <span class="badge bg-warning text-dark font-mono fs-8">PENDING PAYMENT</span>
                        </div>

                        <div class="row g-2 fs-8 mb-3 border-top border-bottom border-slate-700 py-3">
                            <div class="col-6">
                                <span class="text-slate-400">Bay</span>
                                <strong class="text-white font-mono d-block" id="invSlotCode">--</strong>
                            </div>
                            <div class="col-6">
                                <span class="text-slate-400">Vehicle Plate</span>
                                <strong class="text-white font-mono d-block" id="invPlate">--</strong>
                            </div>
                            <div class="col-6">
                                <span class="text-slate-400">Entry Time</span>
                                <span class="text-slate-300 font-mono d-block" id="invEntry">--</span>
                            </div>
                            <div class="col-6">
                                <span class="text-slate-400">Exit Time</span>
                                <span class="text-slate-300 font-mono d-block" id="invExit">--</span>
                            </div>
                            <div class="col-6">
                                <span class="text-slate-400">Duration</span>
                                <strong class="text-info font-mono d-block" id="invDuration">-- minutes</strong>
                            </div>
                            <div class="col-6">
                                <span class="text-slate-400">Amount Due</span>
                                <strong class="text-success font-mono fs-6 d-block" id="invTotalAmount">&#8377;0.00</strong>
                            </div>
                        </div>

                        <button id="btnPayAndRelease" class="btn btn-success w-100 py-2 fw-semibold">
                            <i class="fa-solid fa-circle-check me-1"></i> Confirm Payment &amp; Release Bay
                        </button>
                    </div>

                    <div id="checkoutSuccessNotice" class="d-none alert alert-success fs-8 mb-0">
                        <i class="fa-solid fa-circle-check me-2"></i>
                        <span id="checkoutSuccessMsg">Payment confirmed. Bay released!</span>
                    </div>
                </div>

                <!-- Currently Parked Vehicles List (from DB) -->
                <div class="panel-card p-4">
                    <div class="d-flex justify-content-between align-items-center mb-3">
                        <h6 class="fw-semibold text-white mb-0">Currently Parked Vehicles</h6>
                        <span class="fs-8 text-slate-400">Click to load into checkout</span>
                    </div>
                    <div class="table-responsive">
                        <table class="table table-dark table-hover table-sm align-middle fs-8 mb-0">
                            <thead class="text-slate-400">
                                <tr>
                                    <th>Ticket</th>
                                    <th>Bay</th>
                                    <th>Plate</th>
                                    <th>Driver</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody id="activeParkedTableBody">
                                <tr><td colspan="5" class="text-center text-slate-400 py-3">Loading active vehicles...</td></tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    </div>
</div>
{% endblock %}

{% block extra_js %}
<script src="{{ url_for('static', filename='js/driver_portal.js') }}"></script>
{% endblock %}
````

## 28. `tests/test_engines.py`

````python
import json
import os
import unittest

os.environ['DATABASE_URL'] = 'sqlite:///:memory:'

from app import create_app
from core.allocation_engine import DynamicAllocationEngine
from core.cv_engine import CVEvaluationEngine
from core.sample_generator import ParkingSampleGenerator
from core.slot_manager import SlotManager
from models.database import AllocationLog, ParkingSlot, db


class TestSmartParkingSystem(unittest.TestCase):
    def setUp(self):
        self.app = create_app()
        self.client = self.app.test_client()
        self.app_context = self.app.app_context()
        self.app_context.push()
        db.create_all()
        SlotManager.initialize_default_slots()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        db.engine.dispose()
        self.app_context.pop()

    def test_01_slots_initialization(self):
        """Verify 22 parking slots across 4 zones are seeded."""
        slots = ParkingSlot.query.all()
        self.assertEqual(len(slots), 22)

        self.assertEqual(len([s for s in slots if s.zone == 'Zone A']), 6)
        self.assertEqual(len([s for s in slots if s.zone == 'Zone B']), 6)
        self.assertEqual(len([s for s in slots if s.zone == 'Zone C']), 6)
        self.assertEqual(len([s for s in slots if s.zone == 'Zone EV']), 4)

    def test_02_dynamic_allocation_algorithm(self):
        """Verify weighted scoring and category priority matching."""
        engine = DynamicAllocationEngine(w_dist=0.45, w_cong=0.35, w_prio=0.20)

        candidates, err = engine.evaluate_slots(vehicle_type='CAR')
        self.assertIsNone(err)
        self.assertGreater(len(candidates), 0)
        self.assertEqual(candidates[0]['slot'].status, 'AVAILABLE')

        candidates_ev, _ = engine.evaluate_slots(vehicle_type='EV', requires_ev_charging=True)
        self.assertEqual(candidates_ev[0]['slot'].slot_type, 'EV')
        self.assertEqual(candidates_ev[0]['slot'].zone, 'Zone EV')

        candidates_prm, _ = engine.evaluate_slots(vehicle_type='ACCESSIBLE', has_accessible_pass=True)
        self.assertEqual(candidates_prm[0]['slot'].slot_type, 'ACCESSIBLE')

    def test_03_booking_and_duplicate_prevention(self):
        """Verify slot assignment, DB lock, and duplicate plate rejection."""
        engine = DynamicAllocationEngine()
        plate = 'KA-01-TEST-1001'

        res, err = engine.allocate_best_slot(vehicle_plate=plate, vehicle_type='CAR')
        self.assertIsNone(err)
        self.assertIsNotNone(res['ticket_number'])
        allocated_code = res['slot']['slot_code']

        slot_db = ParkingSlot.query.filter_by(slot_code=allocated_code).first()
        self.assertEqual(slot_db.status, 'OCCUPIED')
        self.assertEqual(slot_db.current_vehicle_plate, plate)

        _, dup_err = engine.allocate_best_slot(vehicle_plate=plate, vehicle_type='CAR')
        self.assertIsNotNone(dup_err)
        self.assertIn('already has an active allocation', dup_err)

    def test_04_lookup_and_vehicle_exit_release(self):
        """Verify live bill lookup, checkout fee calculation, and slot release."""
        engine = DynamicAllocationEngine()
        plate = 'DL-04-EXIT-9999'

        res, _ = engine.allocate_best_slot(vehicle_plate=plate, vehicle_type='CAR')
        ticket = res['ticket_number']
        slot_code = res['slot']['slot_code']

        # Lookup endpoint
        r_lookup = self.client.get(f'/api/allocation/lookup?key={ticket}')
        self.assertEqual(r_lookup.status_code, 200)
        d_lookup = json.loads(r_lookup.data)
        self.assertEqual(d_lookup['data']['slot_code'], slot_code)
        self.assertGreater(d_lookup['data']['fee_amount'], 0)

        # Release
        rel_res, rel_err = DynamicAllocationEngine.release_slot(ticket)
        self.assertIsNone(rel_err)
        self.assertEqual(rel_res['ticket_number'], ticket)
        self.assertGreaterEqual(rel_res['duration_minutes'], 1)
        self.assertGreater(rel_res['fee_amount'], 0)

        slot_db = ParkingSlot.query.filter_by(slot_code=slot_code).first()
        self.assertEqual(slot_db.status, 'AVAILABLE')
        self.assertIsNone(slot_db.current_vehicle_plate)

    def test_05_computer_vision_occupancy_mapping(self):
        """Verify CV vehicle detection and slot overlap mapping."""
        cv_engine = CVEvaluationEngine()
        scene = ParkingSampleGenerator.generate_parking_scene(occupied_codes=['A-01', 'B-02', 'EV-01'])
        slots = [s.to_dict() for s in SlotManager.get_all_slots()]

        _, slot_results, detections, stats = cv_engine.analyze_parking_occupancy(scene, slots)
        self.assertGreater(len(detections), 0)
        self.assertEqual(len(slot_results), len(slots))
        self.assertGreater(stats['occupied_count'], 0)
        self.assertGreater(stats['vacant_count'], 0)

    def test_06_rest_api_endpoints_and_video(self):
        """Verify REST API contracts including CV image & video processing and reset."""
        r1 = self.client.get('/api/parking/stats')
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(json.loads(r1.data)['stats']['total_spaces'], 22)

        r2 = self.client.get('/api/parking/zones')
        self.assertEqual(r2.status_code, 200)
        self.assertIn('Zone A', json.loads(r2.data)['zones'])

        r3 = self.client.post('/api/allocation/evaluate', json={'vehicle_type': 'CAR'})
        self.assertEqual(r3.status_code, 200)

        r4 = self.client.get('/api/cv/status')
        self.assertEqual(r4.status_code, 200)

        r5 = self.client.post('/api/cv/process-image?sync_db=false&confidence=0.35', json={'sample_name': 'sample_parking_lot_day.jpg'})
        self.assertEqual(r5.status_code, 200)
        self.assertEqual(json.loads(r5.data)['status'], 'success')

        r6 = self.client.post('/api/cv/process-video?confidence=0.35', json={'sample_name': 'sample_parking_cctv.mp4'})
        self.assertEqual(r6.status_code, 200)
        d6 = json.loads(r6.data)
        self.assertEqual(d6['status'], 'success')
        self.assertGreater(len(d6['keyframes']), 0)

        r7 = self.client.post('/api/parking/reset')
        self.assertEqual(r7.status_code, 200)
        self.assertEqual(ParkingSlot.query.count(), 22)
        self.assertGreater(AllocationLog.query.count(), 0)


if __name__ == '__main__':
    unittest.main()
````

## 29. `smoke_test.py`

````python
from app import create_app

app = create_app()
client = app.test_client()

routes = ['/', '/smart-ai-parking', '/dashboard', '/cv-detector', '/parking-layout', '/allocation', '/driver']
print('Checking frontend page routes:')
for r in routes:
    res = client.get(r)
    print(f'  {r}: {res.status_code}')
    assert res.status_code == 200, f'Route {r} failed with {res.status_code}'

print('\nChecking API endpoints:')
for endpoint in ['/api/parking/stats', '/api/parking/slots', '/api/parking/zones', '/api/cv/status', '/api/allocation/analytics']:
    res = client.get(endpoint)
    print(f'  {endpoint}: {res.status_code}')
    assert res.status_code == 200

print('\nAll smoke tests PASSED successfully!')
````

## 30. `.github/workflows/ci.yml`

````yaml
name: Smart Parking CI

on:
  push:
    branches: [ main, master ]
  pull_request:
    branches: [ main, master ]

jobs:
  test:
    runs-on: ubuntu-latest

    steps:
      - name: Check out repository
        uses: actions/checkout@v4

      - name: Set up Python 3.12
        uses: actions/setup-python@v5
        with:
          python-version: '3.12'

      - name: Install dependencies
        run: |
          python -m pip install --upgrade pip
          pip install -r requirements.txt

      - name: Run unit and API tests
        run: |
          python -m unittest tests/test_engines.py -v

      - name: Run smoke tests
        run: |
          python smoke_test.py
````

