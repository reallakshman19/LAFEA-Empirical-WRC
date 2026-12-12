import {radialConnectionChecks} from './radial-connection-checks.js';

const format=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const quantity=(n)=>n>0&&n<0.01?'<0.01':format(n);

export function renderRadialConnectionChecks(panel,document,values,native){
 const rows=radialConnectionChecks(document,values,native),host=panel.querySelector('section'),doc=panel.ownerDocument;
 panel.hidden=!rows.length;
 host.replaceChildren();
 for(const row of rows){
  const group=doc.createElement('section'),name=doc.createElement('h4');
  name.textContent=row.id;group.append(name);
  for(const [kind,result] of [['pad',row.pad],['bore',row.bore]]){
   if(!result)continue;
   const line=doc.createElement('p'),title=kind==='pad'?'Pad seating':'Bore penetration';
   line.dataset.connectionCheck=kind;line.dataset.state=result.state;
   const summary=result.reason??(kind==='pad'
    ? (result.state==='clear'?'Full geometric seating. ':'Partial pad contact. ')+format(result.contactArea)+' / '+format(result.intendedArea)+' mm² contact; '+quantity(result.missingPercent)+'% missing; maximum axial gap '+quantity(result.maxAxialGap)+' mm. Minimum inward overlap '+format(result.minimumOverlap)+' mm.'
    : result.state==='clear'?'Full host-wall penetration. No residual material predicted in the intended bore.':'Incomplete host-wall penetration. '+quantity(result.residualVolume)+' mm³ of host material predicted to remain in the intended bore.');
   line.textContent=title+': '+summary;group.append(line);
  }
  host.append(group);
 }
}
