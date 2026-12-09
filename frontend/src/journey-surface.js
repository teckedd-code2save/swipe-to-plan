// Bounded A2UI-style surface model for the journey summary prototype.
// Only application-owned component and action identifiers are accepted.
export const JOURNEY_COMPONENTS = Object.freeze(['journey-summary','journey-stop','journey-status']);
export const JOURNEY_ACTIONS = Object.freeze(['open-results','open-stop']);
const MAX_STOPS = 6;

export function buildJourneySurface(plan) {
  if (!plan || !Array.isArray(plan.stops)) return null;
  const stops = plan.stops.slice(0, MAX_STOPS).map((stop, index) => ({
    id: String(stop.id || `stop-${index + 1}`).slice(0, 80),
    label: String(stop.intent || 'visit').slice(0, 40),
    name: String(stop.item?.name || 'Still to find').slice(0, 120),
    status: stop.item ? 'matched' : 'unfilled',
  }));
  return {
    version: '1.0',
    surfaceId: 'unstressed-journey-summary',
    components: [{id:'root',component:'journey-summary',children:stops.map((_,i)=>`stop-${i}`)},
      ...stops.map((stop,i)=>({id:`stop-${i}`,component:'journey-stop',stopId:stop.id,label:stop.label,name:stop.name,status:stop.status}))],
    actions: [{id:'open-results',action:'open-results'}],
  };
}

export function validateJourneySurface(surface) {
  if (!surface || surface.version !== '1.0' || surface.surfaceId !== 'unstressed-journey-summary' || !Array.isArray(surface.components) || !Array.isArray(surface.actions)) return false;
  if (surface.components.length > MAX_STOPS + 1 || surface.actions.length > 1) return false;
  const ids = new Set();
  for (const component of surface.components) {
    if (!component || !JOURNEY_COMPONENTS.includes(component.component) || typeof component.id !== 'string' || ids.has(component.id)) return false;
    ids.add(component.id);
    if (component.component === 'journey-stop' && (!['matched','unfilled'].includes(component.status) || typeof component.stopId !== 'string' || typeof component.name !== 'string' || component.name.length > 120)) return false;
    if (component.component === 'journey-summary' && (!Array.isArray(component.children) || component.children.length > MAX_STOPS || component.children.some(id=>typeof id!=='string'))) return false;
  }
  return surface.actions.every(action=>action && action.id === 'open-results' && action.action === 'open-results');
}
