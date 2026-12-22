/**
 * The licence notice of the modeller page: one line in Settings and at the foot of Results, and the full notice with
 * every licence text behind its link. LGPL 2.1 section 6 asks for the notice, the licence text and the source.
 */
import './licences.css';
import {ABOUT,CHANGING,LINE,LINK,OFFER,OFFER_LINK,PARTS,SOURCES,TITLE} from './notice.js';

const el=(tag,text='')=>{const node=document.createElement(tag);node.textContent=text;return node;};
const link=(text,href)=>{const a=el('a',text);a.href=href;a.target='_blank';a.rel='noopener';return a;};
let dialog=null;
function build(){
  const box=el('dialog'),heading=el('h2',TITLE),close=el('button','Close'),texts=el('div');
  box.id='model-licences';heading.id='model-licences-h';box.setAttribute('aria-labelledby',heading.id);
  close.type='button';close.addEventListener('click',()=>box.close());
  const sources=el('ul'),parts=el('ul'),offer=el('p',OFFER+' ');
  sources.append(...SOURCES.map(([what,words,href])=>{const item=el('li',what+': ');item.append(link(words,href));return item;}));
  parts.append(...PARTS.map(([name,version,licence,owner])=>el('li',`${name} ${version}: ${licence}${owner?', '+owner:''}`)));
  offer.append(link(...OFFER_LINK),'.');
  texts.id='model-licence-texts';texts.append(el('p','Loading the licence texts…'));
  box.append(close,heading,...ABOUT.map(text=>el('p',text)),el('h3','Source code'),sources,el('h3','Offer'),offer,
    el('h3','Changing the library'),el('p',CHANGING),el('h3','Other parts'),parts,el('h3','Licence texts'),texts);
  import('./texts.js').then(({TEXTS})=>texts.replaceChildren(...TEXTS.map(([name,text])=>{
    const section=el('details'),body=el('pre',text);body.tabIndex=0;section.append(el('summary',name),body);return section;
  })),error=>{texts.replaceChildren(el('p','The licence texts did not load: '+error.message+'. They are in the source links above.'));});
  // Inside #modeller, so the page's own control styles apply.
  document.querySelector('#modeller').append(box);
  return box;
}
function line(){
  const p=el('p',LINE+' '),open=el('button',LINK);p.className='model-licence-line';open.type='button';
  open.addEventListener('click',()=>{dialog??=build();dialog.showModal();dialog.scrollTop=0;});
  p.append(open);return p;
}
document.querySelector('.model-settings__panel').append(line());
document.querySelector('.model-results').append(line());
