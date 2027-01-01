import type {ComponentProps} from 'react'
import {isMusicStyle,type PageStyleId} from '../../shared/page-styles.mjs'
import ArtistCover from '../artist-genres/ArtistCover'
import ServiceCover from './ServiceCover'

/** The cover of a page style: a music player for artists, the object of the trade for everyone else. */
export default function StyleCover({look,music,autoplay,artist,...rest}:{look:PageStyleId}&Omit<ComponentProps<typeof ServiceCover>,'look'>&Pick<ComponentProps<typeof ArtistCover>,'music'|'autoplay'|'artist'>){
 return isMusicStyle(look)?<ArtistCover genre={look} music={music} autoplay={autoplay} artist={artist} {...rest} book={()=>rest.book()}/>:<ServiceCover look={look} {...rest}/>
}
