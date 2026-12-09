import {useMemo} from 'react';
import {buildJourneySurface,validateJourneySurface} from './journey-surface.js';
import {Icon,ACTIVITY_NAMES} from './PlannerIcons.jsx';
import './journey-surface.css';

// This renderer deliberately maps a tiny allowlist to existing Unstressed UI.
// It never interprets model-provided markup, styles, URLs or executable actions.
export default function JourneySurface({plan,onOpenResults}) {
  const surface=useMemo(()=>buildJourneySurface(plan),[plan]);
  if(!surface||!validateJourneySurface(surface))return null;
  const root=surface.components.find(component=>component.component==='journey-summary');
  const rows=root.children.map(id=>surface.components.find(component=>component.id===id)).filter(Boolean);
  return <section className="cs-journey-surface" aria-label="Structured journey summary">
    <div className="cs-journey-surface-heading"><span><Icon name="route" size={17}/>Journey summary</span><small>A2UI prototype · validated surface</small></div>
    <ol>{rows.map((stop,index)=><li key={stop.id} className={stop.status}>
      <span className="cs-journey-number">{index+1}</span><span className="cs-journey-copy"><small>{ACTIVITY_NAMES[stop.label]||stop.label}</small><strong>{stop.name}</strong></span>
      <span className="cs-journey-status">{stop.status==='matched'?'Matched':'Unfilled'}</span>
    </li>)}</ol>
    <button type="button" onClick={onOpenResults}>Review itinerary <Icon name="arrow" size={14}/></button>
  </section>;
}
