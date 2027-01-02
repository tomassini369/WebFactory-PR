/** The business name in up to two balanced lines, or three when it is long, so it always fits the cover. */
export function nameLines(name:string,most=3):string[]{
 const words=name.trim().split(/\s+/),longest=(lines:string[])=>Math.max(...lines.map(line=>line.length))
 const split=(from:number,count:number):string[]=>{
  if(count<2||from>=words.length-1)return [words.slice(from).join(' ')]
  let best=[words.slice(from).join(' ')]
  for(let end=from+1;end<words.length;end++){const lines=[words.slice(from,end).join(' '),...split(end,count-1)];if(longest(lines)<longest(best))best=lines}
  return best
 }
 const two=split(0,2)
 return most>2&&longest(two)>13?split(0,3):two
}
