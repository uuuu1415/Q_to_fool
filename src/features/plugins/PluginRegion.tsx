import { Component, type ReactNode } from 'react'
import { commands } from '../../services/commands'
import { useApp } from '../../stores/workspace'
import { useUiPlugins, type UiRegion } from './uiRegistry'

export class Fallback extends Component<
  { children: ReactNode; original: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.original : this.props.children
  }
}

export function PluginRegion({ name, children }: { name: UiRegion; children: ReactNode }) {
  const installed = useUiPlugins()
  const enabled = useApp((s) => s.enabledUiPlugins)
  const page = useApp((s) => s.study.page)
  let result = children
  for (const plugin of installed) {
    const Region = plugin.regions[name]
    if (!Region || !enabled.includes(plugin.id)) continue
    result = (
      <Fallback key={plugin.id} original={result}>
        <Region page={page} invoke={commands.invoke}>
          {result}
        </Region>
      </Fallback>
    )
  }
  return result
}
