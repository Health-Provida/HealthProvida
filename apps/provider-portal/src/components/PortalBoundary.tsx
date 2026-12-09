import { Component, useEffect, useState, type ReactNode } from "react";

function NetworkStatus() {
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return offline ? (
    <aside
      role="status"
      className="bg-amber-100 p-2 text-center text-sm text-amber-950"
    >
      You are offline. Some features may be unavailable.
    </aside>
  ) : null;
}

export class PortalBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    if (this.state.failed)
      return (
        <main role="alert" className="p-8">
          <h1>Something went wrong</h1>
          <button onClick={() => location.reload()}>Try again</button>
        </main>
      );
    return (
      <>
        <NetworkStatus />
        {this.props.children}
      </>
    );
  }
}
