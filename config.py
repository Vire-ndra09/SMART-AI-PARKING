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
