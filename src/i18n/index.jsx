import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import en from './en';
import bn from './bn';
import p4en from './p4.en';
import p4bn from './p4.bn';
import p5en from './p5.en';
import p5bn from './p5.bn';
import p5ben from './p5b.en';
import p5bbn from './p5b.bn';
import p6en from './p6.en';
import p6bn from './p6.bn';
import p7en from './p7.en';
import p7bn from './p7.bn';
import p8en from './p8.en';
import p8bn from './p8.bn';
import p9en from './p9.en';
import p9bn from './p9.bn';
import p10en from './p10.en';
import p10bn from './p10.bn';
import p11en from './p11.en';
import p11bn from './p11.bn';
import p12en from './p12.en';
import p12bn from './p12.bn';
import p13en from './p13.en';
import p13bn from './p13.bn';
import p14en from './p14.en';
import p14bn from './p14.bn';
import p15en from './p15.en';
import p15bn from './p15.bn';
import p16en from './p16.en';
import p16bn from './p16.bn';
import p17en from './p17.en';
import p17bn from './p17.bn';
import p18en from './p18.en';
import p18bn from './p18.bn';
import p19en from './p19.en';
import p19bn from './p19.bn';
import p20en from './p20.en';
import p20bn from './p20.bn';
import p21en from './p21.en';
import p21bn from './p21.bn';
import p22en from './p22.en';
import p22bn from './p22.bn';
import p23en from './p23.en';
import p23bn from './p23.bn';
import { toBangla } from './messages';

const dicts = { en: { ...en, ...p4en, ...p5en, ...p5ben, ...p6en, ...p7en, ...p8en, ...p9en, ...p10en, ...p11en, ...p12en, ...p13en, ...p14en, ...p15en, ...p16en, ...p17en, ...p18en, ...p19en, ...p20en, ...p21en, ...p22en, ...p23en }, bn: { ...bn, ...p4bn, ...p5bn, ...p5bbn, ...p6bn, ...p7bn, ...p8bn, ...p9bn, ...p10bn, ...p11bn, ...p12bn, ...p13bn, ...p14bn, ...p15bn, ...p16bn, ...p17bn, ...p18bn, ...p19bn, ...p20bn, ...p21bn, ...p22bn, ...p23bn } };

const Ctx = createContext(null);

/** Student accounts take course vivas, so "interview" becomes "viva" in their screens only (job candidates keep "interview"). */
const vivaWord = (s) => (typeof s !== 'string' ? s : s
  .replace(/\bInterviews\b/g, 'Vivas').replace(/\binterviews\b/g, 'vivas')
  .replace(/\bInterview\b/g, 'Viva').replace(/\binterview\b/g, 'viva')
  .replace(/ইন্টারভিউ(গুলো|গুলি|র)?/g, 'ভাইভা$1'));

export function I18nProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem('vm_lang') || 'en');
  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem('vm_lang', lang);
  }, [lang]);

  const [viva, setViva] = useState(false); // set by AuthProvider: true for student accounts
  const t = useCallback((key, vars) => {
    let s = dicts[lang][key] ?? dicts.en[key] ?? key;
    if (vars) Object.entries(vars).forEach(([k, v]) => { s = s.split(`{${k}}`).join(v); });
    return viva ? vivaWord(s) : s;
  }, [lang, viva]);
  // tr({en, bn}) picks the right language from catalog-style objects
  const tr = useCallback((obj) => { const s = obj ? obj[lang] || obj.en : ''; return viva ? vivaWord(s) : s; }, [lang, viva]);
  // msg() translates text that comes from the API (errors, reward history)
  const msg = useCallback((s) => { const r = lang === 'bn' ? toBangla(s) : s; return viva ? vivaWord(r) : r; }, [lang, viva]);
  const value = useMemo(() => ({ lang, setLang, setViva, t, tr, msg }), [lang, t, tr, msg]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useI18n = () => useContext(Ctx);
