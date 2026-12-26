import UploadButton from './components/UploadButton'

export default function App() {
  return (
    <main className="page">
      <div className="stage">
        <UploadButton />
      </div>
      <p className="hint">Drag the file onto the button, drop one of your own, or click the button to choose.</p>
    </main>
  )
}
