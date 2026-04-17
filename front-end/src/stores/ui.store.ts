import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';

type Theme = 'light' | 'dark' | 'system';

interface UIStore {
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

export const useUIStore = create<UIStore>()(
  persist(
    devtools(
      (set) => ({
        sidebarOpen: true,
        toggleSidebar: () =>
          set(
            (state) => ({ sidebarOpen: !state.sidebarOpen }),
            false,
            'toggleSidebar',
          ),
        setSidebarOpen: (open) =>
          set(() => ({ sidebarOpen: open }), false, 'setSidebarOpen'),
        theme: 'system' as Theme,
        setTheme: (theme) => set(() => ({ theme }), false, 'setTheme'),
      }),
      { name: 'ui-store', enabled: process.env.NODE_ENV === 'development' },
    ),
    {
      name: 'ui-storage',
      partialize: (state) => ({
        theme: state.theme,
        sidebarOpen: state.sidebarOpen,
      }),
    },
  ),
);
