import { get, writable } from 'svelte/store';
import { db, deleteProfileData, makeId } from '../db';
import type { Profile } from '../types';

const ACTIVE_PROFILE_KEY = 'jw-tools-active-profile';
const profileColors = ['#1E3A8A', '#2563EB', '#0D9488', '#7C3AED', '#B45309'];

export const profiles = writable<Profile[]>([]);
export const activeProfile = writable<Profile | null>(null);
export const ready = writable(false);
export const dbError = writable<string | null>(null);
export const toast = writable<{ id: number; message: string; type: 'success' | 'error' | 'info' } | null>(null);

let toastTimer: ReturnType<typeof setTimeout> | undefined;
let profileRequest = 0;

export function notify(message: string, type: 'success' | 'error' | 'info' = 'success') {
  clearTimeout(toastTimer);
  toast.set({ id: Date.now(), message, type });
  toastTimer = setTimeout(() => toast.set(null), 3600);
}

export async function initializeApp() {
  try {
    let list = await db.profiles.orderBy('createdAt').toArray();
    if (list.length === 0) {
      const profile: Profile = {
        id: makeId(),
        name: 'Mi espacio',
        color: profileColors[0],
        monthlyGoal: 50,
        createdAt: new Date().toISOString()
      };
      await db.profiles.add(profile);
      list = [profile];
      localStorage.setItem(ACTIVE_PROFILE_KEY, profile.id);
    }

    profiles.set(list);
    const storedId = localStorage.getItem(ACTIVE_PROFILE_KEY);
    activeProfile.set(list.find((profile) => profile.id === storedId) ?? list[0]);
    dbError.set(null);
  } catch (error) {
    dbError.set(error instanceof Error ? error.message : 'No se pudo abrir el almacenamiento local.');
  } finally {
    ready.set(true);
  }
}

export async function addProfile(name: string) {
  const cleanName = name.trim();
  if (!cleanName) throw new Error('Escribe un nombre para el perfil.');
  const profile: Profile = {
    id: makeId(),
    name: cleanName,
    color: profileColors[get(profiles).length % profileColors.length],
    monthlyGoal: 50,
    createdAt: new Date().toISOString()
  };
  await db.profiles.add(profile);
  profiles.update((list) => [...list, profile]);
  return profile;
}

export async function switchProfile(id: string) {
  const request = ++profileRequest;
  const profile = await db.profiles.get(id);
  if (request !== profileRequest) return;
  if (!profile) throw new Error('El perfil ya no existe.');
  localStorage.setItem(ACTIVE_PROFILE_KEY, id);
  activeProfile.set(profile);
}

export async function updateProfile(id: string, changes: Partial<Pick<Profile, 'name' | 'monthlyGoal' | 'color'>>) {
  const current = await db.profiles.get(id);
  if (!current) throw new Error('El perfil ya no existe.');
  const updated = { ...current, ...changes };
  await db.profiles.put(updated);
  profiles.update((list) => list.map((profile) => (profile.id === id ? updated : profile)));
  activeProfile.update((profile) => (profile?.id === id ? updated : profile));
  return updated;
}

export async function removeProfile(id: string) {
  if (get(profiles).length <= 1) throw new Error('Debe quedar al menos un perfil.');
  profileRequest += 1;
  await deleteProfileData(id);
  const remaining = (await db.profiles.orderBy('createdAt').toArray()).filter((profile) => profile.id !== id);
  profiles.set(remaining);
  if (get(activeProfile)?.id === id) {
    activeProfile.set(remaining[0]);
    localStorage.setItem(ACTIVE_PROFILE_KEY, remaining[0].id);
  }
}
