import type {ReactNode} from 'react'

// Keep the circular surface outside the SVG viewport: rounding a padded SVG
// can clip the glyph, particularly in mobile WebKit.
export default function MarketplaceIconDisc({children}:{children:ReactNode}){
 return <span className="mk-icon-disc" aria-hidden="true">{children}</span>
}
