import { Smartphone } from 'lucide-react';

/* Hinweis im Querformat auf kleinen Bildschirmen (Sichtbarkeit steuert .rotate-overlay in index.css). */
function RotateHint() {
  return (
    <div className="rotate-overlay fixed inset-0 z-50 flex-col items-center justify-center gap-4 bg-ink p-8 text-center" role="alert">
      <Smartphone size={56} className="text-accent" aria-hidden="true" />
      <p className="font-display text-2xl font-extrabold">Bitte Handy hochkant halten</p>
      <p className="text-muted">Pass &amp; Play läuft nur im Hochformat.</p>
    </div>
  );
}

export { RotateHint };
