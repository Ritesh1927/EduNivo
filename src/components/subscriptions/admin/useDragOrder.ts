"use client";

import { useState, type DragEvent } from "react";

/**
 * Drag-and-drop ordering for a short list (categories, features in a
 * category, packages). Mouse users drag the row; keyboard and touch users
 * use move(id, -1 | 1) from up/down buttons, since HTML5 drag doesn't work
 * on phones. `onCommit` gets every id in the new order once the drop lands.
 *
 * The local order is tied to the `items` array it was made from, so a
 * reload from the server replaces it without an effect.
 */
export function useDragOrder<T>(items: T[], idOf: (item: T) => string, onCommit: (ids: string[]) => void | Promise<void>) {
  const [local, setLocal] = useState<{ base: T[]; ids: string[] } | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const ids = local && local.base === items ? local.ids : items.map(idOf);
  const byId = new Map(items.map((i) => [idOf(i), i]));
  const ordered = ids.map((id) => byId.get(id)).filter((x): x is T => x !== undefined);

  const reorder = (from: string, to: string) => {
    if (from === to) return ids;
    const next = ids.filter((id) => id !== from);
    const at = next.indexOf(to);
    next.splice(ids.indexOf(from) < ids.indexOf(to) ? at + 1 : at, 0, from);
    setLocal({ base: items, ids: next });
    return next;
  };

  const commit = (next: string[]) => {
    if (next.join() !== items.map(idOf).join()) void onCommit(next);
  };

  return {
    ordered,
    dragId,
    /** Spread onto each row. */
    rowProps: (id: string) => ({
      draggable: true,
      "data-dragging": dragId === id || undefined,
      onDragStart: (e: DragEvent) => {
        setDragId(id);
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", id);
      },
      onDragOver: (e: DragEvent) => {
        if (!dragId) return;
        e.preventDefault();
        if (dragId !== id) reorder(dragId, id);
      },
      onDrop: (e: DragEvent) => {
        e.preventDefault();
        setDragId(null);
        commit(ids);
      },
      onDragEnd: () => setDragId(null),
    }),
    /** Move one step up (-1) or down (1) and save. */
    move: (id: string, delta: -1 | 1) => {
      const i = ids.indexOf(id);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= ids.length) return;
      commit(reorder(id, ids[j]));
    },
    isFirst: (id: string) => ids[0] === id,
    isLast: (id: string) => ids[ids.length - 1] === id,
  };
}
