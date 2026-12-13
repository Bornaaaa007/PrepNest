import { useState } from 'react';
import * as api from '../api';
import { Button, Field, Modal } from './ui';
import { useToast } from './Toast';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

/** "Report this question" dialog. Pass qid, and onClose. */
export default function ReportModal({ qid, onClose }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const [reason, setReason] = useState('answer');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={t('report.h')} onClose={onClose}
      actions={<><Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button>
        <Button loading={busy} onClick={async () => { setBusy(true); await api.reportQuestion(user.id, qid, reason, note); toast(t('report.done')); onClose(); }}>{t('report.send')}</Button></>}>
      <Field label={t('report.reason')} as="select" value={reason} onChange={(e) => setReason(e.target.value)}>
        {['answer', 'typo', 'unclear', 'other'].map((r) => <option key={r} value={r}>{t(`report.${r}`)}</option>)}
      </Field>
      <Field label={t('report.note')} as="textarea" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
    </Modal>
  );
}
