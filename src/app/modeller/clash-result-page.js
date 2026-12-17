/** Preserve all native observations while limiting DOM materialization. */
export function clashResultPage(rows,page,size){
  if(!Number.isSafeInteger(size)||size<1||!Number.isSafeInteger(page))throw Error('Enter a positive whole-number page size.');
  const pages=Math.max(1,Math.ceil(rows.length/size)),index=Math.min(pages-1,Math.max(0,page));
  return {index,pages,start:index*size,end:Math.min(rows.length,(index+1)*size),rows:rows.slice(index*size,(index+1)*size)};
}
