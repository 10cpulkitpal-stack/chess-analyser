export interface BoardTheme {
  id: string;
  name: string;
  light: string;
  dark: string;
  lightCoord: string;
  darkCoord: string;
  glow: string;
}

export const BOARD_THEMES: BoardTheme[] = [
  { id: 'ocean', name: 'Ocean', light: '#dbeaf7', dark: '#4a7fa5', lightCoord: '#5c88ab', darkCoord: '#eaf3fb', glow: 'rgba(74,127,165,0.5)' },
  { id: 'sunset', name: 'Sunset', light: '#ffe8d1', dark: '#c2603f', lightCoord: '#c0764f', darkCoord: '#fff2e2', glow: 'rgba(194,96,63,0.5)' },
  { id: 'forest', name: 'Forest', light: '#e8efd3', dark: '#5d7b46', lightCoord: '#6f8a57', darkCoord: '#f3f8e6', glow: 'rgba(93,123,70,0.5)' },
  { id: 'royal', name: 'Royal', light: '#e5dff5', dark: '#6a4fa3', lightCoord: '#7a60ae', darkCoord: '#f0ebfa', glow: 'rgba(106,79,163,0.5)' },
];
