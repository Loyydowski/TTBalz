import { LookId, VisualConfig } from './types';

type LookColors = Pick<
  VisualConfig,
  | 'backgroundStyle'
  | 'backgroundColor'
  | 'backgroundColor2'
  | 'ballColor'
  | 'ballPalette'
  | 'ringColors'
  | 'ringColorMode'
  | 'textColor'
  | 'glowIntensity'
>;

export interface Look {
  id: LookId;
  name: string;
  visual: LookColors;
}

/**
 * The first colours of every palette belong together and are used for crowds of balls and confetti.
 * The full list stays easy to tell apart, because Color Match asks people to follow single colours.
 */
export const LOOKS: Look[] = [
  {
    id: 'ember',
    name: 'Żar',
    visual: {
      backgroundStyle: 'radial',
      backgroundColor: '#0b090c',
      backgroundColor2: '#1c1114',
      ballColor: '#ffdf6b',
      ballPalette: [
        '#ffd24a', '#ff8f3a', '#ff5358', '#c65bf0', '#fff3d6',
        '#4aa8ff', '#3fd6b0', '#a5e04a', '#ff7fc0', '#7a6bff',
      ],
      ringColors: ['#ffd24a', '#ff8f3a', '#f4476b', '#a23fd0', '#4a3fd8'],
      ringColorMode: 'ramp',
      textColor: '#fff4e0',
      glowIntensity: 1,
    },
  },
  {
    id: 'rainbow',
    name: 'Tęcza',
    visual: {
      backgroundStyle: 'solid',
      backgroundColor: '#08080a',
      backgroundColor2: '#141418',
      ballColor: '#ffffff',
      ballPalette: [
        '#ff4d57', '#ffd23d', '#3fdc78', '#35b9ff', '#b65cff',
        '#ff9130', '#ff6bcb', '#2ee0d0', '#5a74ff', '#c6f04a',
      ],
      ringColors: ['#ff4d57', '#ff9d2e', '#ffe23d', '#4fe36b', '#2fd3e8', '#4b7bff', '#b65cff', '#ff5cc4'],
      ringColorMode: 'angle',
      textColor: '#ffffff',
      glowIntensity: 1,
    },
  },
  {
    id: 'ice',
    name: 'Lód',
    visual: {
      backgroundStyle: 'radial',
      backgroundColor: '#070a10',
      backgroundColor2: '#0f1b2e',
      ballColor: '#f4fcff',
      ballPalette: [
        '#f4fcff', '#a5e8ff', '#4fb6ff', '#8f9bff', '#ff9ec7',
        '#ffd59e', '#f2f27e', '#8ff0a8', '#c9a5ff', '#41dccf',
      ],
      ringColors: ['#f2fcff', '#a5e8ff', '#4fb6ff', '#2f6cf0', '#3146b8'],
      ringColorMode: 'ramp',
      textColor: '#eef8ff',
      glowIntensity: 1,
    },
  },
  {
    id: 'lagoon',
    name: 'Laguna',
    visual: {
      backgroundStyle: 'radial',
      backgroundColor: '#050c0f',
      backgroundColor2: '#0a2024',
      ballColor: '#d9ffe0',
      ballPalette: [
        '#8ff0c0', '#2fcfae', '#39b3ff', '#7d7bff', '#f1ffe4',
        '#ff7bb0', '#ffad6b', '#ffe86b', '#d67bff', '#b7f04a',
      ],
      ringColors: ['#eafff0', '#8ff0c0', '#2fcfae', '#1792c9', '#3a52d9', '#5a35bd'],
      ringColorMode: 'ramp',
      textColor: '#ecfff4',
      glowIntensity: 1,
    },
  },
  {
    id: 'arcade',
    name: 'Automat',
    visual: {
      backgroundStyle: 'grid',
      backgroundColor: '#0b0614',
      backgroundColor2: '#24123f',
      ballColor: '#5df2ff',
      ballPalette: [
        '#ff4fa3', '#ffe14a', '#4ff0ff', '#a94bff', '#ffffff',
        '#ff8a3d', '#7dff5a', '#5b7bff', '#ff5454', '#3dffc0',
      ],
      ringColors: ['#ffe14a', '#ff4fa3', '#c13bff', '#5b4bff', '#22c7f0'],
      ringColorMode: 'ramp',
      textColor: '#ffffff',
      glowIntensity: 1.1,
    },
  },
  {
    id: 'contrast',
    name: 'Kontrast',
    visual: {
      backgroundStyle: 'solid',
      backgroundColor: '#0a0a0a',
      backgroundColor2: '#161616',
      ballColor: '#ff4a2b',
      ballPalette: [
        '#ff4a2b', '#ffffff', '#ffb52e', '#9a9a9a', '#ff8f7a',
        '#4c8dff', '#38c98a', '#f2e14c', '#c06bff', '#35cfe0',
      ],
      ringColors: ['#ffffff', '#d6d6d6', '#a2a2a2', '#717171', '#505050'],
      ringColorMode: 'ramp',
      textColor: '#ffffff',
      glowIntensity: 0.6,
    },
  },
  {
    id: 'court',
    name: 'Kort',
    visual: {
      backgroundStyle: 'solid',
      backgroundColor: '#17457f',
      backgroundColor2: '#123866',
      ballColor: '#dcf23a',
      ballPalette: [
        '#dcf23a', '#ffffff', '#ff8a4c', '#8fdcff', '#ffd166',
        '#ff6b81', '#b8a4ff', '#7ff0a6', '#ff9ed8', '#2fd9c0',
      ],
      ringColors: ['#ffffff', '#eef4fb', '#d3e2f3', '#aac6e6', '#86acd8'],
      ringColorMode: 'ramp',
      textColor: '#ffffff',
      glowIntensity: 0.3,
    },
  },
  {
    id: 'paper',
    name: 'Papier',
    visual: {
      backgroundStyle: 'solid',
      backgroundColor: '#f1ece1',
      backgroundColor2: '#e4dccb',
      ballColor: '#ee452b',
      ballPalette: [
        '#ee452b', '#2b5fc4', '#e5a51c', '#2f9e78', '#1f2433',
        '#7a3fb0', '#e0629a', '#17a0b5', '#8fb52a', '#8a5a2b',
      ],
      ringColors: ['#1f2f8a', '#2b5fc4', '#3f8fd0', '#74b2cf', '#a6c8c8'],
      ringColorMode: 'ramp',
      textColor: '#1d1f28',
      glowIntensity: 0,
    },
  },
];

export function getLook(id: LookId): Look {
  return LOOKS.find((look) => look.id === id) ?? LOOKS[0];
}

/** Everything a look changes, ready to merge into the visual settings. */
export function lookVisual(id: LookId): LookColors & { style: LookId } {
  const look = getLook(id);
  return {
    ...look.visual,
    ballPalette: [...look.visual.ballPalette],
    ringColors: [...look.visual.ringColors],
    style: look.id,
  };
}
