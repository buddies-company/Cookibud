"""Recipe entity definition module"""

from pydantic import BaseModel


class Ingredient(BaseModel):
    """Ingredient definition"""

    name: str
    quantity: float | None = None  # quantity normalized in base unit (grams/ml/pcs)
    unit: str | None = None  # optional unit, may be 'g', 'ml', or '' for pieces


class Recipe(BaseModel):
    """Recipe definition"""

    id: str | None = None
    title: str
    description: str | None = None
    freezing_instructions: str | None = None
    unfreezing_instructions: str | None = None
    ingredients: list[Ingredient]  # ingredient name to quantity in g mapping
    prep_time: int | None = None  # in minutes
    cook_time: int | None = None  # in minutes
    author_id: str | None = None  # user who created this recipe
    children: list["Recipe"] = []
    tags: list[str] = []
    image_url: str | None = None  # URL to an image of the recipe
    card_color: str | None = None
    # Reviews provided by users (rating 1-5 and optional comment)
    reviews: list["Review"] = []


class Review(BaseModel):
    id: str | None = None
    user_id: str | None = None
    username: str | None = None
    rating: int
    comment: str | None = None
    created_at: str | None = None
