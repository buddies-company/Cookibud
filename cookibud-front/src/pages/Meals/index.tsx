import { useEffect, useState, useMemo, useRef } from "react";
import { Heading, Button, Calendar } from "@soilhat/react-components";
import { callApi } from "../../services/api";
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { Meal, MealRecipe, MealType } from '../../utils/constants/types';
import type { IRecipe } from '../Recipes/types';
import { useAuth } from '../../routing/useAuth';
import PlanDraftTray from './PlanDraftTray';
import { isMealType, useMealPlanDrafts } from './planning';

function pad(n: number) { return n < 10 ? `0${n}` : `${n}` }
function toISODate(d: Date) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }

export default function MealsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const recipeId = searchParams.get('recipeId');
  const planDate = searchParams.get('planDate');
  const planMealType = searchParams.get('mealType') ?? '';
  const { user } = useAuth();
  const { drafts, addDraft, removeDraft } = useMealPlanDrafts(user?.id);
  const today = new Date();

  const [year, setYear] = useState(() => planDate ? Number(planDate.slice(0, 4)) : today.getFullYear());
  const [month, setMonth] = useState(() => planDate ? Number(planDate.slice(5, 7)) - 1 : today.getMonth());
  const [meals, setMeals] = useState<Meal[]>([]);

  const [selectedDate, setSelectedDate] = useState<string | null>(planDate);
  const [recipeToPlan, setRecipeToPlan] = useState<MealRecipe | null>(null);
  const [selectedMealType, setSelectedMealType] = useState<MealType | ''>(
    isMealType(planMealType) ? planMealType : ''
  );
  const [servings, setServings] = useState(1);
  const [addedToDraft, setAddedToDraft] = useState(false);
  const [recipeLoading, setRecipeLoading] = useState(false);
  const [recipeError, setRecipeError] = useState<string | null>(null);
  const planningPanelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    loadMeals();
  }, []);

  useEffect(() => {
    if (planDate && /^\d{4}-\d{2}-\d{2}$/.test(planDate)) {
      setSelectedDate(planDate);
      setYear(Number(planDate.slice(0, 4)));
      setMonth(Number(planDate.slice(5, 7)) - 1);
    }
    setSelectedMealType(isMealType(planMealType) ? planMealType : '');
  }, [planDate, planMealType]);

  useEffect(() => {
    setAddedToDraft(false);
    if (!recipeId) {
      setRecipeToPlan(null);
      setRecipeError(null);
      return;
    }

    let active = true;
    setRecipeLoading(true);
    setRecipeError(null);
    callApi<IRecipe>(`/recipes/${recipeId}`)
      .then(res => {
        if (active) {
          setRecipeToPlan({
            recipe_id: recipeId,
            title: res.data.title || 'Untitled recipe',
            servings: 1
          });
        }
      })
      .catch(err => {
        console.error('Failed to load recipe for planning', err);
        if (active) setRecipeError('Could not load this recipe. Open it again from the recipe page and retry.');
      })
      .finally(() => {
        if (active) setRecipeLoading(false);
      });

    return () => { active = false; };
  }, [recipeId]);

  const loadMeals = async () => {
    try {
      const res = await callApi<Meal[]>("/meals");
      setMeals(res.data || []);
    } catch (err) {
      console.error("Failed to load meals", err);
    }
  };

  const handleEventDrop = async (eventKey: string, targetDate: Date) => {
    const targetIso = toISODate(targetDate);

    // 1. Parse the key (format: "mealId-index")
    const [mealId, itemIdxStr] = eventKey.split('-');
    const itemIdx = parseInt(itemIdxStr, 10);

    // 2. Find the source meal and the specific item
    const sourceMeal = meals.find(m => m.id === mealId);
    if (!sourceMeal || !sourceMeal.items?.[itemIdx]) return;

    const itemToMove = sourceMeal.items[itemIdx];

    // Don't do anything if dropped on the same day
    if (sourceMeal.date === targetIso) return;

    try {
      // 3. Prepare the updated source meal (item removed)
      const updatedSourceItems = sourceMeal.items.filter((_, i) => i !== itemIdx);

      // 4. Find or create the target meal
      const targetMeal = meals.find(m => m.date === targetIso);
      const updatedTargetItems = targetMeal
        ? [...(targetMeal.items || []), itemToMove]
        : [itemToMove];

      // 5. Optimistic UI Update
      setMeals(prev => {
        let next = prev.map(m => {
          if (m.id === mealId) return { ...m, items: updatedSourceItems };
          if (targetMeal && m.id === targetMeal.id) return { ...m, items: updatedTargetItems };
          return m;
        });

        // If the target date didn't have a meal entry yet, add a temporary one
        if (!targetMeal) {
          next.push({ id: 'temp-id', date: targetIso, items: updatedTargetItems });
        }
        return next;
      });

      // 6. Persistence: API Calls
      // Remove from old date
      await callApi(`/meals/${mealId}`, "PUT", undefined, {
        ...sourceMeal,
        items: updatedSourceItems
      });

      if (targetMeal) {
        await callApi(`/meals/${targetMeal.id}`, "PUT", undefined, {
          ...targetMeal,
          items: updatedTargetItems
        });
      } else {
        await callApi("/meals", "POST", undefined, {
          date: targetIso,
          items: [itemToMove]
        });
      }

      loadMeals();

    } catch (err) {
      console.error("Failed to move item", err);
      loadMeals(); // Rollback
    }
  };

  // Transform meals into unique calendar events.
  const calendarEvents = useMemo(() => {
    return meals.reduce<Record<string, any[]>>((acc, meal) => {
      acc[meal.date] = (meal.items || []).map((item, idx) => ({
        id: `${meal.id}-${idx}`,
        title: item.meal_type ? item.meal_type.toUpperCase() : (item.title || "Meal"),
        ...item
      }));
      return acc;
    }, {});
  }, [meals]);

  const openPlanModal = (d: Date) => {
    const date = toISODate(d);
    if (recipeId) {
      setSelectedDate(date);
      setAddedToDraft(false);
      setRecipeError(null);
      planningPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    navigate(`/recipes?planDate=${encodeURIComponent(date)}`);
  };

  return (
    <div className={`space-y-6 ${drafts.length ? 'pb-[70dvh]' : ''}`}>
      <Heading title="Meals Calendar">
        <Button onClick={() => navigate("/groceries")} color_name="primary">
          Grocery List
        </Button>
      </Heading>

      {recipeId && (
        <section ref={planningPanelRef} className="scroll-mt-4 rounded-2xl border border-primary/30 bg-primary/5 p-4" aria-label="Choose a date for recipe">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-primary">Choose a date</p>
              <h2 className="mt-1 truncate text-lg font-bold">
                {recipeLoading ? 'Loading recipe…' : recipeToPlan?.title ?? 'Recipe planning'}
              </h2>
              <p className="text-sm text-text-secondary">
                {selectedDate
                  ? `Selected: ${selectedDate}`
                  : 'Select “Plan” on a calendar day to choose when to make this recipe.'}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 md:w-auto">
              <label className="text-xs font-semibold">
                Meal type
                <select
                  value={selectedMealType}
                  onChange={event => setSelectedMealType(event.target.value as MealType | '')}
                  className="mt-1 block h-[42px] w-full rounded-xl border border-border bg-white px-3 text-sm dark:border-border-dark dark:bg-gray-900"
                >
                  <option value="">Choose a slot</option>
                  {['breakfast', 'lunch', 'dinner', 'snack'].map(type => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold">
                Servings
                <input
                  type="number"
                  min={1}
                  value={servings}
                  onChange={event => setServings(Number(event.target.value))}
                  className="mt-1 block h-[42px] w-full rounded-xl border border-border bg-white px-3 text-sm dark:border-border-dark dark:bg-gray-900"
                />
              </label>
            </div>
            <Button
              type="button"
              color_name="primary"
              disabled={!recipeToPlan || !selectedDate || !isMealType(selectedMealType) || servings < 1 || recipeLoading || addedToDraft}
              onClick={() => {
                if (!recipeToPlan || !selectedDate || !isMealType(selectedMealType) || servings < 1) return;
                addDraft(selectedDate, { ...recipeToPlan, servings, meal_type: selectedMealType });
                setAddedToDraft(true);
              }}
            >
              {addedToDraft ? 'Added to draft' : 'Add to draft'}
            </Button>
          </div>
          <div className="mt-3 flex justify-end">
            <Button
              type="button"
              variant="border"
              onClick={() => navigate(`/recipes?planDate=${encodeURIComponent(selectedDate ?? toISODate(today))}${isMealType(selectedMealType) ? `&mealType=${selectedMealType}` : ''}`)}
            >
              Find another recipe
            </Button>
          </div>
          {recipeError && <p role="alert" className="mt-3 text-sm text-danger">{recipeError}</p>}
        </section>
      )}

      <Calendar
        year={year}
        month={month}
        eventsByDate={calendarEvents}
        onPrev={() => month === 0 ? (setMonth(11), setYear(y => y - 1)) : setMonth(m => m - 1)}
        onNext={() => month === 11 ? (setMonth(0), setYear(y => y + 1)) : setMonth(m => m + 1)}
        onAction={openPlanModal}
        onEventClick={(compositeId) => {
          const [realMealId] = compositeId.split('-');
          navigate(`/meals/${realMealId}`);
        }}
        onEventDrop={handleEventDrop}
        actionLabel="Plan"
      />

      <PlanDraftTray
        drafts={drafts}
        userId={user?.id}
        onRemove={removeDraft}
        onSaved={() => { void loadMeals(); }}
      />
    </div>
  );
}