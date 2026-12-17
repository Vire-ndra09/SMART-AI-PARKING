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
