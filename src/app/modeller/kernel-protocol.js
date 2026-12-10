/** Latest-only requests, independent of persisted document revisions. */
export function createLatestQueue() {
  let serial=0, active=null, pending=null;
  return Object.freeze({
    submit(payload) {
      const request={id:++serial,payload};
      if (active) { pending=request; return null; }
      active=request;
      return request;
    },
    finish(id) {
      if (active?.id !== id) return {accepted:false,next:null};
      const accepted = id === serial;
      active=pending;
      pending=null;
      return {accepted,next:active};
    },
    reset() {
      serial++;
      active=null;
      pending=null;
    }
  });
}
export function compareVolume(actual, reference, relativeTolerance) {
  if (![actual,reference,relativeTolerance].every(Number.isFinite) || actual<=0 || reference<=0 || relativeTolerance<=0) {
    throw new Error('Invalid physical volume or comparison tolerance');
  }
  const relativeError=Math.abs(actual-reference)/reference;
  return {relativeError,withinTolerance:relativeError<=relativeTolerance};
}
