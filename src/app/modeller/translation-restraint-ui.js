/** Explicit global translations; never infer shell rotation fixity. */
export function mountTranslationControls(condition){
 const box=document.createElement('fieldset');const title=document.createElement('legend');title.textContent='Restrained global translations (rotations free)';box.append(title);
 const axes=['x','y','z'].map(a=>{const input=document.createElement('input'),label=document.createElement('label');input.type='checkbox';input.value=a;label.textContent=a.toUpperCase();label.append(input);box.append(label);return input;});
 condition.parentElement.after(box);
 const refresh=()=>{box.hidden=condition.value!=='translations';};
 condition.addEventListener('change',refresh);refresh();
 return {set(values=[]){for(const input of axes)input.checked=values.includes(input.value);refresh();},value:()=>condition.value==='translations'?{fixedTranslations:axes.filter(a=>a.checked).map(a=>a.value)}:{}};
}
