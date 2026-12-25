import base64
import http.client
import json
import os
import threading
import unittest
from unittest import mock

import server


class WineExtractionTests(unittest.TestCase):
    def test_normalize_fields_cleans_and_maps_values(self):
        fields = server.normalize_fields({
            "name": "  Château   Example ",
            "vintage": "2019",
            "grapes": ["Merlot", "merlot", " Cabernet Franc "],
            "winemaker": "Famille Example",
            "region": "Saint-Émilion",
            "country": "France",
            "wineType": "Rouge"
        })
        self.assertEqual(fields["name"], "Château Example")
        self.assertEqual(fields["vintage"], 2019)
        self.assertEqual(fields["grapes"], ["Merlot", "Cabernet Franc"])
        self.assertEqual(fields["wineType"], "red")

    def test_normalize_fields_does_not_invent_missing_values(self):
        fields = server.normalize_fields({"name": None, "vintage": "NV", "grapes": None})
        self.assertEqual(fields["name"], "")
        self.assertIsNone(fields["vintage"])
        self.assertEqual(fields["grapes"], [])
        self.assertIsNone(fields["wineType"])

    def test_scan_requires_an_api_key(self):
        with self.assertRaises(server.APIError) as context:
            server.scan_label("data:image/jpeg;base64,abc", api_key="")
        self.assertEqual(context.exception.code, "OCR_NOT_CONFIGURED")

    def test_scan_uses_ocr_then_structures_the_text(self):
        calls = []

        def request(path, payload, api_key):
            calls.append((path, payload, api_key))
            if path == "/v1/ocr":
                return {"pages": [{"markdown": "Château Example\n2019\nMerlot"}]}
            return {"choices": [{"message": {"content": json.dumps({
                "name": "Château Example",
                "vintage": 2019,
                "grapes": ["Merlot"],
                "winemaker": "",
                "region": "Bordeaux",
                "country": "France",
                "wineType": "red"
            })}}]}

        result = server.scan_label("data:image/jpeg;base64,abc", api_key="unit-test-secret", request_function=request)
        self.assertEqual([call[0] for call in calls], ["/v1/ocr", "/v1/chat/completions"])
        self.assertEqual(result["fields"]["name"], "Château Example")
        self.assertEqual(result["fields"]["region"], "Bordeaux")
        self.assertIn("Château Example\n2019", result["ocrText"])
        self.assertNotIn("unit-test-secret", json.dumps(calls[0][1]))

    def test_scan_local_mode_skips_chat_extraction(self):
        calls = []

        def request(path, payload, api_key):
            calls.append(path)
            return {"pages": [{"markdown": "RULLY\n2024"}]}

        result = server.scan_label(
            "data:image/jpeg;base64,abc",
            api_key="unit-test-secret",
            request_function=request,
            extraction="local"
        )
        self.assertEqual(calls, ["/v1/ocr"])
        self.assertEqual(result, {"ocrText": "RULLY\n2024"})

    def test_scan_rejects_an_empty_ocr_result(self):
        def request(path, payload, api_key):
            return {"pages": []}

        with self.assertRaises(server.APIError) as context:
            server.scan_label("data:image/jpeg;base64,abc", api_key="test", request_function=request)
        self.assertEqual(context.exception.code, "OCR_EMPTY")


class ImageValidationTests(unittest.TestCase):
    def test_validate_image_accepts_a_real_png_signature(self):
        content = b"\x89PNG\r\n\x1a\n" + b"image-data"
        data_url = "data:image/png;base64," + base64.b64encode(content).decode("ascii")
        server.validate_image_data_url(data_url)

    def test_validate_image_rejects_a_fake_signature(self):
        data_url = "data:image/png;base64," + base64.b64encode(b"not-a_png").decode("ascii")
        with self.assertRaises(server.APIError) as context:
            server.validate_image_data_url(data_url)
        self.assertEqual(context.exception.code, "IMAGE_INVALID")

    def test_parse_extraction_accepts_json_fences(self):
        parsed = server.parse_extraction_content("```json\n{\"name\":\"Example\"}\n```")
        self.assertEqual(parsed, {"name": "Example"})


class QuietHandler(server.ViniflowHandler):
    def log_message(self, format, *args):
        pass


class HandlerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.environment = mock.patch.dict(os.environ, {"MISTRAL_API_KEY": ""})
        cls.environment.start()
        cls.httpd = server.ThreadingHTTPServer(("127.0.0.1", 0), QuietHandler)
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls.thread.join(timeout=5)
        cls.environment.stop()

    def request(self, method, path, body=None, headers=None):
        connection = http.client.HTTPConnection("127.0.0.1", self.httpd.server_port, timeout=5)
        connection.request(method, path, body=body, headers=headers or {})
        response = connection.getresponse()
        result = response.status, {key.lower(): value for key, value in response.getheaders()}, response.read()
        connection.close()
        return result

    def test_health_and_static_app_are_served_on_loopback(self):
        status, headers, body = self.request("GET", "/api/health")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body), {"status": "ok", "ocrConfigured": False})
        self.assertIn("default-src 'self'", headers["content-security-policy"])
        status, _, body = self.request("GET", "/")
        self.assertEqual(status, 200)
        self.assertIn(b"id=\"wine-form\"", body)

    def test_scan_without_key_returns_a_manual_fallback_error(self):
        image = base64.b64encode(b"\x89PNG\r\n\x1a\nimage-data").decode("ascii")
        body = json.dumps({"image": f"data:image/png;base64,{image}"})
        status, _, response_body = self.request("POST", "/api/scan", body, {"Content-Type": "application/json"})
        self.assertEqual(status, 503)
        self.assertEqual(json.loads(response_body)["error"]["code"], "OCR_NOT_CONFIGURED")

    def test_scan_rejects_invalid_json(self):
        status, _, body = self.request("POST", "/api/scan", "{invalid", {"Content-Type": "application/json"})
        self.assertEqual(status, 400)
        self.assertEqual(json.loads(body)["error"]["code"], "JSON_INVALID")


if __name__ == "__main__":
    unittest.main()
