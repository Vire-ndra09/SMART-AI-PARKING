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
