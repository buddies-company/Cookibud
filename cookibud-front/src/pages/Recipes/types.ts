
export interface IIngredient { quantity: number, name: string, id:string, unit?: string }

export interface IReview { id?: string; user_id?: string; username?: string; rating: number; comment?: string; created_at?: string }

export interface IRecipe {
  id?: string;
  title?: string;
  description?: string;
  ingredients?: IIngredient[];
  image_url?: string;
  card_color?: string;
  author_id?: string;
  tags?: string[];
  reviews?: IReview[];
  freezing_instructions ?:string;
  unfreezing_instructions?:string;
}