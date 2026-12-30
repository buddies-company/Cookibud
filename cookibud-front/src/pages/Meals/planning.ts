import { useCallback, useEffect, useState } from 'react';
import { callApi } from '../../services/api';
import type { Meal, MealRecipe, MealType } from '../../utils/constants/types';

export type MealPlanDraft = {
  id: string;
  date: string;
  entry: MealRecipe;
};

const STORAGE_PREFIX = 'cookibud:meal-plan-drafts:';
const CHANGE_EVENT = 'cookibud:meal-plan-drafts-change';

function storageKey(userId?: string) {
  return `${STORAGE_PREFIX}${userId ?? 'anonymous'}`;
}

function readDrafts(userId?: string): MealPlanDraft[] {
  const stored = sessionStorage.getItem(storageKey(userId));
  if (!stored) return [];

  try {
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((draft): draft is MealPlanDraft =>
      typeof draft?.id === 'string' &&
      typeof draft?.date === 'string' &&
      typeof draft?.entry?.title === 'string' &&
      typeof draft?.entry?.servings === 'number'
    );
  } catch (error) {
    console.error('Could not read meal plan drafts', error);
    return [];
  }
}

function writeDrafts(userId: string | undefined, drafts: MealPlanDraft[]) {
  const key = storageKey(userId);
  sessionStorage.setItem(key, JSON.stringify(drafts));
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: key }));
}

export function useMealPlanDrafts(userId?: string) {
  const [drafts, setDrafts] = useState<MealPlanDraft[]>(() => readDrafts(userId));
  const key = storageKey(userId);

  useEffect(() => {
    setDrafts(readDrafts(userId));
    const syncDrafts = (event: Event) => {
      if ((event as CustomEvent<string>).detail === key) setDrafts(readDrafts(userId));
    };
    window.addEventListener(CHANGE_EVENT, syncDrafts);
    return () => window.removeEventListener(CHANGE_EVENT, syncDrafts);
  }, [key, userId]);

  const addDraft = useCallback((date: string, entry: MealRecipe) => {
    const updated = [...readDrafts(userId), {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      date,
      entry
    }];
    writeDrafts(userId, updated);
  }, [userId]);

  const removeDraft = useCallback((id: string) => {
    writeDrafts(userId, readDrafts(userId).filter(draft => draft.id !== id));
  }, [userId]);

  const removeDraftsForDate = useCallback((date: string) => {
    writeDrafts(userId, readDrafts(userId).filter(draft => draft.date !== date));
  }, [userId]);

  return { drafts, addDraft, removeDraft, removeDraftsForDate };
}

export async function saveMealPlanDate(date: string, drafts: MealPlanDraft[], userId?: string) {
  const dateDrafts = drafts.filter(draft => draft.date === date);
  if (dateDrafts.length === 0) return;

  const mealsResponse = await callApi<Meal[]>('/meals');
  const existingMeal = (mealsResponse.data || []).find(meal => meal.date === date);
  const items = [...(existingMeal?.items ?? []), ...dateDrafts.map(draft => draft.entry)];
  const payload = { date, items };

  if (existingMeal?.id) {
    await callApi(`/meals/${existingMeal.id}`, 'PUT', undefined, payload);
  } else {
    await callApi('/meals', 'POST', undefined, payload);
  }

  writeDrafts(userId, readDrafts(userId).filter(draft => draft.date !== date));
}

export function isMealType(value: string): value is MealType {
  return value === 'breakfast' || value === 'lunch' || value === 'dinner' || value === 'snack';
}
