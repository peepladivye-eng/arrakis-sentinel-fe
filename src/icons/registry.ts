export type IconName =
  | 'play'
  | 'pause'
  | 'shield-check'
  | 'shield-x'
  | 'alert-triangle'
  | 'water'
  | 'spice'
  | 'activity'
  | 'layers'
  | 'close';

export interface IconDefinition {
  viewBox: string;
  paths: readonly string[];
}

export const iconRegistry: Record<IconName, IconDefinition> = {
  play: {
    viewBox: '0 0 16 16',
    paths: ['M4 3l9 5-9 5V3z'],
  },
  pause: {
    viewBox: '0 0 16 16',
    paths: ['M4 3h3v10H4z', 'M9 3h3v10H9z'],
  },
  'shield-check': {
    viewBox: '0 0 16 16',
    paths: ['M8 1.5l5 2v4.2c0 3.1-2.1 5.6-5 6.8-2.9-1.2-5-3.7-5-6.8V3.5l5-2z', 'M5.7 8.1l1.6 1.6 3-3.2'],
  },
  'shield-x': {
    viewBox: '0 0 16 16',
    paths: [
      'M8 1.5l5 2v4.2c0 3.1-2.1 5.6-5 6.8-2.9-1.2-5-3.7-5-6.8V3.5l5-2z',
      'M6 6l4 4',
      'M10 6l-4 4',
    ],
  },
  'alert-triangle': {
    viewBox: '0 0 16 16',
    paths: ['M8 2L1.8 13.5h12.4L8 2z', 'M8 6.5v3.5', 'M8 11.7v.3'],
  },
  water: {
    viewBox: '0 0 16 16',
    paths: ['M8 2C5.2 6 3.5 8.1 3.5 10.2a4.5 4.5 0 0 0 9 0C12.5 8.1 10.8 6 8 2z'],
  },
  spice: {
    viewBox: '0 0 16 16',
    paths: ['M8 2l5 6-5 6-5-6 5-6z'],
  },
  activity: {
    viewBox: '0 0 16 16',
    paths: ['M1.5 8h3l2-4.5 3 9 2-4.5h3'],
  },
  layers: {
    viewBox: '0 0 16 16',
    paths: ['M8 2l6 3.2L8 8.4 2 5.2 8 2z', 'M2 8.4l6 3.2 6-3.2', 'M2 11.2L8 14.4l6-3.2'],
  },
  close: {
    viewBox: '0 0 16 16',
    paths: ['M4 4l8 8', 'M12 4l-8 8'],
  },
};
