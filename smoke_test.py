from app import create_app

app = create_app()
client = app.test_client()

routes = ['/', '/smart-ai-parking', '/dashboard', '/cv-detector', '/parking-layout', '/allocation', '/driver']
print('Checking frontend page routes:')
for r in routes:
    res = client.get(r)
    print(f'  {r}: {res.status_code}')
    assert res.status_code == 200, f'Route {r} failed with {res.status_code}'

print('\nChecking API endpoints:')
for endpoint in ['/api/parking/stats', '/api/parking/slots', '/api/parking/zones', '/api/cv/status', '/api/allocation/analytics']:
    res = client.get(endpoint)
    print(f'  {endpoint}: {res.status_code}')
    assert res.status_code == 200

print('\nAll smoke tests PASSED successfully!')
