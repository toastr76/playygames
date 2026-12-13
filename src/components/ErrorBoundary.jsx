import React from 'react';
import { TriangleAlert } from 'lucide-react';
import { Button } from './ui/Button.jsx';
import { STORAGE_KEYS, safeStorage } from '../store/storage.js';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, epoch: 0 };
    this.reset = this.reset.bind(this);
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    try { console.error(error); } catch (e) { /* ignorieren */ }
  }
  reset() {
    safeStorage.remove(STORAGE_KEYS.players);
    safeStorage.remove(STORAGE_KEYS.rules);
    safeStorage.remove(STORAGE_KEYS.session);
    this.setState((s) => ({ error: null, epoch: s.epoch + 1 }));
  }
  render() {
    if (this.state.error) {
      return (
        <div className="mx-auto flex h-full max-w-[480px] flex-col items-center justify-center gap-4 p-8 text-center">
          <TriangleAlert size={48} className="text-danger" aria-hidden="true" />
          <h1 className="font-display text-2xl font-extrabold">Da ist etwas schiefgelaufen</h1>
          <p className="text-muted">Setze die gespeicherten Daten zurück, dann startet die App neu.</p>
          <Button variant="primary" size="lg" onClick={this.reset}>Daten zurücksetzen</Button>
        </div>
      );
    }
    return <React.Fragment key={this.state.epoch}>{this.props.children}</React.Fragment>;
  }
}

export { ErrorBoundary };
