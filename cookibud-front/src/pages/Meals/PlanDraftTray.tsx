import { useState } from 'react';
import { Button } from '@soilhat/react-components';
import type { MealPlanDraft } from './planning';
import { saveMealPlanDate } from './planning';
import { BottomDrawer } from '../../components/BottomDrawer';

type Props = {
  drafts: MealPlanDraft[];
  userId?: string;
  onRemove: (id: string) => void;
  onSaved?: () => void;
};

function formatDate(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(year, month - 1, day));
}

export default function PlanDraftTray({
  drafts,
  userId,
  onRemove,
  onSaved,
}: Readonly<Props>) {
  const [savingDate, setSavingDate] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (drafts.length === 0) return null;

  const groups = [...new Set(drafts.map((draft) => draft.date))].sort();

  const saveDate = async (date: string) => {
    setSavingDate(date);
    setError(null);
    try {
      await saveMealPlanDate(date, drafts, userId);
      onSaved?.();
    } catch (err) {
      console.error('Failed to save meal plan drafts', err);
      setError(
        `Could not save ${formatDate(date)}. Your selections are still here; please try again.`
      );
    } finally {
      setSavingDate(null);
    }
  };

  return (
    <BottomDrawer
      title="Meal plan draft"
      subtitle={`${drafts.length} ${drafts.length === 1 ? 'recipe' : 'recipes'} staged · save when ready`}
      expandLabel="Show plan"
      collapseLabel="Hide"
      footer={
        error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : undefined
      }
    >
      {groups.map((date) => {
        const dateDrafts = drafts.filter((draft) => draft.date === date);
        return (
          <section
            key={date}
            className="rounded-xl border border-border p-3 dark:border-border-dark"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold">{formatDate(date)}</h3>
              <Button
                type="button"
                size="small"
                onClick={() => void saveDate(date)}
                disabled={savingDate !== null}
              >
                {savingDate === date ? 'Saving…' : 'Save day'}
              </Button>
            </div>
            <ul className="space-y-1">
              {dateDrafts.map((draft) => (
                <li
                  key={draft.id}
                  className="flex items-center justify-between gap-2 text-sm"
                >
                  <span className="min-w-0 truncate">
                    <span className="mr-2 font-bold uppercase text-primary">
                      {draft.entry.meal_type}
                    </span>
                    {draft.entry.title}
                    <span className="ml-1 text-text-secondary">
                      · {draft.entry.servings} servings
                    </span>
                  </span>
                  <Button
                    type="button"
                    size="small"
                    variant="ghost"
                    color_name="danger"
                    onClick={() => onRemove(draft.id)}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </BottomDrawer>
  );
}