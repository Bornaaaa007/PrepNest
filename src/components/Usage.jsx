import { Link } from 'react-router-dom';
import { available, courseLeft, unlimitedMcq } from '../api/quota';
import { useI18n } from '../i18n';

export default function Usage({ user }) {
  const { tr, lang } = useI18n();
  const T = (en, bn) => tr({ en, bn });
  const rows = [['mcq', T('MCQ sets', 'MCQ সেট')], ['interview', T('Interviews', 'ইন্টারভিউ')], ['coding', T('Coding problems', 'কোডিং সমস্যা')]]
    .map(([k, name]) => [name, user.bought?.[k] || 0, user.used?.[k] || 0, k === 'mcq' && unlimitedMcq(user) ? T('Unlimited', 'আনলিমিটেড') : available(user, k)]);
  rows.push([T('Courses', 'কোর্স'), user.courseCredits || 0, user.courses?.length || 0, courseLeft(user)]);
  return (
    <div className="panel" style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', textAlign: 'left' }}>
        <thead><tr><th>{T('Your balance', 'আপনার ব্যালেন্স')}</th><th>{T('Bought', 'কেনা')}</th><th>{T('Used', 'ব্যবহৃত')}</th><th>{T('Left', 'বাকি')}</th></tr></thead>
        <tbody>{rows.map(([name, b, u, left]) => <tr key={name}><td>{name}</td><td>{b}</td><td>{u}</td><td><strong>{left}</strong></td></tr>)}</tbody>
      </table>
      {unlimitedMcq(user) && <p className="muted">{T('Unlimited MCQ until', 'আনলিমিটেড MCQ এর মেয়াদ')} {new Date(user.mcqUnlimitedUntil).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB')}</p>}
      <Link to="/pricing">{T('Buy more', 'আরও কিনুন')}</Link>
    </div>
  );
}
