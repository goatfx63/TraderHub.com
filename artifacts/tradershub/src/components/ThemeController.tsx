import { useEffect } from 'react';

export function ThemeController() {
  useEffect(() => {
    // Force dark mode
    document.documentElement.classList.add('dark');
  }, []);

  return null;
}
