import { type ReactNode, useId, useState } from 'react';
import { Button, Card } from '@soilhat/react-components';

export type BottomDrawerProps = {
    /** Primary heading displayed in the drawer header. */
    title: ReactNode;
    /** Optional secondary line below the title (e.g. item count or status). */
    subtitle?: ReactNode;
    /** Optional extra action buttons rendered next to the collapse toggle. */
    headerActions?: ReactNode;
    /** Main scrollable body content. */
    children: ReactNode;
    /** Optional fixed footer (e.g. error alerts or primary submit actions). */
    footer?: ReactNode;
    /** Whether the drawer can be collapsed/expanded. Defaults to true. */
    collapsible?: boolean;
    /** Uncontrolled initial collapsed state. Defaults to false. */
    defaultCollapsed?: boolean;
    /** Controlled collapsed state. */
    collapsed?: boolean;
    /** Callback fired when collapsed state toggles. */
    onCollapsedChange?: (collapsed: boolean) => void;
    /** Custom label for the expand button when collapsed. */
    expandLabel?: string;
    /** Custom label for the collapse button when expanded. */
    collapseLabel?: string;
    /** Additional Tailwind classes applied to the outer Card container. */
    className?: string;
    /** Accessible label fallback when title is not a plain string. */
    'aria-label'?: string;
};

export function BottomDrawer({
    title,
    subtitle,
    headerActions,
    children,
    footer,
    collapsible = true,
    defaultCollapsed = false,
    collapsed: controlledCollapsed,
    onCollapsedChange,
    expandLabel = 'Show',
    collapseLabel = 'Hide',
    className = '',
    'aria-label': ariaLabel,
}: Readonly<BottomDrawerProps>) {
    const [internalCollapsed, setInternalCollapsed] = useState(defaultCollapsed);
    const titleId = useId();
    const contentId = useId();

    const isControlled = controlledCollapsed !== undefined;
    const isCollapsed = isControlled ? controlledCollapsed : internalCollapsed;

    const toggleCollapsed = () => {
        const next = !isCollapsed;
        if (!isControlled) {
            setInternalCollapsed(next);
        }
        onCollapsedChange?.(next);
    };

    return (
        <Card
            role="region"
            aria-label={ariaLabel}
            aria-labelledby={ariaLabel ? undefined : titleId}
            className={[
                'fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 mx-auto flex w-full max-w-2xl flex-col overflow-hidden',
                'rounded-t-2xl rounded-b-none border border-primary/30 bg-surface-panel p-3 shadow-2xl',
                'dark:bg-surface-panel-dark sm:inset-x-4 sm:bottom-4 sm:rounded-2xl sm:p-4',
                isCollapsed ? '' : 'max-h-[calc(100dvh-8rem)] sm:max-h-[60dvh]',
                className,
            ]
                .filter(Boolean)
                .join(' ')}
        >
            <div className={`flex shrink-0 items-center justify-between gap-3 ${isCollapsed ? '' : 'mb-3'}`}>
                <div className="min-w-0">
                    <h2 id={titleId} className="truncate font-bold">
                        {title}
                    </h2>
                    {subtitle && <p className="text-xs text-text-secondary">{subtitle}</p>}
                </div>

                {(headerActions || collapsible) && (
                    <div className="flex shrink-0 items-center gap-2">
                        {headerActions}
                        {collapsible && (
                            <Button
                                type="button"
                                size="small"
                                variant="ghost"
                                aria-expanded={!isCollapsed}
                                aria-controls={contentId}
                                onClick={toggleCollapsed}
                            >
                                {isCollapsed ? expandLabel : collapseLabel}
                            </Button>
                        )}
                    </div>
                )}
            </div>

            {!isCollapsed && (
                <>
                    <div id={contentId} className="min-h-0 space-y-3 overflow-y-auto overscroll-contain">
                        {children}
                    </div>
                    {footer && <div className="mt-3 shrink-0">{footer}</div>}
                </>
            )}
        </Card>
    );
}
