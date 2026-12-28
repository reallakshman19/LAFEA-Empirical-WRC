/** Words the Pipe trunnion and Pipe shoe tabs' stress categories share (roadmap 1.2). */
export const ALLOWABLE_NOTE = 'S is the pipe\'s B31.3 allowable Sh on this tab, not a VIII-2 allowable.';
export const BEAM_NOTE = 'The pipe\'s own beam stress is taken away, as in the comparison above: it depends on the model\'s supports, so check it with the piping.';
export const pressureNote = (pressure) => (pressure
  ? 'Pressure adds its thin-shell membrane stress p·Rm/T around and p·Rm/2T along, on the pipe\'s own wall.'
  : 'The pressure is zero, so Pm is zero and the sections carry the loads only.');
/** A typed S_PS that cannot be a limit, as an input still missing; blank is no fault (3·S is taken then). */
export const badSps = (typed) => (typed === null || typed > 0 ? [] : ['secondary limit S_PS above zero, or blank']);
