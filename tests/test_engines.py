import json
import os
import unittest

os.environ['DATABASE_URL'] = 'sqlite:///:memory:'

from app import create_app
from core.allocation_engine import DynamicAllocationEngine
from core.cv_engine import CVEvaluationEngine
from core.sample_generator import ParkingSampleGenerator
from core.slot_manager import SlotManager
from models.database import AllocationLog, ParkingSlot, db


class TestSmartParkingSystem(unittest.TestCase):
    def setUp(self):
        self.app = create_app()
        self.client = self.app.test_client()
        self.app_context = self.app.app_context()
        self.app_context.push()
        db.create_all()
        SlotManager.initialize_default_slots()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        db.engine.dispose()
        self.app_context.pop()

    def test_01_slots_initialization(self):
        """Verify 22 parking slots across 4 zones are seeded."""
        slots = ParkingSlot.query.all()
        self.assertEqual(len(slots), 22)

        self.assertEqual(len([s for s in slots if s.zone == 'Zone A']), 6)
        self.assertEqual(len([s for s in slots if s.zone == 'Zone B']), 6)
        self.assertEqual(len([s for s in slots if s.zone == 'Zone C']), 6)
        self.assertEqual(len([s for s in slots if s.zone == 'Zone EV']), 4)

    def test_02_dynamic_allocation_algorithm(self):
        """Verify weighted scoring and category priority matching."""
        engine = DynamicAllocationEngine(w_dist=0.45, w_cong=0.35, w_prio=0.20)

        candidates, err = engine.evaluate_slots(vehicle_type='CAR')
        self.assertIsNone(err)
        self.assertGreater(len(candidates), 0)
        self.assertEqual(candidates[0]['slot'].status, 'AVAILABLE')

        candidates_ev, _ = engine.evaluate_slots(vehicle_type='EV', requires_ev_charging=True)
        self.assertEqual(candidates_ev[0]['slot'].slot_type, 'EV')
        self.assertEqual(candidates_ev[0]['slot'].zone, 'Zone EV')

        candidates_prm, _ = engine.evaluate_slots(vehicle_type='ACCESSIBLE', has_accessible_pass=True)
        self.assertEqual(candidates_prm[0]['slot'].slot_type, 'ACCESSIBLE')

    def test_03_booking_and_duplicate_prevention(self):
        """Verify slot assignment, DB lock, and duplicate plate rejection."""
        engine = DynamicAllocationEngine()
        plate = 'KA-01-TEST-1001'

        res, err = engine.allocate_best_slot(vehicle_plate=plate, vehicle_type='CAR')
        self.assertIsNone(err)
        self.assertIsNotNone(res['ticket_number'])
        allocated_code = res['slot']['slot_code']

        slot_db = ParkingSlot.query.filter_by(slot_code=allocated_code).first()
        self.assertEqual(slot_db.status, 'OCCUPIED')
        self.assertEqual(slot_db.current_vehicle_plate, plate)

        _, dup_err = engine.allocate_best_slot(vehicle_plate=plate, vehicle_type='CAR')
        self.assertIsNotNone(dup_err)
        self.assertIn('already has an active allocation', dup_err)

    def test_04_lookup_and_vehicle_exit_release(self):
        """Verify live bill lookup, checkout fee calculation, and slot release."""
        engine = DynamicAllocationEngine()
        plate = 'DL-04-EXIT-9999'

        res, _ = engine.allocate_best_slot(vehicle_plate=plate, vehicle_type='CAR')
        ticket = res['ticket_number']
        slot_code = res['slot']['slot_code']

        # Lookup endpoint
        r_lookup = self.client.get(f'/api/allocation/lookup?key={ticket}')
        self.assertEqual(r_lookup.status_code, 200)
        d_lookup = json.loads(r_lookup.data)
        self.assertEqual(d_lookup['data']['slot_code'], slot_code)
        self.assertGreater(d_lookup['data']['fee_amount'], 0)

        # Release
        rel_res, rel_err = DynamicAllocationEngine.release_slot(ticket)
        self.assertIsNone(rel_err)
        self.assertEqual(rel_res['ticket_number'], ticket)
        self.assertGreaterEqual(rel_res['duration_minutes'], 1)
        self.assertGreater(rel_res['fee_amount'], 0)

        slot_db = ParkingSlot.query.filter_by(slot_code=slot_code).first()
        self.assertEqual(slot_db.status, 'AVAILABLE')
        self.assertIsNone(slot_db.current_vehicle_plate)

    def test_05_computer_vision_occupancy_mapping(self):
        """Verify CV vehicle detection and slot overlap mapping."""
        cv_engine = CVEvaluationEngine()
        scene = ParkingSampleGenerator.generate_parking_scene(occupied_codes=['A-01', 'B-02', 'EV-01'])
        slots = [s.to_dict() for s in SlotManager.get_all_slots()]

        _, slot_results, detections, stats = cv_engine.analyze_parking_occupancy(scene, slots)
        self.assertGreater(len(detections), 0)
        self.assertEqual(len(slot_results), len(slots))
        self.assertGreater(stats['occupied_count'], 0)
        self.assertGreater(stats['vacant_count'], 0)

    def test_06_rest_api_endpoints_and_video(self):
        """Verify REST API contracts including CV image & video processing and reset."""
        r1 = self.client.get('/api/parking/stats')
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(json.loads(r1.data)['stats']['total_spaces'], 22)

        r2 = self.client.get('/api/parking/zones')
        self.assertEqual(r2.status_code, 200)
        self.assertIn('Zone A', json.loads(r2.data)['zones'])

        r3 = self.client.post('/api/allocation/evaluate', json={'vehicle_type': 'CAR'})
        self.assertEqual(r3.status_code, 200)

        r4 = self.client.get('/api/cv/status')
        self.assertEqual(r4.status_code, 200)

        r5 = self.client.post('/api/cv/process-image?sync_db=false&confidence=0.35', json={'sample_name': 'sample_parking_lot_day.jpg'})
        self.assertEqual(r5.status_code, 200)
        self.assertEqual(json.loads(r5.data)['status'], 'success')

        r6 = self.client.post('/api/cv/process-video?confidence=0.35', json={'sample_name': 'sample_parking_cctv.mp4'})
        self.assertEqual(r6.status_code, 200)
        d6 = json.loads(r6.data)
        self.assertEqual(d6['status'], 'success')
        self.assertGreater(len(d6['keyframes']), 0)

        r7 = self.client.post('/api/parking/reset')
        self.assertEqual(r7.status_code, 200)
        self.assertEqual(ParkingSlot.query.count(), 22)
        self.assertGreater(AllocationLog.query.count(), 0)


if __name__ == '__main__':
    unittest.main()
