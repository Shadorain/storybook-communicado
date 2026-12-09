import type { Preview } from '@storybook/react-vite';

import '../src/globals.css';

const preview: Preview = {
  // A theme global, so notes capture it and "Restore view" re-applies it.
  globalTypes: {
    theme: {
      description: 'Canvas theme',
      toolbar: { title: 'Theme', icon: 'mirror', items: ['light', 'dark'], dynamicTitle: true },
    },
  },
  initialGlobals: { theme: 'light' },
  decorators: [
    (Story, context) => {
      document.documentElement.style.background = context.globals.theme === 'dark' ? '#0f172a' : '';
      document.documentElement.style.colorScheme = context.globals.theme === 'dark' ? 'dark' : '';
      return Story();
    },
  ],
  parameters: {
    layout: 'fullscreen',
    backgrounds: { default: 'light' },
  },
};

export default preview;
