import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import type { User } from '@/types/auth.types';

interface AuthStore {
  user: User | null;
  setUser: (user: User | null) => void;
  clearUser: () => void;
}

export const useAuthStore = create<AuthStore>()(
  process.env.NODE_ENV === 'development'
    ? devtools(
        (set) => ({
          user: null,
          setUser: (user) => set({ user }, false, 'setUser'),
          clearUser: () => set({ user: null }, false, 'clearUser'),
        }),
        { name: 'auth-store' },
      )
    : (set) => ({
        user: null,
        setUser: (user) => set({ user }),
        clearUser: () => set({ user: null }),
      }),
);
