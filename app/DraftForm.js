'use client';

import { useEffect, useRef, useState } from 'react';

export default function DraftForm({ action, storageKey, className, children }) {
  const formRef = useRef(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const data = JSON.parse(raw);
      const form = formRef.current;
      if (!form) return;
      for (const [name, value] of Object.entries(data)) {
        if (typeof value === 'string') {
          const field = form.elements[name];
          if (field && 'value' in field && !field.value) field.value = value;
        } else if (typeof value === 'number') {
          const radios = form.querySelectorAll(`input[name="${name}"]`);
          radios.forEach((radio) => {
            if (Number(radio.value) === value) radio.checked = true;
          });
        }
      }
      setSaved(true);
    } catch {
      /* ignore broken drafts */
    }
  }, [storageKey]);

  function persist() {
    const form = formRef.current;
    if (!form) return;
    try {
      const data = {};
      for (const field of form.elements) {
        if (!field.name || field.name === 'unitId' || field.name === 'kind') continue;
        if (field.type === 'radio') {
          if (field.checked) data[field.name] = Number(field.value);
        } else if (field.type === 'textarea' || field.type === 'text') {
          if (field.value) data[field.name] = field.value;
        }
      }
      localStorage.setItem(storageKey, JSON.stringify(data));
      setSaved(true);
    } catch {
      /* storage may be full or blocked */
    }
  }

  function clear() {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      /* ignore */
    }
  }

  return (
    <form ref={formRef} action={action} className={className} onInput={persist} onChange={persist} onSubmit={clear}>
      {children}
      <p className="tiny muted" style={{ margin: 0 }}>
        {saved
          ? 'مسودتك محفوظة على جهازك، ولو الاتصال قطع ترجع تلقائياً لما تفتح الصفحة تاني.'
          : 'إجاباتك بتتحفظ كمسودة على جهازك أول بأول.'}
      </p>
    </form>
  );
}
