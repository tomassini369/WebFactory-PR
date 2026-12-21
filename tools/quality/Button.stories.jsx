import { Button } from '../../src/components/ui/button'
import '../../src/shadcn.css'

export default {
  title: 'WebFactory/Button',
  component: Button,
  decorators: [Story => ['light', 'dark'].map(theme =>
    <div key={theme} data-wf-theme={theme}>
      <div className="wf-shadcn" style={{ padding: 20, background: 'var(--sc-background)' }}>
        <Story />
      </div>
    </div>
  )],
}

export const Primary = { args: { children: 'Save changes' } }
export const Spanish = { args: { children: 'Guardar cambios' } }
export const Disabled = { args: { ...Spanish.args, disabled: true } }
export const Secondary = { args: { ...Spanish.args, variant: 'outline' } }
