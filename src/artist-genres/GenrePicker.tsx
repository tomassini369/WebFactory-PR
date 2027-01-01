import {genreIds,genres,readGenre,type GenreId} from './genres'

/** Only on the sample: compare the same page in every style. */
export default function GenrePicker({value,es,change}:{value:GenreId;es:boolean;change:(genre:GenreId)=>void}){
 return <label className="ag-picker"><span>{es?'Estilo':'Style'}</span><select value={value} onChange={event=>{
  const genre=readGenre(event.target.value),url=new URL(location.href)
  url.searchParams.set('estilo',genre);history.replaceState(history.state,'',url);change(genre);window.scrollTo(0,0)
 }}>{genreIds.map(id=><option key={id} value={id}>{genres[id][es?'es':'en'].label}</option>)}</select></label>
}
