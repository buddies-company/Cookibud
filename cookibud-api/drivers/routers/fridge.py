"""Fridge API Router: defines HTTP endpoints for fridge operations"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from adapters.ports.fridge_repository import FridgeRepository
from adapters.ports.google_sheets_service import GoogleSheetsService
from adapters.ports.recipe_repository import RecipeRepository
from drivers.dependencies import (
    get_adapter_repository,
    get_google_sheets_service,
    get_token_header,
)
from entities.fridge import FridgeItem
from entities.user import TokenData
from use_cases.exports import ExportFridgeAndRecipesToSheetsUseCase
from use_cases.exceptions import AccessDeniedError
from use_cases.fridges import (
    AddFridgeItemUseCase,
    UpdateFridgeItemUseCase,
    MarkFridgeItemAsUsedUseCase,
    ReadFridgeItemsSortedByExpirationUseCase,
    ReadUserFridgeUseCase,
    SearchFridgeItemsUseCase,
)

router = APIRouter()


def get_fridge_usecases(token: Annotated[TokenData, Depends(get_token_header)]):
    """Provide fridge-related use cases based on the authenticated user."""
    repo: FridgeRepository = get_adapter_repository("fridge", "mongodb")
    return (
        {
            "read_user_fridge": ReadUserFridgeUseCase(repo),
            "add_item": AddFridgeItemUseCase(repo),
            "update_item": UpdateFridgeItemUseCase(repo),
            "mark_item_as_used": MarkFridgeItemAsUsedUseCase(repo),
            "read_items_sorted_by_expiration": ReadFridgeItemsSortedByExpirationUseCase(
                repo
            ),
            "search_items": SearchFridgeItemsUseCase(repo),
        },
        token.user_id,
    )


@router.post("/export-to-sheets")
def export_fridge_and_recipes_to_sheets(
    token: Annotated[TokenData, Depends(get_token_header)],
    sheets_service: GoogleSheetsService = Depends(get_google_sheets_service),
):
    """Export fridge inventory and all recipes to Google Sheets."""
    fridge_repo: FridgeRepository = get_adapter_repository("fridge", "mongodb")
    recipe_repo: RecipeRepository = get_adapter_repository("recipe", "mongodb")
    use_case = ExportFridgeAndRecipesToSheetsUseCase(
        fridge_repository=fridge_repo,
        recipe_repository=recipe_repo,
        sheets_service=sheets_service,
    )
    try:
        return (
            use_case(token.user_id)
            if token.user_id
            else HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="User ID is missing in token.",
            )
        )
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc


@router.get("")
def read_fridge(usecases_and_user: tuple = Depends(get_fridge_usecases)):
    """Read all items in the user's fridge, sorted by expiration date."""
    usecases, user_id = usecases_and_user
    return usecases["read_user_fridge"](user_id)


@router.get("/sorted")
def read_fridge_sorted_by_expiration(
    usecases_and_user: tuple = Depends(get_fridge_usecases), sort_dir: str = "asc"
):
    """Retrieve the authenticated user's fridge items sorted by expiration date."""
    usecases, user_id = usecases_and_user
    try:
        items = usecases["read_items_sorted_by_expiration"](user_id, sort_dir)
        return {"items": items}
    except AccessDeniedError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)
        ) from exc


@router.get("/search")
def search_fridge_items(
    usecases_and_user: tuple = Depends(get_fridge_usecases), query: str = ""
):
    """Search the authenticated user's fridge items by name."""
    usecases, user_id = usecases_and_user
    try:
        items = usecases["search_items"](user_id, query)
        return {"items": items}
    except AccessDeniedError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)
        ) from exc


@router.post("/items", status_code=201)
def add_fridge_item(
    item: FridgeItem, usecases_and_user: tuple = Depends(get_fridge_usecases)
):
    """Add a new item to the user's fridge."""
    usecases, user_id = usecases_and_user
    return usecases["add_item"](user_id, item)


@router.put("/items/{item_id}")
def update_fridge_item(
    item_id: str,
    item: FridgeItem,
    usecases_and_user: tuple = Depends(get_fridge_usecases),
):
    """Update an existing item in the user's fridge."""
    usecases, user_id = usecases_and_user
    return usecases["update_item"](user_id, item_id, item)


@router.patch("/items/{item_id}/mark-used", status_code=200)
def mark_fridge_item_as_used(
    item_id: str, usecases_and_user: tuple = Depends(get_fridge_usecases)
):
    """Mark an item in the user's fridge as used."""
    usecases, user_id = usecases_and_user
    return usecases["mark_item_as_used"](user_id, item_id)
