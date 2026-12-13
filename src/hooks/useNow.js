import { useEffect, useState } from 'react';

function useNow(active, ms) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), ms || 250);
    return () => clearInterval(id);
  }, [active, ms]);
  return now;
}

export { useNow };
