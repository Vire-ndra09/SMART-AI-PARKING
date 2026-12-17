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
    port = int(os.getenv('PORT', 5000))
    host = os.getenv('HOST', '127.0.0.1')
    print('\n' + '=' * 60)
    print(' SMART PUBLIC PARKING GUIDANCE & DYNAMIC ALLOCATION SYSTEM')
    print('=' * 60)
    print(f' Running at:       http://{host}:{port}')
    print(f' Admin Dashboard:  http://{host}:{port}/dashboard')
    print(f' CV Detector:      http://{host}:{port}/cv-detector')
    print(f' Parking Layout:   http://{host}:{port}/parking-layout')
    print(f' Allocation Sim:   http://{host}:{port}/allocation')
    print(f' Driver Portal:    http://{host}:{port}/driver')
    print('=' * 60 + '\n')
    app.run(host=host, port=port, debug=os.getenv('FLASK_DEBUG', 'true').lower() == 'true')
