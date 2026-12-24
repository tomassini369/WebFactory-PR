import unittest
from gateway import island, is_allowed, requests, MAX_PER_DAY, MAX_PER_MINUTE

class GatewayTest(unittest.TestCase):
    def setUp(self):
        requests.clear()
    def test_public_terminal_islands_and_invalid_data(self):
        self.assertEqual(island({"lat":18.2299683,"lng":-65.6183551}), "mainland")
        self.assertEqual(island({"lat":18.3010075,"lng":-65.302315}), "culebra")
        self.assertEqual(island({"lat":18.1523725,"lng":-65.4428525}), "vieques")
        for value in (None, "", {"lat":True,"lng":-66}, {"lat":float("nan"),"lng":-66}, {"lat":40,"lng":-74}):
            self.assertIsNone(island(value))
    def test_minute_and_daily_caps(self):
        for _ in range(MAX_PER_MINUTE):
            self.assertTrue(is_allowed(100))
        self.assertFalse(is_allowed(100))
        self.assertTrue(is_allowed(161))
        requests[:] = [100] * MAX_PER_DAY
        self.assertFalse(is_allowed(161))
        self.assertTrue(is_allowed(86501))
if __name__ == "__main__":
    unittest.main()
