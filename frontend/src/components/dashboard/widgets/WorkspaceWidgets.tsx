import { useState, type ReactNode } from "react";
import { motion, AnimatePresence, LayoutGroup } from "framer-motion";
import { WorldClocks } from "./WorldClocks";
import { MiniCalendar } from "./MiniCalendar";
import { QuickTasks } from "./QuickTasks";
import { QuickNotes } from "./QuickNotes";

export type WidgetId = "clocks" | "calendar" | "tasks" | "notes";

type Props = {
  expandedId: WidgetId | null;
  onExpandedChange: (id: WidgetId | null) => void;
};

export function WorkspaceWidgets({ expandedId, onExpandedChange }: Props) {
  const toggle = (id: WidgetId) => onExpandedChange(expandedId === id ? null : id);

  const widgets: Record<WidgetId, ReactNode> = {
    clocks: <WorldClocks expanded={expandedId === "clocks"} onExpandToggle={() => toggle("clocks")} />,
    calendar: <MiniCalendar expanded={expandedId === "calendar"} onExpandToggle={() => toggle("calendar")} />,
    tasks: <QuickTasks expanded={expandedId === "tasks"} onExpandToggle={() => toggle("tasks")} />,
    notes: <QuickNotes expanded={expandedId === "notes"} onExpandToggle={() => toggle("notes")} />,
  };

  return (
    <LayoutGroup id="workspace-widgets">
      <div className="h-full">
        <AnimatePresence mode="wait">
          {expandedId ? (
            <motion.div
              key={`expanded-${expandedId}`}
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="h-full"
            >
              {widgets[expandedId]}
            </motion.div>
          ) : (
            <motion.div
              key="grid"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="h-full grid grid-cols-2 grid-rows-2 gap-2"
            >
              {(Object.keys(widgets) as WidgetId[]).map((id, i) => (
                <motion.div
                  key={id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: i * 0.05, ease: [0.16, 1, 0.3, 1] }}
                  className="min-h-0"
                >
                  {widgets[id]}
                </motion.div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </LayoutGroup>
  );
}
