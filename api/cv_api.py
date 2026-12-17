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
