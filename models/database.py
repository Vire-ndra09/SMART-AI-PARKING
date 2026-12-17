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
