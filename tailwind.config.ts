import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        primary: {
          DEFAULT: '#1B7E3C',
          hover: '#229548',
          deep: '#00632A',
          soft: '#E4F7D3',
        },
        secondary: {
          DEFAULT: '#84D325',
          dark: '#3D6A00',
          soft: '#F0FAD9',
        },
        tertiary: {
          DEFAULT: '#0F4624',
          soft: '#E8F4E8',
        },
        canvas: '#F4F9F4',
        card: '#FFFFFF',
        hover: '#E8F4E8',
        ink: '#0F2617',
        muted: '#4D6A55',
        line: '#D5E8D8',
        success: {
          DEFAULT: '#22A854',
          bg: '#E4F7D3',
          text: '#1B7E3C',
        },
        warning: {
          DEFAULT: '#E89C12',
          bg: '#FFF4DE',
          text: '#B86E00',
        },
        critical: {
          DEFAULT: '#D63D3D',
          bg: '#FFE4E4',
          text: '#B3261E',
        },
      },
      borderRadius: {
        base: '0.5rem',
        card: '1rem',
        hero: '1.5rem',
      },
      boxShadow: {
        card: '0 4px 16px -2px rgba(15, 70, 36, 0.06)',
        floating:
          '0 12px 32px -4px rgba(15, 70, 36, 0.12), 0 4px 8px -2px rgba(132, 211, 37, 0.08)',
        focus: '0 0 0 3px rgba(132, 211, 37, 0.25)',
      },
    },
  },
  plugins: [],
};

export default config;
