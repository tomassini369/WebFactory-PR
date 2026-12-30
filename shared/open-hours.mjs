const minutes=value=>{const match=/^(\d{1,2}):(\d{2})$/.exec(value||'');return match?Number(match[1])*60+Number(match[2]):null}

/** One short line about today's published hours in Puerto Rico, or '' when nothing was published for today. */
export function openStatus(hours,es,now=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{weekday:'long',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'America/Puerto_Rico'}).formatToParts(now).map(p=>[p.type,p.value]))
 const today=hours?.[parts.weekday]
 if(!today)return ''
 if(!today.enabled)return es?'Hoy: cerrado':'Closed today'
 const open=minutes(today.open),close=minutes(today.close),time=Number(parts.hour)*60+Number(parts.minute)
 if(open===null||close===null)return ''
 const text=value=>new Intl.DateTimeFormat(es?'es-PR':'en-US',{hour:'numeric',minute:'2-digit',timeZone:'UTC'}).format(new Date(Date.UTC(2000,0,1,0,value)))
 if(time<open)return (es?'Abre a las ':'Opens at ')+text(open)
 // A closing time at or before opening belongs to the next day.
 if(time<close||close<=open)return (es?'Abierto hasta las ':'Open until ')+text(close)
 return (es?'Cerró a las ':'Closed at ')+text(close)
}
