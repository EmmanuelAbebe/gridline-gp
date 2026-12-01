// Which circuits a car is rated for (2026-11-30; docs/circuit-design-plan.md, the canvas's board B). Gridline's own designed
// circuits carry a `series`: a Grade 1 GP circuit takes every car, a street circuit only the electric one, a Grade 3 GT
// circuit only GT cars. The first nine invented circuits and the real ones have none: open to every car.
// Pure: tests load it.
export const SERIES = Object.freeze({
  f1: Object.freeze({ cars: ['f1', 'fe', 'gt'], label: 'GP circuit · Grade 1' }),
  fe: Object.freeze({ cars: ['fe'], label: 'Street circuit' }),
  gt: Object.freeze({ cars: ['gt'], label: 'GT circuit · Grade 3' }),
});

/** @param {{ series?: string }} circuit @param {string} classId */
export const ratedFor = (circuit, classId) => !circuit.series || !SERIES[circuit.series] || SERIES[circuit.series].cars.includes(classId);

// the circuits a picker offers: prefs.realCircuits (false = no real ones), prefs.circuitFilter ('all' = rated or not)
/** @param {Record<string, any>} circuits @param {string} classId @param {{ realCircuits?: boolean, circuitFilter?: string }} prefs */
export const offeredIds = (circuits, classId, prefs) => Object.keys(circuits).filter(id =>
  (prefs.realCircuits !== false || !circuits[id].real) && (prefs.circuitFilter === 'all' || ratedFor(circuits[id], classId)));
