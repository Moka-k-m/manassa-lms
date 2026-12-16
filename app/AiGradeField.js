'use client';

import { useState } from 'react';

// Essay questions only: the teacher decides per question who grades it.
// Ticking the box reveals the answer key the AI grades against.
export default function AiGradeField() {
  const [on, setOn] = useState(false);

  return (
    <div className="ai-grade">
      <label className="check-row">
        <input
          type="checkbox"
          name="aiGrade"
          checked={on}
          onChange={(event) => setOn(event.target.checked)}
        />
        <span>تصحيح ذكاء اصطناعي</span>
      </label>
      <p className="tiny muted">
        {on
          ? 'الـAI هيصحح الإجابة بمفتاح الإجابة اللي تحت، وتقدر تعدّل الدرجة بعد التسليم.'
          : 'إنت اللي هتصحح السؤال المقالي ده من صفحة التسليم.'}
      </p>
      {on ? (
        <>
          <div className="field">
            <label className="label">مفتاح الإجابة</label>
            <textarea
              name="answerKey"
              required
              placeholder="الإجابة النموذجية اللي الـAI هيقيس عليها إجابة الطالب"
            />
          </div>
          <div className="field">
            <label className="label">معايير الدرجة (اختياري)</label>
            <textarea name="rubric" placeholder="مثال: 2 درجة للتعريف الصحيح، 1 للمثال، 1 للتوضيح" />
          </div>
        </>
      ) : null}
    </div>
  );
}
