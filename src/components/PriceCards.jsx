import { useI18n } from '../i18n';
import '../styles/pricing.css';

const TAGS = {
  'st-5': ['Best value per course', 'কোর্সপ্রতি সেরা দাম'],
  'iv-week': ['Interview this week?', 'এই সপ্তাহে ইন্টারভিউ?'],
  'iv-month': ['Most interviews', 'সবচেয়ে বেশি ইন্টারভিউ'],
  'viva-10': ['Lowest price per viva', 'ভাইভাপ্রতি সবচেয়ে কম'],
};
const HOT = ['st-5', 'iv-month', 'viva-10'];

export default function PriceCards({ plans, action }) {
  const { tr } = useI18n();
  const T = (en, bn) => tr({ en, bn });
  const unit = (p) => (p.seats ? p.price / (p.seats * p.interviews) : p.price / (p.courses || p.interview || 1));
  const base = plans.length ? unit(plans[0]) : 0;
  return (
    <div className="price-grid">
      {plans.map((p, i) => {
        const units = p.seats ? p.seats * p.interviews : p.courses || p.interview;
        const full = Math.round(base * units);
        const off = i && full > p.price ? Math.round((1 - p.price / full) * 100) : 0;
        const lines = p.seats
          ? [T(`${p.seats} students`, `${p.seats} জন শিক্ষার্থী`), T(`${p.interviews} viva per student`, `প্রতি শিক্ষার্থী ${p.interviews}টি ভাইভা`), T(`Valid ${p.days} days`, `মেয়াদ ${p.days} দিন`)]
          : p.courses
            ? [T(`${p.courses} course${p.courses > 1 ? 's' : ''}`, `${p.courses}টি কোর্স`)]
            : [T(`${p.interview} interview${p.interview > 1 ? 's' : ''}`, `${p.interview}টি ইন্টারভিউ`), p.unlimited ? T('Unlimited MCQ', 'আনলিমিটেড MCQ') : T('4 MCQ sets (4 × 10)', '৪টি MCQ সেট (৪ × ১০)'), T(`${p.coding} coding problems`, `${p.coding}টি কোডিং সমস্যা`), ...(p.days ? [T(`Valid ${p.days} days`, `মেয়াদ ${p.days} দিন`)] : [])];
        return (
          <div className={`price-box${HOT.includes(p.id) ? ' hot' : ''}`} key={p.id}>
            {TAGS[p.id] && <span className="price-tag">{T(...TAGS[p.id])}</span>}
            <h3>{tr(p)}</h3>
            {off > 0 && <s>Tk {full.toLocaleString()}</s>}
            <p className="price-now">Tk {p.price.toLocaleString()}</p>
            {off > 0 && <p className="price-save">{T(`Save Tk ${(full - p.price).toLocaleString()} (${off}% off)`, `Tk ${(full - p.price).toLocaleString()} সাশ্রয় (${off}%)`)}</p>}
            <p className="muted">Tk {Math.round(unit(p))} {p.seats ? T('per student per viva', 'প্রতি শিক্ষার্থী প্রতি ভাইভা') : p.courses ? T('per course', 'প্রতি কোর্স') : T('per interview', 'প্রতি ইন্টারভিউ')}</p>
            <ul>{lines.map((l) => <li key={l}>{l}</li>)}</ul>
            {action(p)}
          </div>
        );
      })}
    </div>
  );
}
