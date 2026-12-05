import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";

export function isOnline() {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}

export function useOnline() {
  const [online, setOnline] = useState(isOnline());
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    const update = () => setOnline(isOnline());
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

export async function saveChange(write: Promise<unknown>): Promise<void> {
  if (isOnline()) {
    await write;
    return;
  }
  write.catch((err) => console.warn("A change made offline couldn't be synced:", err));
}

const CACHE_PREFIX = "mealdb:";

export async function cachedJson(url: string): Promise<any> {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`TheMealDB returned ${response.status}`);
    const data = await response.json();
    AsyncStorage.setItem(CACHE_PREFIX + url, JSON.stringify(data)).catch(() => {});
    return data;
  } catch (err) {
    const saved = await AsyncStorage.getItem(CACHE_PREFIX + url).catch(() => null);
    if (saved) return JSON.parse(saved);
    throw err;
  }
}
