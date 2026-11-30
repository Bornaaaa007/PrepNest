import { useState } from 'react';
import { Field } from './ui';
import { useI18n } from '../i18n';

export const OrgLogo = ({ src, size = 56 }) => (src?.startsWith('data:image/')
  ? <img className="org-logo" src={src} alt="" width={size} height={size} />
  : null);

/** Shrinks the picture to at most 160px so it fits in browser storage. Real build: upload to file storage. */
function shrink(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) { reject(new Error('invalid')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 160 / Math.max(img.width || 160, img.height || 160));
      const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round((img.width || 160) * scale)), height: Math.max(1, Math.round((img.height || 160) * scale)) });
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('invalid')); };
    img.src = url;
  });
}

export function LogoField({ value, onChange }) {
  const { t } = useI18n();
  const [bad, setBad] = useState(false);
  const pick = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try { onChange(await shrink(file)); setBad(false); } catch { setBad(true); }
  };
  return (
    <div className="row logo-field">
      <OrgLogo src={value} />
      <Field label={t('org.logo')} type="file" accept="image/*" onChange={pick} hint={t('p10.logo.hint')} error={bad ? t('p10.logo.err') : undefined} />
      {value && <button type="button" className="btn ghost small" onClick={() => onChange('')}>{t('p10.logo.remove')}</button>}
    </div>
  );
}
