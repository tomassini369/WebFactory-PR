import { useEffect, useId, useRef } from 'react'
import { H, M, UploadEngine, W } from '../lib/engine'

const BOX = { viewBox: `${-M} ${-M} ${W + 2 * M} ${H + 2 * M}`, width: W + 2 * M, height: H + 2 * M, 'aria-hidden': true, focusable: false }

// the cloud-and-arrow icon; the engine moves, grows and takes apart its two pieces
function Cloud({ part }) {
  return (
    <g data-part={part} className={`icon ${part === 'iconWhite' ? 'white' : 'dark'}`}>
      <g data-cloud="">
        <path d="M4.393 15.269A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.436 8.284" />
      </g>
      <g data-arrow="">
        <g className="nudge">
          <path d="M12 13v8" />
          <path d="m8 17 4-4 4 4" />
        </g>
      </g>
    </g>
  )
}

// the sample file: a page with a folded corner and a type badge
function Paper() {
  const page = 'M6 0H57.5L78 20.5V96a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6V6a6 6 0 0 1 6-6Z'
  return (
    <svg className="paper" viewBox="0 0 78 102" width="98" height="128" aria-hidden="true" focusable="false">
      <path className="page" d={page} fill="#fdfdfc" stroke="rgba(30,25,20,.07)" strokeWidth=".6" />
      <path d="M57.5 0v14.5a6 6 0 0 0 6 6H78Z" fill="#e9e8e4" />
      <rect x="13" y="19" width="40" height="5" rx="2.5" fill="#e2e1de" />
      <rect x="13" y="30" width="49" height="5" rx="2.5" fill="#e2e1de" />
      <rect x="13" y="41" width="31" height="5" rx="2.5" fill="#e2e1de" />
      <rect data-part="badge" x="15" y="73" width="36" height="19" rx="4.5" fill="#cc2c25" />
      <text data-part="badgeText" x="33" y="86.4" textAnchor="middle" className="badge-text">
        PDF
      </text>
      <path data-part="flash" d={page} fill="#fff" opacity="0" />
    </svg>
  )
}

/**
 * Drag-and-drop upload button.
 *
 * upload(file, onProgress, signal): sends the file. Defaults to a simulated upload.
 * onUploaded(file): called once the file is up.
 * sampleName: the name of the sample file that waits above the button.
 */
export default function UploadButton({ upload, onUploaded, sampleName = 'Q3-report.pdf' }) {
  const root = useRef(null)
  const latest = useRef({ upload, onUploaded })
  const id = `u${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`

  useEffect(() => {
    latest.current = { upload, onUploaded }
  }, [upload, onUploaded])

  useEffect(() => {
    const engine = new UploadEngine(root.current, {
      demoName: sampleName,
      getUpload: () => latest.current.upload,
      onUploaded: (file) => latest.current.onUploaded?.(file),
    })
    return () => engine.destroy()
  }, [sampleName])

  return (
    <div className="upload" ref={root} style={{ width: W, height: H }}>
      <svg className="layer body" {...BOX}>
        <defs>
          <radialGradient id={`${id}-sh`}>
            <stop offset="0" stopColor="#2f5a43" stopOpacity="0.17" />
            <stop offset="1" stopColor="#2f5a43" stopOpacity="0" />
          </radialGradient>
          <clipPath id={`${id}-cl`}>
            <path data-part="clip" />
          </clipPath>
        </defs>
        <path data-part="outer" className="outer" />
        <path data-part="segL" />
        <path data-part="segR" />
        <ellipse data-part="shade" clipPath={`url(#${id}-cl)`} fill={`url(#${id}-sh)`} opacity="0" />
      </svg>

      <div className="card" data-part="card" role="button" tabIndex={0} aria-label="Sample file. Drag it onto the upload button, or press Enter to drop it in.">
        <Paper />
      </div>

      <svg className="layer lid" {...BOX}>
        <path data-part="frostL" className="frost" />
        <path data-part="frostR" className="frost" />
        <path data-part="ring" className="outer" fillRule="evenodd" />
        <path data-part="dash" className="dash" />
      </svg>

      <div className="labels" aria-hidden="true">
        <span className="label drop">Drop file to upload</span>
        <span className="label release">Release to upload</span>
        <span className="label name">
          <span data-part="nameDim" className="dim">
            <span data-part="name" />
          </span>
        </span>
        <span className="label failed">Upload failed</span>
      </div>

      <svg className="layer green" {...BOX}>
        <defs>
          <linearGradient id={`${id}-mg`} data-part="maskGrad" gradientUnits="userSpaceOnUse" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#000" />
            <stop offset="1" stopColor="#fff" />
          </linearGradient>
          <linearGradient id={`${id}-hz`} data-part="hazeGrad" gradientUnits="userSpaceOnUse" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.66" stopColor="#fff" stopOpacity="0.92" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <mask id={`${id}-m`} maskUnits="userSpaceOnUse" x={-M} y={-M} width={W + 2 * M} height={H + 2 * M}>
            <path data-part="maskPath" fill={`url(#${id}-mg)`} />
          </mask>
        </defs>
        <Cloud part="iconDark" />
        <g data-part="greenLayer">
          <path data-part="haze" fill={`url(#${id}-hz)`} />
          <g data-part="greenGroup" mask={`url(#${id}-m)`}>
            <path data-part="green" className="fill" />
            <Cloud part="iconWhite" />
          </g>
        </g>
        <path data-part="check" className="check" d="M-11.25 .6 -3.75 8.1 11.25-6.9" />
      </svg>

      <div className="done-text" data-part="doneText" aria-hidden="true">
        {'Uploaded'.split('').map((c, i) => (
          <span key={i} style={{ '--i': i }}>
            {c}
          </span>
        ))}
      </div>

      <div className="pct" data-part="pct" aria-hidden="true">
        0%
      </div>
      <div className="bubbles" data-part="bubbles" aria-hidden="true" />

      <button type="button" className="hit" data-part="hit" aria-label="Upload a file" />
      <input type="file" data-part="input" hidden tabIndex={-1} />
      <p className="sr-only" aria-live="polite" data-part="live" />
    </div>
  )
}
