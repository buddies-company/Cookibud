"""Use case for exporting fridge inventory and recipes to Google Sheets."""

from dataclasses import dataclass

from adapters.ports.google_sheets_service import GoogleSheetsService
from adapters.ports.fridge_repository import FridgeRepository
from adapters.ports.recipe_repository import RecipeRepository
from use_cases.exceptions import AccessDeniedError


@dataclass
class ExportFridgeAndRecipesToSheetsUseCase:
    """Use case to export fridge inventory and recipes to Google Sheets."""

    fridge_repository: FridgeRepository
    recipe_repository: RecipeRepository
    sheets_service: GoogleSheetsService

    def __call__(self, user_id: str) -> dict:
        """Export fridge and recipes for user to Google Sheets and return spreadsheet info."""
        try:
            # Fetch user's fridge
            fridges = self.fridge_repository.read(user_id=user_id)
            if not fridges:
                raise AccessDeniedError("Fridge not found for user")
            fridge = fridges[0]

            # Fetch all recipes (public recipes visible to all)
            recipes = self.recipe_repository.read()

            # Prepare fridge data for sheet
            fridge_rows = [
                ["Name", "Expiration Date", "Open Date", "Added Date", "Used"]
            ]
            for item in fridge.items or []:
                fridge_rows.append(
                    [
                        item.name,
                        item.expiration_date.isoformat()
                        if item.expiration_date
                        else "",
                        item.open_date.isoformat() if item.open_date else "",
                        item.added_date.isoformat() if item.added_date else "",
                        str(item.used),
                    ]
                )

            # Prepare recipe data for sheet
            recipe_rows = [
                ["Title", "Description", "Prep Time", "Cook Time", "Ingredients"]
            ]
            for recipe in recipes:
                ingredients_str = "; ".join(
                    f"{ing.name} ({ing.quantity} {ing.unit})"
                    if ing.quantity and ing.unit
                    else f"{ing.name} ({ing.quantity})"
                    if ing.quantity
                    else ing.name
                    for ing in (recipe.ingredients or [])
                )
                recipe_rows.append(
                    [
                        recipe.title,
                        recipe.description or "",
                        str(recipe.prep_time) if recipe.prep_time else "",
                        str(recipe.cook_time) if recipe.cook_time else "",
                        ingredients_str,
                    ]
                )

            # Create spreadsheet
            title = f"Cookibud Export - {user_id}"
            spreadsheet = self.sheets_service.create_spreadsheet(title)
            spreadsheet_id = spreadsheet.get("spreadsheetId")
            if not spreadsheet_id:
                raise RuntimeError("Failed to retrieve spreadsheet ID after creation.")

            # Write data to sheets
            values = [
                {"range": "Fridge!A1", "values": fridge_rows},
                {"range": "Recipes!A1", "values": recipe_rows},
            ]
            self.sheets_service.write_sheet_values(spreadsheet_id, values)

            # Return spreadsheet link and metadata
            return {
                "spreadsheet_id": spreadsheet_id,
                "spreadsheet_url": f"https://docs.google.com/spreadsheets/d/{spreadsheet_id}",
                "fridge_item_count": len(fridge.items or []),
                "recipe_count": len(recipes),
            }
        except AccessDeniedError:
            raise
        except Exception as exc:
            raise RuntimeError(
                f"Failed to export data to Google Sheets: {exc}"
            ) from exc
