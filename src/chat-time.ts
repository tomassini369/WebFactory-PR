const day=(value:number)=>new Date(value).setHours(0,0,0,0)
const locale=(es:boolean)=>es?'es-PR':'en-US'
export const sameDay=(a:number,b:number)=>day(a)===day(b)
export const chatTime=(value:number,es:boolean)=>new Date(value).toLocaleTimeString(locale(es),{hour:'numeric',minute:'2-digit'})
/** Today, yesterday, a weekday within the week, then the date. */
export function chatDay(value:number,es:boolean,now=Date.now()){
 const ago=Math.round((day(now)-day(value))/86400000)
 if(ago<=0)return es?'Hoy':'Today'
 if(ago===1)return es?'Ayer':'Yesterday'
 const text=new Date(value).toLocaleDateString(locale(es),ago<7?{weekday:'long'}:{day:'numeric',month:'long',year:'numeric'})
 return text[0].toUpperCase()+text.slice(1)
}
/** The inbox shows the hour for today and a short day for anything older. */
export function inboxTime(value:number,es:boolean,now=Date.now()){
 if(sameDay(value,now))return chatTime(value,es)
 return now-value<6*86400000?chatDay(value,es,now):new Date(value).toLocaleDateString(locale(es),{day:'numeric',month:'short'})
}
