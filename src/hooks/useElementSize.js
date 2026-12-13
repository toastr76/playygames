import React, { useRef, useState } from 'react';

function useElementSize() {
  const ref = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = () => setSize((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    read();
    let observer = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(read);
      observer.observe(el);
    }
    window.addEventListener('resize', read);
    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener('resize', read);
    };
  }, []);
  return [ref, size];
}

export { useElementSize };
