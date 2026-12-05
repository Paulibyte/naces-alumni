'use client';
import { useState } from 'react';

// A panel that starts open or closed, then stays however the user left it (even after the page refreshes its data).
export default function Collapsible({ title, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details className="card" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary><b>{title}</b></summary>
      <div style={{ marginTop: 12 }}>{children}</div>
    </details>
  );
}
