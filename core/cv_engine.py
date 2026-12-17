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
