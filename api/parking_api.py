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
