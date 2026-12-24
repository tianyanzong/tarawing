'use client';

interface QuestionFieldProps {
  id: string;
  value: string;
  onChange: (question: string) => void;
  placeholder?: string;
  label?: string;
  rows?: number;
  maxLength?: number;
}

/** The question a reading is asked with. */
export default function QuestionField({
  id, value, onChange, placeholder, label = 'Your question (optional)', rows = 3, maxLength,
}: QuestionFieldProps) {
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} rows={rows} maxLength={maxLength} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </div>
  );
}
