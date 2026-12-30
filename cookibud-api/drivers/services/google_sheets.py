"""Google Sheets adapter implementation using the Google Sheets REST API."""

import json
import time
import urllib.error
import urllib.parse
import urllib.request

import jwt

from adapters.ports.google_sheets_service import GoogleSheetsService
from drivers.config import settings


class GoogleSheetsServiceAdapter(GoogleSheetsService):
    """Adapter for Google Sheets using a service account JSON."""

    def __init__(self) -> None:
        self._service_account_info = self._load_service_account_info()

    def _load_service_account_info(self) -> dict:
        service_account_file = settings.google_service_account_file
        if service_account_file:
            with open(service_account_file, "r", encoding="utf-8") as handle:
                return json.load(handle)

        raw_json = settings.google_service_account_json
        if not raw_json:
            raise ValueError(
                "GOOGLE_SERVICE_ACCOUNT_JSON or GOOGLE_SERVICE_ACCOUNT_FILE must be configured."
            )
        try:
            return json.loads(raw_json)
        except json.JSONDecodeError as exc:
            raise ValueError("GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON.") from exc

    def _get_access_token(self) -> str:
        now = int(time.time())
        payload = {
            "iss": self._service_account_info["client_email"],
            "scope": "https://www.googleapis.com/auth/spreadsheets",
            "aud": "https://oauth2.googleapis.com/token",
            "exp": now + 3600,
            "iat": now,
        }
        headers = {}
        if self._service_account_info.get("private_key_id"):
            headers["kid"] = self._service_account_info["private_key_id"]

        assertion = jwt.encode(
            payload,
            self._service_account_info["private_key"],
            algorithm="RS256",
            headers=headers,
        )
        body = urllib.parse.urlencode(
            {
                "grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
                "assertion": assertion,
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            "https://oauth2.googleapis.com/token",
            data=body,
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as response:
                token_data = json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            message = exc.read().decode("utf-8")
            raise RuntimeError(f"Google auth failed: {message}") from exc
        except urllib.error.URLError as exc:
            raise RuntimeError(f"Google auth failed: {exc.reason}") from exc

        access_token = token_data.get("access_token")
        if not access_token:
            raise RuntimeError("Google auth response did not include an access token.")
        return access_token

    def create_spreadsheet(self, title: str) -> dict:
        access_token = self._get_access_token()
        request_headers = {
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json",
        }
        request_body = {
            "properties": {"title": title},
            "sheets": [
                {"properties": {"title": "Fridge"}},
                {"properties": {"title": "Recipes"}},
            ],
        }
        req = urllib.request.Request(
            "https://sheets.googleapis.com/v4/spreadsheets",
            data=json.dumps(request_body).encode("utf-8"),
            headers=request_headers,
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as response:
                return json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            message = exc.read().decode("utf-8")
            raise RuntimeError(f"Google Sheets creation failed: {message}") from exc
        except urllib.error.URLError as exc:
            raise RuntimeError(f"Google Sheets creation failed: {exc.reason}") from exc

    def write_sheet_values(self, spreadsheet_id: str, values: list[dict]) -> None:
        access_token = self._get_access_token()
        request_headers = {
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json",
        }
        request_body = {
            "valueInputOption": "USER_ENTERED",
            "data": values,
        }
        req = urllib.request.Request(
            f"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}/values:batchUpdate",
            data=json.dumps(request_body).encode("utf-8"),
            headers=request_headers,
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as response:
                json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            message = exc.read().decode("utf-8")
            raise RuntimeError(f"Google Sheets update failed: {message}") from exc
        except urllib.error.URLError as exc:
            raise RuntimeError(f"Google Sheets update failed: {exc.reason}") from exc

    def export_fridge_and_recipes(self, fridge_items: list, recipes: list) -> str:
        spreadsheet = self.create_spreadsheet("Cookibud Export")
        spreadsheet_id = spreadsheet.get("spreadsheetId")
        if not spreadsheet_id:
            raise RuntimeError("Failed to retrieve spreadsheet ID after creation.")

        fridge_values = [
            {"range": "Fridge!A1", "values": [["Name", "Quantity", "Expiration Date"]]},
        ] + [
            {
                "range": f"Fridge!A{idx + 2}",
                "values": [[item["name"], item["quantity"], item["expiration_date"]]],
            }
            for idx, item in enumerate(fridge_items)
        ]

        recipe_values = [
            {
                "range": "Recipes!A1",
                "values": [["Name", "Ingredients", "Instructions"]],
            },
        ] + [
            {
                "range": f"Recipes!A{idx + 2}",
                "values": [
                    [
                        recipe["name"],
                        ", ".join(recipe["ingredients"]),
                        recipe["instructions"],
                    ]
                ],
            }
            for idx, recipe in enumerate(recipes)
        ]

        self.write_sheet_values(spreadsheet_id, fridge_values + recipe_values)
        return f"https://docs.google.com/spreadsheets/d/{spreadsheet_id}"
