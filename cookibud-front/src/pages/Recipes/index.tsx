import { Heading, StackedList, Card, Button, Input, Select, type Option } from "@soilhat/react-components";
import { useEffect, useState, useCallback, useRef, type MouseEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { callApi, getApiUrl } from "../../services/api";
import type { IRecipe } from "./types";
import { useAuth } from "../../routing/useAuth";
import PlanDraftTray from "../Meals/PlanDraftTray";
import { isMealType, useMealPlanDrafts } from "../Meals/planning";
import { getRecipeCardColors } from "../../utils/recipeCardColor";

export default function Recipes() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const planDate = searchParams.get('planDate');
  const initialMealType = searchParams.get('mealType') ?? '';
  const [selectedMealType, setSelectedMealType] = useState(initialMealType);
  const [servings, setServings] = useState(1);
  const { drafts, addDraft, removeDraft } = useMealPlanDrafts(user?.id);

  const [recipes, setRecipes] = useState<IRecipe[]>([]);
  const [availableTags, setAvailableTags] = useState<string[]>([]);

  const [query, setQuery] = useState<string>('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [page, setPage] = useState<number>(1);
  const pageSize = 12;
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState(false);

  const sortOptions = [
    { value: '', label: 'Default' },
    { value: 'title:asc', label: 'Title (A → Z)' },
    { value: 'title:desc', label: 'Title (Z → A)' },
    { value: 'prep_time:asc', label: 'Prep time ↑' },
    { value: 'prep_time:desc', label: 'Prep time ↓' },
  ];
  const [sortValue, setSortValue] = useState<Option>(sortOptions[0]);
  const validPlanDate = planDate && /^\d{4}-\d{2}-\d{2}$/.test(planDate) ? planDate : null;

  useEffect(() => {
    setSelectedMealType(initialMealType);
  }, [initialMealType]);

  const stageRecipe = (recipe: IRecipe, event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (!validPlanDate || !recipe.title || !isMealType(selectedMealType) || servings < 1) return;
    addDraft(validPlanDate, {
      recipe_id: recipe.id,
      title: recipe.title,
      servings,
      meal_type: selectedMealType
    });
  };

  const recipePlanningContext = new URLSearchParams(searchParams);
  if (validPlanDate) recipePlanningContext.set('planDate', validPlanDate);
  if (isMealType(selectedMealType)) recipePlanningContext.set('mealType', selectedMealType);

  const observer = useRef<IntersectionObserver | null>(null);
  const lastElementRef = useCallback((node: HTMLDivElement) => {
    if (loading) return;
    if (observer.current) observer.current.disconnect();
    observer.current = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && recipes.length < total) {
        setPage(prev => prev + 1);
      }
    });
    if (node) observer.current.observe(node);
  }, [loading, recipes.length, total]);

  // Fetch Tags once
  useEffect(() => {
    callApi<string[]>('/recipes/tags')
      .then((res) => setAvailableTags(res.data || []))
      .catch(() => setAvailableTags([]));
  }, []);

  // Main Data Fetcher
  useEffect(() => {
    const fetchRecipes = async () => {
      setLoading(true);
      const qs = [];
      if (query) qs.push(`search=${encodeURIComponent(query)}`);
      if (selectedTags.length) qs.push(`tags=${encodeURIComponent(selectedTags.join(','))}`);
      qs.push(`page=${page}`);
      qs.push(`page_size=${pageSize}`);

      if (sortValue.value) {
        const [field, dir] = (sortValue.value as string).split(':');
        qs.push(`sort_by=${encodeURIComponent(field)}`);
        qs.push(`sort_dir=${encodeURIComponent(dir)}`);
      }

      const qstr = qs.length ? `?${qs.join('&')}` : '';
      try {
        const r = await callApi<{ items: IRecipe[], total: number }>(`/recipes${qstr}`);
        const data = r.data;

        // If page is 1, we replace (new search). If > 1, we append (infinite scroll).
        setRecipes(prev => page === 1 ? (data.items || []) : [...prev, ...(data.items || [])]);
        setTotal(data.total || 0);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    const t = setTimeout(fetchRecipes, page === 1 ? 300 : 0); // Debounce only on new search
    return () => clearTimeout(t);
  }, [query, selectedTags, page, sortValue]);

  // Reset page when filters change
  const handleFilterChange = () => {
    setPage(1);
    setRecipes([]);
  };

  return (
    <div className={`flex flex-col min-h-screen ${drafts.length ? 'pb-[70dvh]' : ''}`}>
      <Heading title="Recipes">
        <Button onClick={() => navigate("/recipes/new")}>
          New Recipe
        </Button>
      </Heading>

      {validPlanDate && (
        <section className="mt-4 rounded-2xl border border-primary/30 bg-primary/5 p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-primary">Planning for</p>
              <h2 className="mt-1 text-lg font-bold">
                {new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(
                  (() => {
                    const [year, month, day] = validPlanDate.split('-').map(Number);
                    return new Date(year, month - 1, day);
                  })()
                )}
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-3 md:w-auto">
              <label className="text-xs font-semibold">
                Meal type
                <select
                  value={selectedMealType}
                  onChange={event => setSelectedMealType(event.target.value)}
                  className="mt-1 block h-10.5 w-full rounded-xl border border-border bg-white px-3 text-sm dark:border-border-dark dark:bg-gray-900"
                >
                  <option value="">Choose a slot</option>
                  {['breakfast', 'lunch', 'dinner', 'snack'].map(type => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              </label>
              <Input
                label="Servings"
                type="number"
                min={1}
                value={servings}
                onChange={event => setServings(Number(event.target.value))}
              />
            </div>
            <Button type="button" variant="border" onClick={() => navigate('/meals')}>
              Choose another date
            </Button>
          </div>
          {!isMealType(selectedMealType) && (
            <p className="mt-2 text-sm text-text-secondary">Choose a meal slot, then add recipes from the results below.</p>
          )}
        </section>
      )}

      {/* FILTER BAR - STICKY SEARCH */}
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur-md pt-4 pb-2 border-b border-border dark:border-border-dark">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col md:flex-row gap-4 items-center">
            <div className="flex-1 w-full">
              <Input
                placeholder="Search recipes..."
                value={query}
                onChange={(e) => { setQuery(e.target.value); handleFilterChange(); }}
              />
            </div>
            <div className="w-full md:w-64">
              <Select
                placeholder="Sort by"
                value={sortValue.value}
                options={sortOptions}
                onChange={(v) => {
                  setSortValue(sortOptions.find(o => o.value === v) || sortOptions[0]);
                  handleFilterChange();
                }}
              />
            </div>
          </div>

          {/* SCROLLABLE TAG BAR - Design fix for many tags */}
          <div className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar">
            <span className="text-xs font-bold text-text-secondary uppercase whitespace-nowrap">Tags:</span>
            {availableTags.map(t => {
              const isActive = selectedTags.includes(t);
              return (
                <button
                  key={t}
                  onClick={() => {
                    setSelectedTags(prev => isActive ? prev.filter(x => x !== t) : [...prev, t]);
                    handleFilterChange();
                  }}
                  className={`
                    px-4 py-1.5 rounded-full text-xs font-medium transition-all whitespace-nowrap border
                    ${isActive
                      ? 'bg-primary border-primary text-text-on-primary'
                      : 'bg-surface-panel dark:bg-surface-panel-dark border-border text-text-secondary hover:border-primary/50'}
                  `}
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* RESULTS LIST */}
      <div className="mt-8">
        <StackedList
          onEmptyClick={() => navigate("/recipes/new")}
          emptyMessage={loading ? "Searching..." : "No recipes found matching your criteria."}
        >
          {recipes.map((recipe, index) => {
            const cardColors = getRecipeCardColors(recipe.card_color);
            return (
              <Card
                key={`${recipe.id}-${index}`} // Using index for safety during rapid scrolls
                className="group cursor-pointer overflow-hidden flex flex-col h-full hover:shadow-xl transition-all border-border/50"
                style={cardColors}
                onClick={() => navigate(`/recipes/${recipe.id}${recipePlanningContext.size ? `?${recipePlanningContext.toString()}` : ''}`)}
              >
                <div className="aspect-video overflow-hidden bg-surface-base">
                  <img
                    src={recipe.image_url ? getApiUrl(recipe.image_url) : "/assets/placeholder_recipe.png"}
                    alt={recipe.title}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                    loading="lazy"
                  />
                </div>
                <Card.Body className="flex-1">
                  <h3 className="font-bold text-lg mb-1 transition-colors">
                    {recipe.title}
                  </h3>
                </Card.Body>
                {recipe.tags && (
                  <div className="px-4 pb-4 flex flex-wrap gap-1">
                    {recipe.tags.slice(0, 3).map(tag => (
                      <span key={tag} className="text-[10px] px-2 py-0.5 rounded bg-black/10 dark:bg-white/10">
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
                <div className="px-4 pb-4">
                  <Button
                    type="button"
                    size="small"
                    variant="border"
                    onClick={(event) => {
                      event.stopPropagation();
                      if (validPlanDate) {
                        stageRecipe(recipe, event);
                      } else if (recipe.id) {
                        navigate(`/meals?recipeId=${encodeURIComponent(recipe.id)}`);
                      }
                    }}
                    disabled={Boolean(validPlanDate && (!isMealType(selectedMealType) || servings < 1))}
                  >
                    {validPlanDate ? 'Add to this day' : 'Choose a date'}
                  </Button>
                </div>
              </Card>
            );
          })}
        </StackedList>
      </div>

      {/* INFINITE SCROLL TARGET */}
      {recipes.length > 0 && (
        <div ref={lastElementRef} className="py-12 flex justify-center">
          {loading && (
            <div className="flex items-center gap-2 text-primary font-medium">
              <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              Loading more recipes...
            </div>
          )}
          {!loading && recipes.length >= total && total > 0 && (
            <span className="text-text-secondary text-sm italic">You've reached the end of the pantry.</span>
          )}
        </div>
      )}
      <PlanDraftTray
        drafts={drafts}
        userId={user?.id}
        onRemove={removeDraft}
      />
    </div>
  );
}