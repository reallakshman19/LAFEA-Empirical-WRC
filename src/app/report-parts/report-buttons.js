/**
 * The "Print report" and "Download report" buttons of the pipe trunnion, bare pipe, branch connection and vessel
 * skirt screens, worded and behaving as on the pipe shoe: Print opens the report in a new window and prints it
 * (downloaded instead if no window can open); Download saves it as an HTML file named from the case's title.
 */
export const REPORT_BUTTONS_HTML = '<button type="button" data-act="printReport">Print report</button><button type="button" data-act="downloadReport">Download report</button>';

/** A file name part from a title. */
export const slug = (text, fallback) => (String(text || fallback).toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-|-$/gu, '') || fallback).slice(0, 60);

/** The build stamp for the report's footer line. */
export const appVersion = () => (typeof __BUILD_TIME__ === 'string' ? `build ${__BUILD_TIME__}` : '');

function downloadFile(doc, name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/html' }));
  const a = doc.createElement('a');
  a.href = url;
  a.download = name;
  doc.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Runs a report button: act is 'printReport' or 'downloadReport'; html the page; name the file name. */
export function reportAction(doc, act, html, name) {
  if (act === 'downloadReport') { downloadFile(doc, name, html); return; }
  const win = doc.defaultView.open('', '_blank');
  if (!win) { downloadFile(doc, name, html); return; }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}
