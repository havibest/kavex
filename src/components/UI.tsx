import { X } from 'lucide-react';
import type { ButtonHTMLAttributes, HTMLAttributes, PropsWithChildren, ReactNode } from 'react';

export function Button({ children, variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' }) {
  return <button className={`btn btn-${variant} ${className}`} {...props}>{children}</button>;
}
export function Card({ children, className = '', ...props }: PropsWithChildren<HTMLAttributes<HTMLElement>>) { return <section className={`card ${className}`} {...props}>{children}</section>; }
export function Badge({ children, tone = 'neutral' }: PropsWithChildren<{ tone?: 'neutral' | 'green' | 'red' | 'cyan' | 'amber' | 'violet' }>) { return <span className={`badge badge-${tone}`}>{children}</span>; }
export function PageHeading({ eyebrow, title, subtitle, action }: { eyebrow?: string; title: string; subtitle?: string; action?: ReactNode }) {
  return <div className="page-heading"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{subtitle && <p className="subheading">{subtitle}</p>}</div>{action && <div className="heading-action">{action}</div>}</div>;
}
export function Metric({ label, value, change, detail, icon, tone = 'cyan' }: { label: string; value: string; change?: string; detail?: string; icon?: ReactNode; tone?: 'cyan' | 'violet' | 'green' | 'amber' }) {
  return <div className="metric-card"><div className="metric-top"><span>{label}</span>{icon && <span className={`metric-icon metric-${tone}`}>{icon}</span>}</div><strong>{value}</strong><div className="metric-foot">{change && <span className={change.startsWith('-') ? 'negative' : 'positive'}>{change}</span>}{detail && <span>{detail}</span>}</div></div>;
}
export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) { return <div className="section-header"><h2>{title}</h2>{action}</div>; }
export function Modal({ title, onClose, children }: PropsWithChildren<{ title: string; onClose: () => void }>) {
  return <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-head"><h2 id="modal-title">{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={18} /></button></div>{children}</section></div>;
}
export function EmptyState({ title, text }: { title: string; text: string }) { return <div className="empty-state"><div className="empty-mark">K</div><strong>{title}</strong><span>{text}</span></div>; }
