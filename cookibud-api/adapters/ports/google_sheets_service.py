"""Service interface for Google Sheets integration."""

from abc import ABC, abstractmethod


class GoogleSheetsService(ABC):
    """Contract for writing data to Google Sheets."""

    @abstractmethod
    def create_spreadsheet(self, title: str) -> dict:
        """Create a new spreadsheet and return its metadata."""
        raise NotImplementedError

    @abstractmethod
    def write_sheet_values(self, spreadsheet_id: str, values: list[dict]) -> None:
        """Write multiple value ranges to an existing spreadsheet."""
        raise NotImplementedError

    @abstractmethod
    def export_fridge_and_recipes(self, fridge_items: list, recipes: list) -> str:
        """Export fridge inventory and recipes to a new Google Sheet."""
        raise NotImplementedError
