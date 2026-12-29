import React from 'react';
import type { Control, FieldValues } from 'react-hook-form';
import { useFormContext } from 'react-hook-form';

import { Logo } from './logo';
import { Panel } from './panel';
import { styles as css } from './styles';

export type Placement =
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right';

export type DevToolProps<T extends FieldValues = FieldValues> = {
  id?: string;
  control?: Control<T>;
  placement?: Placement;
  styles?: {
    button?: React.CSSProperties;
    panel?: React.CSSProperties;
  };
};

const STORAGE_KEY = '__REACT_HOOK_FORM_DEVTOOLS__';

type Position = { x: number; y: number };

type Settings = { open: boolean; expanded: boolean; position?: Position };

const clamp = (value: number, max: number) => Math.max(0, Math.min(value, max));

function useSettings(key: string) {
  const [settings, setSettings] = React.useState<Settings>({
    open: false,
    expanded: true,
  });

  React.useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || '{}');
      setSettings((current) => ({ ...current, ...saved }));
    } catch {}
  }, [key]);

  const update = (patch: Partial<Settings>) =>
    setSettings((current) => {
      const next = { ...current, ...patch };
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {}
      return next;
    });

  return [settings, update] as const;
}

function DevToolUI({
  id,
  control,
  placement = 'top-right',
  styles,
}: DevToolProps & { control: Control }) {
  const [{ open, expanded, ...settings }, update] = useSettings(
    id ? `${STORAGE_KEY}:${id}` : STORAGE_KEY,
  );
  const [drag, setDrag] = React.useState<Position | null>(null);
  const dragRef = React.useRef<
    (Position & { dx: number; dy: number; moved: boolean }) | null
  >(null);
  const position = drag || settings.position;
  const showRef = React.useRef<HTMLButtonElement>(null);
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const focusToggleRef = React.useRef(false);

  React.useEffect(() => {
    if (focusToggleRef.current) {
      focusToggleRef.current = false;
      (open ? closeRef : showRef).current?.focus();
    }
  }, [open]);

  const toggle = (nextOpen: boolean) => {
    focusToggleRef.current = true;
    update({ open: nextOpen });
  };

  return (
    <div
      className="rhf-dt"
      data-placement={
        position
          ? position.x < window.innerWidth / 2
            ? 'top-left'
            : 'top-right'
          : placement
      }
    >
      <style>{css}</style>
      {!open && (
        <button
          ref={showRef}
          type="button"
          className="rhf-dt-toggle"
          aria-label="Show dev panel"
          title="Show dev panel"
          style={{
            ...(position && {
              top: `clamp(0px, ${position.y}px, 100% - 40px)`,
              left: `clamp(0px, ${position.x}px, 100% - 40px)`,
              right: 'auto',
              bottom: 'auto',
            }),
            ...styles?.button,
          }}
          onPointerDown={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            dragRef.current = {
              x: event.clientX,
              y: event.clientY,
              dx: event.clientX - rect.left,
              dy: event.clientY - rect.top,
              moved: false,
            };
            event.currentTarget.setPointerCapture?.(event.pointerId);
          }}
          onPointerMove={(event) => {
            const start = dragRef.current;

            // opening the context menu ends the press without a click event
            if (
              !start ||
              event.buttons === 0 ||
              (!start.moved &&
                Math.hypot(event.clientX - start.x, event.clientY - start.y) <
                  4)
            ) {
              return;
            }

            start.moved = true;
            setDrag({
              x: clamp(event.clientX - start.dx, window.innerWidth - 40),
              y: clamp(event.clientY - start.dy, window.innerHeight - 40),
            });
          }}
          onPointerUp={() => {
            if (drag) {
              update({ position: drag });
              setDrag(null);
            }
          }}
          onPointerCancel={() => {
            dragRef.current = null;
            setDrag(null);
          }}
          onClick={() => {
            const moved = dragRef.current?.moved;
            dragRef.current = null;

            if (!moved) {
              toggle(true);
            }
          }}
        >
          <Logo />
        </button>
      )}
      <Panel
        control={control}
        open={open}
        expanded={expanded}
        style={styles?.panel}
        closeRef={closeRef}
        onClose={() => toggle(false)}
        onExpand={() => update({ expanded: !expanded })}
      />
    </div>
  );
}

export const DevTool = <T extends FieldValues>({
  control,
  ...props
}: DevToolProps<T> = {}) => {
  const methods = useFormContext<T>();
  const formControl = control || methods?.control;

  if (!formControl) {
    throw new Error(
      'DevTool requires a `control` prop or to be rendered inside <FormProvider>.',
    );
  }

  return (
    <DevToolUI
      key={props.id}
      control={formControl as unknown as Control}
      {...props}
    />
  );
};
