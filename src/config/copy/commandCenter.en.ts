export const commandCenterCopy = {
  layers: {
    title: 'Layers',
    countSuffix: 'ON',
    riskHeatmap: 'Risk heatmap',
    upperBound: 'Upper-bound',
    storms: 'Storms',
    routes: 'Routes',
    trustRings: 'Trust rings',
    thumpers: 'Thumpers',
  },
  waterReserves: {
    title: 'Water reserves',
    unit: 'kL',
    statusStable: 'STABLE',
    statusLow: 'LOW',
    statusCritical: 'CRITICAL',
    reserveFloorLabel: 'RESERVE FLOOR',
  },
  assetIntegrity: {
    title: 'Asset integrity',
    unit: '%',
    statusOk: 'OK',
    statusWatch: 'WATCH',
    statusCritical: 'CRITICAL',
    lowestLabel: 'LOWEST',
  },
  solariReserve: {
    title: 'SOLARI RESERVE',
    unit: 'SOL',
  },
  mapNav: {
    title: 'Map navigation',
    northLabel: 'N',
    scaleUnit: 'km',
  },
  mapKey: {
    title: 'MAP KEY',
    sectorPrefix: 'SECTOR',
    items: {
      route: 'Logistics route',
      trustRing: 'Trust ring',
      upperBound: 'Upper-bound risk',
      cameraPath: 'Demo camera path',
    },
  },
} as const;

export default commandCenterCopy;
