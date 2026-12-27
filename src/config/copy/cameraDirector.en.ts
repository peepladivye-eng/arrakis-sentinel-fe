export const cameraDirectorCopy = {
  cameraDirector: {
    labTitle: 'Camera Director',
    mockBadge: 'MOCK FIXTURES',
    modeDirector: 'DIRECTOR LOCKED',
    modeFreeOrbit: 'FREE ORBIT',
    play: 'Play',
    pause: 'Pause',
    reset: 'Reset',
    showSpline: 'Spline',
    pathHeading: 'Camera Paths',
    scrubberLabel: 'Path progress scrubber',
    progressLabel: 'Progress',
    durationLabel: 'Duration',
    secondsSuffix: 's',
    fovLabel: 'FOV',
    positionLabel: 'Pos',
    targetLabel: 'Target',
    segmentLabel: 'Ease',
    keyframesLabel: 'Keyframes',
    loopBadge: 'LOOP',
    oneShotBadge: 'ONE-SHOT',
    seedLabel: 'SEED',
    paths: {
      overview: {
        label: 'Overview',
        description: 'Continuous orbital survey across the basin.',
      },
      storm_front: {
        label: 'Storm Front',
        description: 'Sweeping track behind an inbound dust wall.',
      },
      worm_surge: {
        label: 'Worm Surge',
        description: 'Descent onto the primary seismic hotspot ripple.',
      },
      sensor_spoof: {
        label: 'Sensor Spoof',
        description: 'Arc across the eastern relay array to inspect variance.',
      },
      ledger_tamper: {
        label: 'Ledger Tamper',
        description: 'Pullback from the central hub to the wider network.',
      },
      rescue_close: {
        label: 'Rescue Close',
        description: 'Low approach framing the extraction rescue sector.',
      },
    },
  },
} as const;

export type CameraDirectorCopy = typeof cameraDirectorCopy;
export default cameraDirectorCopy;
