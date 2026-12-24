import { Component, type ReactNode } from "react"

/** What throws while it is drawn takes nothing outside of here with it: `lost` stands in its place, and can have it drawn again. */
export class Guard extends Component<{ lost: (again: () => void) => ReactNode; children: ReactNode }, { lost: boolean }> {
  override state = { lost: false }
  static getDerivedStateFromError() {
    return { lost: true }
  }
  override render() {
    return this.state.lost ? this.props.lost(() => this.setState({ lost: false })) : this.props.children
  }
}
