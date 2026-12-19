'use client';

import { useState } from 'react';

// حقل كلمة سر مع زرار «إظهار» — الافتراضي دايماً مخفي
export default function PasswordField({ id, name, label, required = true, autoComplete, minLength }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="field">
      <label className="label" htmlFor={id}>{label}</label>
      <div className="pw-wrap">
        <input
          className="input"
          id={id}
          name={name}
          type={shown ? 'text' : 'password'}
          required={required}
          autoComplete={autoComplete}
          minLength={minLength}
        />
        <button
          type="button"
          className="pw-toggle"
          onClick={() => setShown((v) => !v)}
          aria-pressed={shown ? 'true' : 'false'}
          aria-label={shown ? 'إخفاء كلمة السر' : 'إظهار كلمة السر'}
        >
          {shown ? 'إخفاء' : 'إظهار'}
        </button>
      </div>
    </div>
  );
}
