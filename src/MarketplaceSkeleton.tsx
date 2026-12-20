import {skeletonHandoff} from './skeleton-handoff'
import './marketplace-skeleton.css'

export default function MarketplaceSkeleton({label, rail}: {label: string; rail?: 'directory' | 'sponsor'}) {
  return <div ref={skeletonHandoff} data-skeleton="inline" role="status" aria-label={label} className={rail ? 'mk-skeleton mk-feed-rail mk-' + rail + '-rail' : 'mk-skeleton mk-skeleton-expanded'}>
    {Array.from({length: rail ? 5 : 1}, (_, index) =>
      <div key={index} aria-hidden="true" className="mk-feed-tile">
        <i className="mk-skeleton-media"/><i/><i/>
      </div>
    )}
  </div>
}
