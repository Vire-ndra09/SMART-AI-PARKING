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
