import { useEffect, useState } from "react";

export function useLocalStorageState<T>(key: string, initial: T): [T, (v: T | ((prev: T) => T)) => void] {
  const [state, setState] = useState<T>(() => {
    if (typeof window === "undefined") return initial;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return initial;
      return JSON.parse(raw) as T;
    } catch {
      return initial;
    }
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(key, JSON.stringify(state));
    } catch {
      /* ignore quota / serialization */
    }
  }, [key, state]);

  return [state, setState];
}

export type Task = {
  id: string;
  text: string;
  done: boolean;
  date?: string; // YYYY-MM-DD
  createdAt: number;
};

const TASKS_KEY = "cb-quick-tasks-v1";
type Listener = (tasks: Task[]) => void;
const listeners = new Set<Listener>();

function readTasks(): Task[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TASKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeTasks(tasks: Task[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l(tasks));
}

export function useTasks(): [Task[], (updater: (prev: Task[]) => Task[]) => void] {
  const [tasks, setTasks] = useState<Task[]>(() => readTasks());

  useEffect(() => {
    const listener: Listener = (next) => setTasks(next);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const update = (updater: (prev: Task[]) => Task[]) => {
    const next = updater(readTasks());
    writeTasks(next);
  };

  return [tasks, update];
}
