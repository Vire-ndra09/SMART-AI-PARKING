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
